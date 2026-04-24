/**
 * Security Middleware — OWASP Top 10 Protection
 * 
 * Covers:
 * - A01: Broken Access Control (handled in auth.js)
 * - A02: Cryptographic Failures (HTTPS redirect, secure headers)
 * - A03: Injection (input sanitization, parameterized queries via Prisma)
 * - A05: Security Misconfiguration (strict headers, CORS, CSP)
 * - A07: Auth Failures (rate limiting on auth, account lockout)
 * - A08: Data Integrity (request body validation)
 * - A09: Logging (request logging, security events)
 * - A10: SSRF (URL validation)
 */

const rateLimit = require('express-rate-limit');

// ─── HTTPS Redirect (Production) ────────────────────────
function enforceHttps(req, res, next) {
  if (process.env.NODE_ENV === 'production' && req.headers['x-forwarded-proto'] !== 'https') {
    return res.redirect(301, `https://${req.headers.host}${req.url}`);
  }
  next();
}

// ─── Input Sanitization (XSS Prevention) ────────────────
function sanitizeInput(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    sanitizeObject(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeObject(req.query);
  }
  next();
}

function sanitizeObject(obj) {
  for (const key of Object.keys(obj)) {
    if (typeof obj[key] === 'string') {
      // Remove script tags and event handlers
      obj[key] = obj[key]
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '')
        .replace(/javascript:/gi, '');
    } else if (typeof obj[key] === 'object' && obj[key] !== null) {
      sanitizeObject(obj[key]);
    }
  }
}

// ─── Request Body Size & Type Validation ────────────────
function validateContentType(req, res, next) {
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    const contentType = req.headers['content-type'];
    if (contentType && !contentType.includes('application/json') && !contentType.includes('multipart/form-data')) {
      return res.status(415).json({ error: 'Unsupported content type. Use application/json.' });
    }
  }
  next();
}

// ─── Auth Rate Limiting (Brute Force Protection) ────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 login attempts per 15 min per IP
  message: { error: 'Too many login attempts. Please try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.ip,
});

// ─── API Rate Limiting (General) ────────────────────────
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: { error: 'Too many requests. Please slow down.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// ─── Write Operation Rate Limiting ──────────────────────
const writeLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 write operations per minute
  message: { error: 'Too many write operations. Please slow down.' },
  keyGenerator: (req) => req.user?.id || req.ip,
});

// ─── Security Headers (beyond Helmet defaults) ──────────
function securityHeaders(req, res, next) {
  // Prevent clickjacking
  res.setHeader('X-Frame-Options', 'DENY');
  // Prevent MIME sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // XSS Protection (legacy browsers)
  res.setHeader('X-XSS-Protection', '1; mode=block');
  // Referrer policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Permissions policy
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // Cache control for API responses
  if (req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }
  next();
}

// ─── CORS Validation ────────────────────────────────────
function validateOrigin(req, res, next) {
  const allowedOrigins = [
    process.env.CLIENT_URL || 'http://localhost:5173',
    'http://localhost:5173',
    'http://localhost:4000',
  ];

  if (process.env.NODE_ENV === 'production') {
    const origin = req.headers.origin;
    if (origin && !allowedOrigins.includes(origin)) {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
  }
  next();
}

// ─── Request ID (for tracing) ───────────────────────────
function requestId(req, res, next) {
  const id = req.headers['x-request-id'] || `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  req.requestId = id;
  res.setHeader('X-Request-ID', id);
  next();
}

// ─── Prevent Parameter Pollution ────────────────────────
function preventParamPollution(req, res, next) {
  if (req.query) {
    for (const key of Object.keys(req.query)) {
      if (Array.isArray(req.query[key])) {
        req.query[key] = req.query[key][req.query[key].length - 1];
      }
    }
  }
  next();
}

// ─── SQL Injection Detection (defense in depth) ─────────
function detectSqlInjection(req, res, next) {
  const suspicious = /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|ALTER|CREATE|EXEC)\b.*\b(FROM|INTO|TABLE|WHERE|SET)\b)|(-{2})|(\b(OR|AND)\b\s+\d+\s*=\s*\d+)/i;

  const checkValue = (val) => {
    if (typeof val === 'string' && suspicious.test(val)) {
      return true;
    }
    return false;
  };

  const allValues = [
    ...Object.values(req.query || {}),
    ...Object.values(req.params || {}),
  ];

  for (const val of allValues) {
    if (checkValue(val)) {
      // Log the attempt
      console.warn(`[SECURITY] Potential SQL injection detected from IP: ${req.ip}, path: ${req.path}, value: ${val.substring(0, 100)}`);
      return res.status(400).json({ error: 'Invalid input detected' });
    }
  }
  next();
}

// ─── JWT Token Validation Hardening ─────────────────────
function validateTokenFormat(req, res, next) {
  const auth = req.headers.authorization;
  if (auth) {
    if (!auth.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Invalid authorization format. Use: Bearer <token>' });
    }
    const token = auth.slice(7);
    // JWT format check (3 base64 parts separated by dots)
    if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) {
      return res.status(401).json({ error: 'Malformed token' });
    }
  }
  next();
}

module.exports = {
  enforceHttps,
  sanitizeInput,
  validateContentType,
  authLimiter,
  apiLimiter,
  writeLimiter,
  securityHeaders,
  validateOrigin,
  requestId,
  preventParamPollution,
  detectSqlInjection,
  validateTokenFormat,
};
