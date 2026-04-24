/**
 * API Key Authentication & Authorization
 * 
 * Supports two auth methods:
 * 1. JWT Bearer token (for frontend/user sessions via Google OAuth)
 * 2. API Key (for external integrations, CI/CD, scanners)
 * 
 * API Keys:
 * - Scoped to a role (inherits that role's permissions)
 * - Have optional IP whitelist
 * - Have optional expiry date
 * - Can be rate-limited independently
 * - Are hashed in the database (never stored in plaintext)
 * - Support read-only or read-write scopes
 * - Logged in audit trail on every use
 */

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');
const { logAudit } = require('../lib/audit');

const JWT_SECRET = process.env.JWT_SECRET;

// API key prefix for identification (not secret)
const API_KEY_PREFIX = 'vhm_';

/**
 * Generate a new API key
 * Returns: { key: 'vhm_xxxx...', hash: 'sha256hash' }
 */
function generateApiKey() {
  const rawKey = crypto.randomBytes(32).toString('hex');
  const key = `${API_KEY_PREFIX}${rawKey}`;
  const hash = hashApiKey(key);
  return { key, hash };
}

/**
 * Hash an API key for storage
 */
function hashApiKey(key) {
  return crypto.createHash('sha256').update(key).digest('hex');
}

/**
 * Unified authentication middleware
 * Accepts either:
 * - Authorization: Bearer <jwt_token>
 * - X-API-Key: vhm_xxxxx
 */
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  const apiKeyHeader = req.headers['x-api-key'];

  // Try API Key first
  if (apiKeyHeader) {
    return authenticateApiKey(req, res, next, apiKeyHeader);
  }

  // Try JWT Bearer token
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authenticateJwt(req, res, next, authHeader.slice(7));
  }

  return res.status(401).json({
    error: 'Authentication required',
    detail: 'Provide either Authorization: Bearer <jwt> or X-API-Key: <api_key>',
  });
}

/**
 * Authenticate via JWT (user sessions)
 */
async function authenticateJwt(req, res, next, token) {
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, name: true, role: true, team: true, active: true },
    });

    if (!user || !user.active) {
      return res.status(401).json({ error: 'Invalid or inactive user' });
    }

    req.user = user;
    req.authMethod = 'jwt';
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired. Please sign in again.' });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid token' });
    }
    return res.status(401).json({ error: 'Authentication failed' });
  }
}

/**
 * Authenticate via API Key (external integrations)
 */
async function authenticateApiKey(req, res, next, key) {
  // Validate key format
  if (!key.startsWith(API_KEY_PREFIX)) {
    return res.status(401).json({ error: 'Invalid API key format' });
  }

  try {
    // Hash the key and look it up
    const keyHash = hashApiKey(key);
    const apiKey = await prisma.apiKey.findUnique({
      where: { keyHash },
      include: { user: { select: { id: true, email: true, name: true, role: true, team: true, active: true } } },
    });

    if (!apiKey) {
      return res.status(401).json({ error: 'Invalid API key' });
    }

    // Check if key is active
    if (!apiKey.active) {
      return res.status(401).json({ error: 'API key is deactivated' });
    }

    // Check if key is expired
    if (apiKey.expiresAt && new Date() > apiKey.expiresAt) {
      return res.status(401).json({ error: 'API key has expired' });
    }

    // Check if user is active
    if (!apiKey.user || !apiKey.user.active) {
      return res.status(401).json({ error: 'API key owner account is inactive' });
    }

    // Check IP whitelist
    if (apiKey.ipWhitelist && apiKey.ipWhitelist.length > 0) {
      const clientIp = req.ip || req.connection.remoteAddress;
      const allowed = apiKey.ipWhitelist.some(ip => {
        if (ip.includes('/')) {
          return isIpInCidr(clientIp, ip);
        }
        return ip === clientIp;
      });
      if (!allowed) {
        return res.status(403).json({ error: 'Request IP not in API key whitelist' });
      }
    }

    // Check scope (read-only keys can't do write operations)
    if (apiKey.scope === 'read' && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
      return res.status(403).json({ error: 'This API key only has read access' });
    }

    // Update last used timestamp
    await prisma.apiKey.update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date(), usageCount: { increment: 1 } },
    });

    // Set user context from the API key's owner
    req.user = apiKey.user;
    req.authMethod = 'api_key';
    req.apiKeyId = apiKey.id;
    req.apiKeyName = apiKey.name;

    // Override role if key has a specific role scope
    if (apiKey.roleScope) {
      req.user = { ...req.user, role: apiKey.roleScope };
    }

    next();
  } catch (err) {
    console.error('API key auth error:', err.message);
    return res.status(401).json({ error: 'API key authentication failed' });
  }
}

/**
 * Simple CIDR check
 */
function isIpInCidr(ip, cidr) {
  const [range, bits] = cidr.split('/');
  const mask = ~(2 ** (32 - parseInt(bits)) - 1);
  const ipNum = ipToNum(ip);
  const rangeNum = ipToNum(range);
  return (ipNum & mask) === (rangeNum & mask);
}

function ipToNum(ip) {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet), 0) >>> 0;
}

/**
 * Role-based authorization (works with both JWT and API key auth)
 */
const ROLE_LEVELS = {
  admin: 5,
  security_manager: 4,
  security_engineer: 3,
  developer: 2,
  readonly: 1,
};

function requireMinRole(minRole) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    const userLevel = ROLE_LEVELS[req.user.role] || 0;
    const requiredLevel = ROLE_LEVELS[minRole] || 0;

    if (userLevel < requiredLevel) {
      // Log unauthorized access attempt
      logAudit({
        userId: req.user.id,
        userEmail: req.user.email,
        action: 'auth.insufficient_permissions',
        resource: req.path,
        details: { required: minRole, current: req.user.role, method: req.method, authMethod: req.authMethod },
        ipAddress: req.ip,
      });

      return res.status(403).json({
        error: 'Insufficient permissions',
        required: minRole,
        current: req.user.role,
      });
    }
    next();
  };
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

module.exports = {
  authenticate,
  requireMinRole,
  requireRole,
  generateApiKey,
  hashApiKey,
  ROLE_LEVELS,
  API_KEY_PREFIX,
};
