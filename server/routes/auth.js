const express = require('express');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const prisma = require('../lib/prisma');
const { logAudit } = require('../lib/audit');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || 'change-this-secret';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const ALLOWED_DOMAINS = (process.env.ALLOWED_DOMAINS || '').split(',').map(d => d.trim().toLowerCase()).filter(Boolean);
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

// POST /api/v1/auth/google — Google OAuth sign-in/sign-up
router.post('/google', async (req, res) => {
  const { credential } = req.body;
  if (!credential) return res.status(400).json({ error: 'Google credential token required' });

  try {
    // Verify the Google ID token
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    const { email, name, picture, email_verified } = payload;

    // Must be verified email
    if (!email_verified) {
      return res.status(403).json({ error: 'Email not verified by Google' });
    }

    // Domain whitelist — only company emails allowed
    const domain = email.split('@')[1].toLowerCase();
    if (ALLOWED_DOMAINS.length > 0 && !ALLOWED_DOMAINS.includes(domain)) {
      return res.status(403).json({
        error: 'Access denied. Only company email addresses are allowed.',
        detail: `Allowed domains: ${ALLOWED_DOMAINS.join(', ')}`,
      });
    }

    // Find or create user
    let user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

    if (user) {
      // Existing user
      if (!user.active) {
        return res.status(403).json({ error: 'Account deactivated. Contact admin.' });
      }
      // Update name/avatar
      user = await prisma.user.update({
        where: { id: user.id },
        data: { name: name || user.name, avatar: picture || user.avatar },
      });
    } else {
      // New user — auto-register with readonly role
      user = await prisma.user.create({
        data: {
          email: email.toLowerCase(),
          name: name || email.split('@')[0],
          avatar: picture,
          role: 'readonly',
        },
      });

      await logAudit({
        userId: user.id,
        userEmail: user.email,
        action: 'user.registered',
        resource: 'user',
        resourceId: user.id,
        details: { method: 'google_oauth', domain },
      });
    }

    // Issue JWT
    const token = jwt.sign(
      { userId: user.id, role: user.role, email: user.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    await logAudit({
      userId: user.id,
      userEmail: user.email,
      action: 'user.login',
      resource: 'user',
      resourceId: user.id,
      ipAddress: req.ip,
    });

    res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name, role: user.role, team: user.team, avatar: user.avatar },
    });
  } catch (err) {
    console.error('Google auth error:', err.message);
    res.status(401).json({ error: 'Invalid Google token', detail: err.message });
  }
});

// GET /api/v1/auth/me
router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

// GET /api/v1/auth/config — public endpoint for frontend
router.get('/config', (req, res) => {
  res.json({
    google_client_id: GOOGLE_CLIENT_ID,
    allowed_domains: ALLOWED_DOMAINS,
  });
});

module.exports = router;
