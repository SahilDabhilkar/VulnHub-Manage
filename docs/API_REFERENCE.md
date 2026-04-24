# API Reference

Base URL: `https://api.vulnhub.yourcompany.com/api/v1`

All endpoints require Bearer token authentication (except `/auth/config` and `/auth/google`).

---

## Authentication

### Get OAuth Config
```
GET /auth/config
```
Returns Google Client ID and allowed domains. Public endpoint.

### Google Sign-In
```
POST /auth/google
Body: { "credential": "<google_id_token>" }
```
Returns JWT token and user object.

### Get Current User
```
GET /auth/me
Headers: Authorization: Bearer <jwt>
```

---

## Assets

### List Assets
```
GET /assets?search=&criticality=&asset_type=&environment=&page=1&limit=50
Min Role: readonly
```

### Get Asset Detail
```
GET /assets/:id
Min Role: readonly
```
Returns asset with linked vulnerabilities, VAPT schedules, and reports.

### Create Asset
```
POST /assets
Min Role: security_engineer
Body: {
  "name": "Payment Gateway",
  "domain": "pay.example.com",
  "assetType": "web_app",        // web_app | mobile_app | api | infrastructure | domain
  "owner": "Payments Team",
  "criticality": "critical",     // critical | non_critical
  "environment": "production",   // production | staging | dev
  "ipAddress": "10.0.1.50",
  "techStack": "React, Node.js, PostgreSQL",
  "complianceTags": "PCI,SOC2",
  "description": "Main payment processing system"
}
```

### Update Asset
```
PATCH /assets/:id
Min Role: security_engineer (criticality change requires security_manager)
Body: { "name": "Updated Name", ... }
```

### Delete Asset
```
DELETE /assets/:id
Min Role: admin
```

---

## Vulnerabilities

### List Vulnerabilities
```
GET /vulnerabilities?severity=&status=&asset_id=&search=&page=1&limit=50
Min Role: readonly
Note: Developers only see vulns for their team's assets
```

### Get Vulnerability Detail
```
GET /vulnerabilities/:id
Min Role: readonly
```
Returns vulnerability with comments.

### Create Vulnerability
```
POST /vulnerabilities
Min Role: security_engineer
Body: {
  "title": "SQL Injection in login form",
  "description": "Detailed description...",
  "assetId": "ASSET-001",           // or UUID
  "severity": "critical",           // critical | high | medium | low
  "stepsToReproduce": "1. Go to...",
  "impact": "Full database access",
  "cvssScore": 9.8,
  "cweId": "CWE-89",
  "owaspCategory": "A03:2021",
  "remediation": "Use parameterized queries",
  "assignedTeam": "Payments",
  "syncToDevrev": true              // default: true
}
```
Response includes auto-generated `vulnId` (VULN-YYYY-NNNN), `slaDeadline`, and `devrevId`.

### Update Vulnerability Status
```
PATCH /vulnerabilities/:id/status
Min Role: developer (closing requires security_engineer)
Body: { "status": "in_progress" }
Valid statuses: new, in_review, in_progress, pending_retest, resolved, closed, wont_fix, duplicate, false_positive
```

### Add Comment
```
POST /vulnerabilities/:id/comments
Min Role: developer
Body: { "comment": "Fix deployed in PR #123" }
```
Comment is also synced to DevRev if the vuln has a `devrevId`.

---

## VAPT Schedule

### List Schedule
```
GET /vapt/schedule?status=&assigned_to=&page=1&limit=50
Min Role: readonly
```

### Create Schedule Entry
```
POST /vapt/schedule
Min Role: security_engineer
Body: {
  "assetId": "ASSET-001",
  "assignedToId": "<user-uuid>",
  "vaptType": "full",              // full | partial | retest
  "nextDueDate": "2026-07-15",
  "scopeNotes": "Focus on API endpoints"
}
```

### Mark VAPT Complete
```
PATCH /vapt/:id/complete
Min Role: security_engineer
```
Auto-creates next scheduled VAPT:
- Critical assets: +90 days
- Non-critical assets: +180 days

### Update VAPT Status
```
PATCH /vapt/:id/status
Min Role: security_engineer
Body: { "status": "in_progress" }
Valid: scheduled, in_progress, completed, overdue
```

### Check Overdue (Cron Endpoint)
```
POST /vapt/check-overdue
Min Role: admin
```
Marks overdue entries and sends reminder emails. Called by EventBridge daily.

---

## Dashboard

### Get Metrics
```
GET /dashboard/metrics
Min Role: readonly
```
Returns:
```json
{
  "totalAssets": 142,
  "vaptCoverage": 87,
  "overdueVapts": 6,
  "openVulns": { "critical": 24, "high": 47, "medium": 89, "low": 31 },
  "totalOpenVulns": 191,
  "vulnsThisWeek": 12,
  "resolvedThisWeek": 8,
  "slaCompliance": { "critical": 92, "high": 88, "medium": 76, "low": 95 },
  "engineerWorkload": [
    { "id": "...", "name": "Arjun S.", "assignedAssets": 12, "openVulns": 8 }
  ]
}
```

---

## Users

### List Users
```
GET /users?role=&team=&search=&active=true
Min Role: security_manager
```

### Update User Role
```
PATCH /users/:id/role
Min Role: admin
Body: { "role": "security_engineer" }
Valid: admin, security_manager, security_engineer, developer, readonly
```

