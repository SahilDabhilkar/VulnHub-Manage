require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const path = require('path');
const prisma = require('./lib/prisma');

const {
  enforceHttps,
  sanitizeInput,
  validateContentType,
  authLimiter,
  apiLimiter,
  writeLimiter,
  securityHeaders,
  requestId,
  preventParamPollution,
  detectSqlInjection,
  validateTokenFormat,
} = require('./middleware/security');

const app = express();
const PORT = process.env.PORT || 4000;

// ─── Security Middleware (OWASP Top 10) ─────────────────

// A02: HTTPS enforcement in production
app.use(enforceHttps);

// Request tracing
app.use(requestId);

// A05: Security headers (Helmet + custom)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://accounts.google.com", "https://apis.google.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      connectSrc: ["'self'", "https://accounts.google.com", "https://api.devrev.ai"],
      frameSrc: ["https://accounts.google.com"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(securityHeaders);

// CORS
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? [process.env.CLIENT_URL]
    : [process.env.CLIENT_URL || 'http://localhost:5173', 'http://localhost:4000'],
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
  maxAge: 86400,
}));

// Request logging
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Body parsing with size limits (A08: Data Integrity)
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: false, limit: '5mb' }));

// Response compression
app.use(compression({ level: 6, threshold: 1024 }));

// A03: Input sanitization (XSS prevention)
app.use(sanitizeInput);

// A05: Content type validation
app.use(validateContentType);

// Parameter pollution prevention
app.use(preventParamPollution);

// A03: SQL injection detection (defense in depth, Prisma already prevents this)
app.use(detectSqlInjection);

// A07: Token format validation
app.use(validateTokenFormat);

// ─── Rate Limiting ──────────────────────────────────────

// General API rate limit
app.use('/api/', apiLimiter);

// Stricter rate limit on auth endpoints (brute force protection)
app.use('/api/v1/auth', authLimiter);

// Write operation rate limit
app.use('/api/v1/assets', (req, res, next) => {
  if (['POST', 'PATCH', 'DELETE'].includes(req.method)) return writeLimiter(req, res, next);
  next();
});
app.use('/api/v1/vulnerabilities', (req, res, next) => {
  if (['POST', 'PATCH', 'DELETE'].includes(req.method)) return writeLimiter(req, res, next);
  next();
});

// ─── Static Files (Production) ──────────────────────────
// Serve uploaded evidence images
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '..', 'client', 'dist'), {
    maxAge: '1d',
    etag: true,
  }));
}

// ─── API Routes ─────────────────────────────────────────
app.use('/api/v1/auth', require('./routes/auth'));
app.use('/api/v1/assets', require('./routes/assets'));
app.use('/api/v1/vulnerabilities', require('./routes/vulnerabilities'));
app.use('/api/v1/vapt', require('./routes/vapt'));
app.use('/api/v1/dashboard', require('./routes/dashboard'));
app.use('/api/v1/users', require('./routes/users'));
app.use('/api/v1/reports', require('./routes/reports'));
app.use('/api/v1/audit-logs', require('./routes/audit'));
app.use('/api/v1/api-keys', require('./routes/apiKeys'));
app.use('/api/v1/settings', require('./routes/settings').router);

// Health check (no auth)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    env: process.env.NODE_ENV,
    security: {
      helmet: true,
      cors: true,
      rateLimiting: true,
      inputSanitization: true,
      sqlInjectionDetection: true,
      xssProtection: true,
      csrfProtection: 'token-based (JWT)',
      httpsEnforced: process.env.NODE_ENV === 'production',
    },
  });
});

// SPA fallback (production)
if (process.env.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api') && req.method === 'GET') {
      res.sendFile(path.join(__dirname, '..', 'client', 'dist', 'index.html'));
    } else {
      next();
    }
  });
}

// ─── 404 Handler ────────────────────────────────────────
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// ─── Global Error Handler ───────────────────────────────
app.use((err, req, res, next) => {
  console.error(`[ERROR] ${req.requestId || '-'} ${req.method} ${req.path}:`, err.message);

  // Don't leak error details in production
  if (process.env.NODE_ENV === 'production') {
    res.status(500).json({ error: 'Internal server error' });
  } else {
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});

// ─── Start Server ───────────────────────────────────────
const server = app.listen(PORT, () => {
  console.log(`\n  🛡️  VulnHub Manage — Security Operations Platform`);
  console.log(`  ─────────────────────────────────────────────────`);
  console.log(`  API Server:       http://localhost:${PORT}`);
  console.log(`  Environment:      ${process.env.NODE_ENV || 'development'}`);
  console.log(`  Allowed domains:  ${process.env.ALLOWED_DOMAINS || 'all'}`);
  console.log(`  Security:         OWASP Top 10 hardened`);
  console.log(`  ─────────────────────────────────────────────────`);
  console.log(`  ✓ Helmet (security headers)`);
  console.log(`  ✓ CORS (origin restricted)`);
  console.log(`  ✓ Rate limiting (auth: 20/15min, API: 500/15min)`);
  console.log(`  ✓ Input sanitization (XSS prevention)`);
  console.log(`  ✓ SQL injection detection`);
  console.log(`  ✓ HTTPS enforcement (production)`);
  console.log(`  ✓ JWT validation`);
  console.log(`  ✓ RBAC (5 roles, team scoping)`);
  console.log(`  ✓ Response compression (gzip)`);
  console.log(`  ✓ Audit logging\n`);
});

// ─── Graceful Shutdown ──────────────────────────────────
async function gracefulShutdown(signal) {
  console.log(`\n  ⏹  Received ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    try {
      await prisma.$disconnect();
      console.log('  ✓ Database connections closed');
    } catch (err) {
      console.error('  ✕ Error disconnecting database:', err.message);
    }
    console.log('  ✓ Server stopped\n');
    process.exit(0);
  });
  // Force shutdown after 10s
  setTimeout(() => {
    console.error('  ✕ Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

module.exports = app;
