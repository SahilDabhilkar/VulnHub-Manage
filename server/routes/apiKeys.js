/**
 * API Key Management Routes
 * 
 * Allows admins and users to create/manage API keys for external integrations.
 * Keys are hashed before storage — the plaintext key is only shown once at creation.
 */

const express = require('express');
const prisma = require('../lib/prisma');
const { authenticate, requireMinRole, generateApiKey, ROLE_LEVELS } = require('../middleware/apiAuth');
const { logAudit } = require('../lib/audit');

const router = express.Router();

// GET /api/v1/api-keys — List user's API keys (admins see all)
router.get('/', authenticate, requireMinRole('developer'), async (req, res) => {
  const where = req.user.role === 'admin' ? {} : { userId: req.user.id };

  const keys = await prisma.apiKey.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      scope: true,
      roleScope: true,
      ipWhitelist: true,
      active: true,
      expiresAt: true,
      lastUsedAt: true,
      usageCount: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });

  res.json({ apiKeys: keys, total: keys.length });
});

// POST /api/v1/api-keys — Create a new API key
router.post('/', authenticate, requireMinRole('developer'), async (req, res) => {
  const { name, scope, roleScope, ipWhitelist, expiresAt } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'name is required (e.g. "CI/CD Pipeline", "Burp Scanner")' });
  }

  // Validate scope
  const validScopes = ['read', 'read_write'];
  if (scope && !validScopes.includes(scope)) {
    return res.status(400).json({ error: `scope must be one of: ${validScopes.join(', ')}` });
  }

  // Validate roleScope — can't be higher than user's own role
  if (roleScope) {
    const validRoles = ['admin', 'security_manager', 'security_engineer', 'developer', 'readonly'];
    if (!validRoles.includes(roleScope)) {
      return res.status(400).json({ error: `roleScope must be one of: ${validRoles.join(', ')}` });
    }
    if (ROLE_LEVELS[roleScope] > ROLE_LEVELS[req.user.role]) {
      return res.status(403).json({ error: 'Cannot create API key with higher role than your own' });
    }
  }

  // Validate IP whitelist format
  if (ipWhitelist && Array.isArray(ipWhitelist)) {
    const ipRegex = /^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/;
    for (const ip of ipWhitelist) {
      if (!ipRegex.test(ip)) {
        return res.status(400).json({ error: `Invalid IP/CIDR format: ${ip}` });
      }
    }
  }

  // Validate expiry
  if (expiresAt) {
    const expDate = new Date(expiresAt);
    if (isNaN(expDate.getTime()) || expDate <= new Date()) {
      return res.status(400).json({ error: 'expiresAt must be a future date' });
    }
  }

  // Generate the key
  const { key, hash } = generateApiKey();

  const apiKey = await prisma.apiKey.create({
    data: {
      name,
      keyHash: hash,
      keyPrefix: key.substring(0, 8),
      userId: req.user.id,
      scope: scope || 'read_write',
      roleScope: roleScope || null,
      ipWhitelist: ipWhitelist || [],
      expiresAt: expiresAt ? new Date(expiresAt) : null,
    },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      scope: true,
      roleScope: true,
      ipWhitelist: true,
      expiresAt: true,
      createdAt: true,
    },
  });

  await logAudit({
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'api_key.created',
    resource: 'api_key',
    resourceId: apiKey.id,
    details: { name, scope: scope || 'read_write', roleScope, hasIpWhitelist: !!ipWhitelist?.length, hasExpiry: !!expiresAt },
    ipAddress: req.ip,
  });

  // Return the full key ONLY at creation time — it's never shown again
  res.status(201).json({
    apiKey: {
      ...apiKey,
      key, // ⚠️ Only returned once! Store it securely.
    },
    warning: 'Save this API key now. It will not be shown again.',
  });
});

// PATCH /api/v1/api-keys/:id/deactivate — Deactivate a key
router.patch('/:id/deactivate', authenticate, requireMinRole('developer'), async (req, res) => {
  const key = await prisma.apiKey.findUnique({ where: { id: req.params.id } });
  if (!key) return res.status(404).json({ error: 'API key not found' });

  // Users can only deactivate their own keys (admins can deactivate any)
  if (key.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Can only deactivate your own API keys' });
  }

  await prisma.apiKey.update({ where: { id: key.id }, data: { active: false } });

  await logAudit({
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'api_key.deactivated',
    resource: 'api_key',
    resourceId: key.id,
    details: { keyName: key.name },
    ipAddress: req.ip,
  });

  res.json({ message: 'API key deactivated' });
});

// PATCH /api/v1/api-keys/:id/activate — Reactivate a key
router.patch('/:id/activate', authenticate, requireMinRole('admin'), async (req, res) => {
  const key = await prisma.apiKey.findUnique({ where: { id: req.params.id } });
  if (!key) return res.status(404).json({ error: 'API key not found' });

  await prisma.apiKey.update({ where: { id: key.id }, data: { active: true } });
  res.json({ message: 'API key activated' });
});

// DELETE /api/v1/api-keys/:id — Permanently delete a key
router.delete('/:id', authenticate, requireMinRole('developer'), async (req, res) => {
  const key = await prisma.apiKey.findUnique({ where: { id: req.params.id } });
  if (!key) return res.status(404).json({ error: 'API key not found' });

  if (key.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Can only delete your own API keys' });
  }

  await prisma.apiKey.delete({ where: { id: key.id } });

  await logAudit({
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'api_key.deleted',
    resource: 'api_key',
    resourceId: key.id,
    details: { keyName: key.name },
    ipAddress: req.ip,
  });

  res.json({ message: 'API key permanently deleted' });
});

// PATCH /api/v1/api-keys/:id/rotate — Rotate a key (deactivate old, create new)
router.patch('/:id/rotate', authenticate, requireMinRole('developer'), async (req, res) => {
  const oldKey = await prisma.apiKey.findUnique({ where: { id: req.params.id } });
  if (!oldKey) return res.status(404).json({ error: 'API key not found' });

  if (oldKey.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Can only rotate your own API keys' });
  }

  // Deactivate old key
  await prisma.apiKey.update({ where: { id: oldKey.id }, data: { active: false } });

  // Generate new key with same settings
  const { key, hash } = generateApiKey();

  const newKey = await prisma.apiKey.create({
    data: {
      name: oldKey.name,
      keyHash: hash,
      keyPrefix: key.substring(0, 8),
      userId: oldKey.userId,
      scope: oldKey.scope,
      roleScope: oldKey.roleScope,
      ipWhitelist: oldKey.ipWhitelist,
      expiresAt: oldKey.expiresAt,
    },
    select: { id: true, name: true, keyPrefix: true, scope: true, createdAt: true },
  });

  await logAudit({
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'api_key.rotated',
    resource: 'api_key',
    resourceId: newKey.id,
    details: { oldKeyId: oldKey.id, newKeyId: newKey.id, keyName: oldKey.name },
    ipAddress: req.ip,
  });

  res.json({
    apiKey: { ...newKey, key },
    warning: 'Save this new API key now. The old key has been deactivated.',
    deactivatedKeyId: oldKey.id,
  });
});

module.exports = router;