### Update User Team
```
PATCH /users/:id/team
Min Role: admin
Body: { "team": "Payments" }
```

### Deactivate User
```
PATCH /users/:id/deactivate
Min Role: admin
```

### Activate User
```
PATCH /users/:id/activate
Min Role: admin
```

---

## Reports

### List Reports
```
GET /reports?report_type=&asset_id=&page=1&limit=20
Min Role: readonly
```

### Generate Report
```
POST /reports/generate
Min Role: security_engineer
Body: {
  "reportType": "vapt",           // vapt | executive | compliance
  "assetId": "ASSET-001",         // required for vapt type
  "testingPeriodStart": "2026-04-01",
  "testingPeriodEnd": "2026-04-15",
  "notes": "Q2 quarterly assessment"
}
```

### Get Report Detail
```
GET /reports/:id
Min Role: readonly
```

---

## DevRev

### Webhook (receives DevRev events)
```
POST /devrev/webhook
No auth required (DevRev sends directly)
```

### Get DevRev Issue
```
GET /devrev/issue/:devrevId
Min Role: readonly
```

### Check Integration Status
```
GET /devrev/status
Min Role: admin
```

---

## Health Check
```
GET /api/health
No auth required
```
Returns: `{ "status": "ok", "timestamp": "...", "version": "1.0.0" }`

---

## Error Responses

All errors follow this format:
```json
{
  "error": "Human-readable error message",
  "detail": "Optional additional context"
}
```

| Status Code | Meaning |
|-------------|---------|
| 400 | Bad request (missing/invalid fields) |
| 401 | Not authenticated (missing/invalid token) |
| 403 | Insufficient permissions |
| 404 | Resource not found |
| 429 | Rate limited (500 requests per 15 minutes) |
| 500 | Internal server error |


---

## API Keys

External systems authenticate using API keys instead of Google OAuth tokens.

### Authentication Methods

The API supports two authentication methods:

| Method | Header | Use Case |
|--------|--------|----------|
| JWT (User session) | `Authorization: Bearer <jwt_token>` | Frontend, user interactions |
| API Key | `X-API-Key: vhm_xxxxxxxx...` | CI/CD, scanners, external tools |

### API Key Features

- **Role-scoped**: Each key inherits permissions from its owner's role (or a lower role if specified)
- **IP whitelisting**: Optionally restrict key usage to specific IPs/CIDRs
- **Expiry dates**: Keys can auto-expire
- **Read-only mode**: Keys can be restricted to GET requests only
- **Usage tracking**: Last used timestamp and total usage count
- **Hashed storage**: Keys are SHA-256 hashed in the database (never stored in plaintext)
- **Rotation**: Rotate keys without downtime (old key deactivated, new key issued)
- **Audit logged**: Every key creation, use, and deletion is logged

### List API Keys
```
GET /api-keys
Min Role: developer (sees own keys), admin (sees all)
```

### Create API Key
```
POST /api-keys
Min Role: developer
Body: {
  "name": "Burp Suite Scanner",
  "scope": "read_write",           // "read" or "read_write"
  "roleScope": "security_engineer", // optional: override role (must be <= your role)
  "ipWhitelist": ["10.0.1.50", "192.168.1.0/24"],  // optional
  "expiresAt": "2027-01-01T00:00:00Z"              // optional
}
```

Response (key shown ONLY once):
```json
{
  "apiKey": {
    "id": "uuid",
    "name": "Burp Suite Scanner",
    "key": "vhm_a1b2c3d4e5f6...",
    "keyPrefix": "vhm_a1b2",
    "scope": "read_write",
    "expiresAt": "2027-01-01T00:00:00Z"
  },
  "warning": "Save this API key now. It will not be shown again."
}
```

### Deactivate Key
```
PATCH /api-keys/:id/deactivate
Min Role: developer (own keys), admin (any key)
```

### Activate Key
```
PATCH /api-keys/:id/activate
Min Role: admin
```

### Rotate Key
```
PATCH /api-keys/:id/rotate
Min Role: developer (own keys)
```
Deactivates the old key and creates a new one with the same settings.

### Delete Key
```
DELETE /api-keys/:id
Min Role: developer (own keys), admin (any key)
```

### Using an API Key

```bash
# Example: List assets using API key
curl -H "X-API-Key: vhm_a1b2c3d4e5f6..." \
  https://api.vulnhub.yourcompany.com/api/v1/assets

# Example: Create a vulnerability from a scanner
curl -X POST \
  -H "X-API-Key: vhm_a1b2c3d4e5f6..." \
  -H "Content-Type: application/json" \
  -d '{"title": "SQLi found by scanner", "severity": "critical", ...}' \
  https://api.vulnhub.yourcompany.com/api/v1/vulnerabilities
```

### Security Controls on API Keys

| Control | Description |
|---------|-------------|
| IP Whitelist | Key only works from specified IPs/CIDRs |
| Scope (read/read_write) | Read-only keys can't POST/PATCH/DELETE |
| Role Scope | Key can't exceed owner's role level |
| Expiry | Auto-deactivates after expiry date |
| Rate Limiting | Same limits as user sessions (500/15min) |
| Audit Logging | Every use logged with IP, timestamp, endpoint |
| Hash Storage | Key never stored in plaintext (SHA-256) |
| Rotation | Old key immediately deactivated on rotate |
