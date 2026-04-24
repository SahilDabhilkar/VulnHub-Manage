# Security Implementation

VulnHub Manage is hardened against the OWASP Top 10 and common web application attacks.

---

## OWASP Top 10 Coverage

### A01: Broken Access Control ✅

| Protection | Implementation |
|-----------|---------------|
| Role-based access control (RBAC) | 5 hierarchical roles with `requireMinRole()` middleware on every route |
| Team-based data scoping | Developers only see vulns for their team's assets (query-level filtering) |
| Principle of least privilege | New users default to `readonly` role |
| Resource-level authorization | Users can't access/modify resources outside their scope |
| Admin-only destructive actions | Only admins can delete assets, deactivate users |
| JWT expiry | Tokens expire after 24 hours |

### A02: Cryptographic Failures ✅

| Protection | Implementation |
|-----------|---------------|
| HTTPS enforcement | Redirect HTTP → HTTPS in production |
| No sensitive data in responses | Passwords never stored (Google OAuth), tokens not logged |
| Secure headers | HSTS, no-cache on API responses |
| JWT signed with strong secret | 64+ character random secret |
| Database encryption | RDS encryption at rest enabled |
| S3 encryption | Server-side encryption (AES-256) |

### A03: Injection ✅

| Protection | Implementation |
|-----------|---------------|
| Parameterized queries | Prisma ORM prevents SQL injection by design |
| Input sanitization | Strip `<script>` tags, event handlers, `javascript:` URIs |
| SQL injection detection | Regex-based detection as defense-in-depth layer |
| Content-Type validation | Only accept `application/json` for write operations |
| No raw SQL | All queries go through Prisma's query builder |

### A04: Insecure Design ✅

| Protection | Implementation |
|-----------|---------------|
| Least privilege default | New users are `readonly` |
| Separation of concerns | Security engineers close bugs, not developers |
| Audit trail | All sensitive actions logged with user, timestamp, details |
| Rate limiting | Auth: 20/15min, API: 500/15min, Writes: 30/min |
| Domain whitelisting | Only company email domains can register |

### A05: Security Misconfiguration ✅

| Protection | Implementation |
|-----------|---------------|
| Helmet.js | Sets 15+ security headers automatically |
| Content Security Policy | Restricts script/style/connect sources |
| X-Frame-Options: DENY | Prevents clickjacking |
| X-Content-Type-Options: nosniff | Prevents MIME sniffing |
| Referrer-Policy | strict-origin-when-cross-origin |
| Permissions-Policy | Disables camera, microphone, geolocation |
| No stack traces in production | Error handler strips details |
| CORS restricted | Only allowed origins can make requests |

### A06: Vulnerable and Outdated Components ⚠️

| Protection | Implementation |
|-----------|---------------|
| Pinned dependencies | `package-lock.json` locks versions |
| Regular audits | Run `npm audit` regularly |
| Minimal dependencies | Only essential packages installed |

**Recommendation:** Set up GitHub Dependabot or Snyk for automated vulnerability scanning.

### A07: Identification and Authentication Failures ✅

| Protection | Implementation |
|-----------|---------------|
| No password storage | Google OAuth only — no password database to breach |
| Domain whitelisting | Only `@yourcompany.com` emails can sign in |
| Email verification | Google verifies email before we accept it |
| Account deactivation | Admins can disable accounts instantly |
| Auth rate limiting | 20 attempts per 15 minutes per IP |
| JWT expiry | 24-hour token lifetime |
| Token format validation | Malformed tokens rejected before verification |

### A08: Software and Data Integrity Failures ✅

| Protection | Implementation |
|-----------|---------------|
| Input validation | Required fields enforced, enum values validated |
| Content-Type enforcement | Rejects non-JSON bodies on write endpoints |
| Signed JWTs | Tokens can't be tampered with |
| Audit logging | All changes tracked for integrity verification |
| Prisma schema validation | Database enforces types, constraints, foreign keys |

### A09: Security Logging and Monitoring Failures ✅

| Protection | Implementation |
|-----------|---------------|
| Audit log table | All sensitive actions stored in PostgreSQL |
| Access logs | Morgan logs all HTTP requests |
| Security event logging | SQL injection attempts, auth failures logged |
| Request IDs | Every request gets a unique ID for tracing |
| Structured logging | JSON format for easy parsing by CloudWatch |

**Logged events:**
- User login/registration
- Role changes
- Asset CRUD operations
- Vulnerability creation/status changes
- VAPT completions
- Report generation
- Failed auth attempts
- Suspicious input detection

### A10: Server-Side Request Forgery (SSRF) ✅

| Protection | Implementation |
|-----------|---------------|
| Hardcoded external URLs | DevRev API base URL is from env, not user input |
| No user-controlled URLs | Users can't make the server fetch arbitrary URLs |
| S3 bucket name from config | Not from user input |

---

## Additional Security Measures

### Rate Limiting

| Endpoint | Limit | Window |
|----------|-------|--------|
| Auth endpoints (`/api/v1/auth/*`) | 20 requests | 15 minutes |
| General API | 500 requests | 15 minutes |
| Write operations (POST/PATCH/DELETE) | 30 requests | 1 minute |

### Request Validation

- Maximum body size: 5 MB
- Only `application/json` accepted for write operations
- Parameter pollution prevention (arrays collapsed to last value)
- SQL injection pattern detection in query params

### Headers Set on Every Response

```
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
X-XSS-Protection: 1; mode=block
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Cache-Control: no-store, no-cache, must-revalidate, private (API)
Content-Security-Policy: default-src 'self'; script-src 'self' https://accounts.google.com ...
Strict-Transport-Security: max-age=31536000; includeSubDomains (via Helmet)
```

---

## Security Checklist for Deployment

- [ ] `JWT_SECRET` is a random 64+ character string (not the default)
- [ ] `ALLOWED_DOMAINS` is set to your company domain only
- [ ] `NODE_ENV=production` is set
- [ ] HTTPS is enforced (SSL certificate via ACM)
- [ ] RDS is in a private subnet (not publicly accessible)
- [ ] S3 buckets have public access blocked
- [ ] Security groups restrict access (only ALB → EC2, EC2 → RDS)
- [ ] Secrets are in AWS Secrets Manager (not .env on disk)
- [ ] `npm audit` shows no critical vulnerabilities
- [ ] CloudWatch alarms set for error rates and auth failures
- [ ] Google OAuth redirect URIs only include production domain
- [ ] DevRev webhook URL uses HTTPS
- [ ] Database backups enabled (7+ day retention)
- [ ] Access logs enabled on ALB
