# DevRev Integration Guide

VulnHub Manage integrates bidirectionally with DevRev for vulnerability tracking, developer notifications, and SLA management.

---

## What DevRev Handles

| Feature | How It Works |
|---------|-------------|
| Developer notifications | DevRev notifies assigned developers when vulns are created |
| Slack alerts | DevRev Slack snap-in sends alerts to #security-bugs channel |
| SLA tracking | DevRev SLA policies track response/fix times |
| Developer workflow | Developers update status in DevRev, syncs back to VulnHub |
| Comments | Comments sync bidirectionally between platforms |

## What VulnHub Manage Handles

| Feature | How It Works |
|---------|-------------|
| Asset registry | Full asset inventory with criticality classification |
| VAPT scheduling | Automated quarterly/half-yearly scheduling |
| Report generation | VAPT reports, executive summaries, compliance exports |
| Dashboard metrics | Aggregated KPIs across all assets and vulns |
| User management | Google OAuth + role-based access control |

---

## Setup Steps

### 1. Get Your DevRev API Token

1. Log in to DevRev (https://app.devrev.ai)
2. Go to **Settings → Account → API Tokens**
3. Click **Generate Token**
4. Name it: `VulnHub Manage Integration`
5. Copy the Personal Access Token (PAT)
6. Add to your `.env`:
   ```
   DEVREV_PAT=your-token-here
   DEVREV_API_BASE=https://api.devrev.ai
   ```

### 2. Create a "Security Bug" Issue Type in DevRev

1. Go to **Settings → Customization → Issue Types**
2. Create new type: `Security Bug`
3. Add custom fields:
   - `vulnhub_id` (Text) — stores the VULN-XXXX-XXXX ID
   - `severity` (Dropdown: critical, high, medium, low)
   - `asset_name` (Text)
   - `cvss_score` (Number)

### 3. Set Up Parts (for team scoping)

Create a Part hierarchy in DevRev:
```
Security (top-level)
├── Payment Gateway
├── Auth Service
├── Customer Portal
├── Mobile Banking
├── Internal HR Tool
└── Analytics Dashboard
```

This enables developers to only see issues for their team's applications.

### 4. Configure SLA Policies in DevRev

Go to **Settings → SLAs** and create:

| Severity | Response Time | Resolution Time |
|----------|--------------|-----------------|
| Critical (P0) | 2 hours | 24 hours |
| High (P1) | 4 hours | 3 days |
| Medium (P2) | 24 hours | 14 days |
| Low (P3) | 1 week | Next sprint |

### 5. Install DevRev Snap-ins

From the DevRev Marketplace, install:

1. **Slack Snap-in** — connects DevRev to your Slack workspace
   - Configure channels: `#security-bugs`, `#security-testing`
   - Enable: new issue alerts, status change notifications

2. **SLA Status Change Slack Notifier** — alerts on SLA breaches
   - Filter: Critical + High severity
   - Target channel: `#security-bugs`

3. **Google Calendar AirSync** (optional) — syncs VAPT schedules to calendar

### 6. Register the Webhook

VulnHub Manage receives events from DevRev via webhook. Register it:

**In DevRev:**
1. Go to **Settings → Webhooks**
2. Add new webhook:
   - URL: `https://api.vulnhub.yourcompany.com/api/v1/devrev/webhook`
   - Events: `work_created`, `work_updated`, `work_deleted`
3. DevRev will send a verification challenge — our endpoint handles it automatically

**Or via API:**
```bash
curl -X POST https://api.devrev.ai/webhooks.create \
  -H "Authorization: Bearer YOUR_DEVREV_PAT" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://api.vulnhub.yourcompany.com/api/v1/devrev/webhook",
    "event_types": ["work_created", "work_updated"]
  }'
```

---

## How the Sync Works

### VulnHub → DevRev (Vulnerability Created)

When a security engineer creates a vulnerability in VulnHub Manage:

1. Vuln is saved to PostgreSQL with all fields
2. If `syncToDevrev: true` (default), the system calls DevRev API:
   ```
   POST https://api.devrev.ai/works.create
   {
     "type": "issue",
     "title": "[VULN-2026-0042] SQL Injection in login form",
     "body": "Asset: Payment Gateway\nSeverity: critical\n...",
     "priority": "p0",
     "custom_fields": { "vulnhub_id": "VULN-2026-0042", "severity": "critical" }
   }
   ```
3. DevRev Issue ID is stored on the vuln record (`devrev_id` field)
4. DevRev handles: developer notification, Slack alert, SLA timer start

### VulnHub → DevRev (Status Changed)

When status changes in VulnHub:
```
PATCH /api/v1/vulnerabilities/:id/status
→ Updates PostgreSQL
→ Calls DevRev: POST /works.update { id: devrevId, state: "in_progress" }
```

### DevRev → VulnHub (Webhook)

When a developer updates status in DevRev:
1. DevRev sends webhook to our endpoint
2. We find the vuln by `devrev_id`
3. Map DevRev state to our status
4. Update PostgreSQL

**State mapping:**
| DevRev State | VulnHub Status |
|-------------|---------------|
| open | new |
| in_progress | in_progress |
| in_review | pending_retest |
| resolved | resolved |
| closed | closed |

### Comments Sync

When a comment is added in VulnHub:
```
POST /api/v1/vulnerabilities/:id/comments
→ Saves to PostgreSQL
→ Calls DevRev: POST /timeline-entries.create { object: devrevId, body: comment }
```

---

## Verify Integration

### Check DevRev connection status:
```bash
curl -H "Authorization: Bearer <your-jwt>" \
  https://api.vulnhub.yourcompany.com/api/v1/devrev/status
```

Response:
```json
{
  "configured": true,
  "connected": true,
  "apiBase": "https://api.devrev.ai"
}
```

### Test creating a vuln with DevRev sync:
```bash
curl -X POST https://api.vulnhub.yourcompany.com/api/v1/vulnerabilities \
  -H "Authorization: Bearer <your-jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Test vulnerability",
    "description": "Testing DevRev sync",
    "assetId": "ASSET-001",
    "severity": "medium",
    "stepsToReproduce": "1. Test step",
    "impact": "Test impact",
    "syncToDevrev": true
  }'
```

Check that a corresponding issue appears in DevRev.

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| DevRev issues not creating | Check `DEVREV_PAT` is valid. Check server logs for API errors. |
| Webhook not receiving events | Verify webhook URL is publicly accessible. Check DevRev webhook logs. |
| Status not syncing back | Ensure webhook is registered for `work_updated` events. |
| Wrong DevRev state mapping | Check the state map in `server/lib/devrev.js`. |
| Comments not syncing | Verify the DevRev PAT has timeline-entries permissions. |
