# VAPT Tools Integration Plan

How the Burp Suite VAPT Finding Recorder and VAPT Report Generator integrate into VulnHub Manage with DevRev sync.

---

## Tool 1: VAPT Finding Recorder (Burp Suite Extension)

**What it is:** A Java-based Burp Suite extension (`burp-vapt-recorder-1.0.0.jar`) that lets security engineers record findings during penetration testing directly from Burp Suite.

**What it produces:** A JSON file with this structure:

```json
{
  "exportDate": "2026-04-21 14:30:00",
  "totalFindings": 5,
  "totalRequests": 12,
  "version": "1.0",
  "tool": "Burp VAPT Recorder",
  "findings": [
    {
      "name": "SQL Injection in Login Form",
      "severity": "Critical",
      "notes": "Engineer's notes about the finding...",
      "createdTime": "2026-04-21 10:15:00",
      "lastModified": "2026-04-21 14:20:00",
      "requestCount": 3,
      "requests": [
        {
          "method": "POST",
          "url": "https://pay.company.com/login",
          "host": "pay.company.com",
          "port": 443,
          "protocol": "https",
          "requestHeaders": "POST /login HTTP/1.1\nHost: pay.company.com\n...",
          "requestBody": "username=' OR 1=1--&password=test",
          "responseHeaders": "HTTP/1.1 200 OK\n...",
          "responseBody": "<html>Welcome admin...</html>",
          "responseCode": 200,
          "timestamp": "2026-04-21 10:15:30.123",
          "contentType": "text/html",
          "contentLength": 4521
        }
      ]
    }
  ]
}
```

---

## Tool 2: VAPT Report Generator (Next.js App)

**What it is:** A full Next.js application with Prisma + PostgreSQL that takes the JSON from the Finding Recorder, processes it (optionally with AI via AWS Bedrock), and generates professional VAPT reports in PDF/HTML format.

**Key features:**
- Accepts JSON upload from Burp Finding Recorder
- Also supports OWASP ZAP JSON and manual entry
- Has its own template system (cover page, executive summary, methodology, findings, remediation, appendix)
- Generates branded PDF reports
- Has its own user/team/RBAC system
- Has its own Prisma database with Finding, Report, Evidence, Template models

---

## Integration Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    VAPT EXECUTION FLOW                           │
└─────────────────────────────────────────────────────────────────┘

  Engineer uses Burp Suite
         │
         ▼
  ┌──────────────┐     Exports JSON      ┌──────────────────────┐
  │ Burp Suite + │ ──────────────────────▶│ JSON File            │
  │ VAPT Finding │                        │ (findings + requests │
  │ Recorder     │                        │  + notes + severity) │
  └──────────────┘                        └──────────┬───────────┘
                                                     │
                                          ┌──────────▼───────────┐
                                          │                      │
                              ┌───────────┤  Upload to VulnHub   │
                              │           │  Manage              │
                              │           └──────────────────────┘
                              │
                    ┌─────────▼─────────┐
                    │ VulnHub Manage    │
                    │ Backend           │
                    │                   │
                    │ 1. Parse JSON     │
                    │ 2. Create vulns   │──────▶ DevRev (auto-sync)
                    │ 3. Link to asset  │       creates Issues
                    │ 4. Set SLA        │       notifies devs
                    │ 5. Store evidence │
                    └─────────┬─────────┘
                              │
                    ┌─────────▼─────────┐
                    │ Report Generator  │
                    │                   │
                    │ 1. Pull vulns     │
                    │ 2. Apply template │
                    │ 3. Generate PDF   │
                    │ 4. Store in S3    │
                    └───────────────────┘
```

---

## Integration Plan — Step by Step

### Step 1: JSON Import Endpoint in VulnHub Manage

Create a new API endpoint that accepts the Burp Finding Recorder JSON and bulk-creates vulnerabilities.

**Endpoint:** `POST /api/v1/vulnerabilities/import`

**What it does:**
1. Accepts the JSON file from the Burp Finding Recorder
2. Parses each finding in the `findings[]` array
3. Maps fields:
   - `finding.name` → vulnerability `title`
   - `finding.severity` → vulnerability `severity` (Critical→critical, High→high, etc.)
   - `finding.notes` → vulnerability `description`
   - `finding.requests[0].url` → used to identify the affected asset
   - `finding.requests` → stored as evidence/proof-of-concept
4. Creates a vulnerability record for each finding
5. Auto-syncs each to DevRev (creates DevRev Issues)
6. Returns summary: how many created, how many synced to DevRev

**Field Mapping — Burp Recorder → VulnHub Manage:**

| Burp Recorder Field | VulnHub Manage Field | Notes |
|---------------------|---------------------|-------|
| `finding.name` | `vulnerability.title` | Direct map |
| `finding.severity` | `vulnerability.severity` | Lowercase: Critical→critical |
| `finding.notes` | `vulnerability.description` | Engineer's notes become description |
| `finding.requests[0].url` | Used to match `asset` | Match by domain to Asset Library |
| `finding.requests` | Stored as evidence JSON | Full request/response data |
| `finding.createdTime` | `vulnerability.createdAt` | Preserve original timestamp |
| Auto-generated | `vulnerability.vulnId` | VULN-YYYY-NNNN format |
| Auto-calculated | `vulnerability.slaDeadline` | Based on severity (7/15/30/45 days) |

**Role required:** `security_engineer` or above

### Step 2: Asset Auto-Matching from Request URLs

When importing findings, the system should try to match the request URL's domain to an existing asset:

1. Extract domain from `finding.requests[0].url` (e.g., `pay.company.com`)
2. Search Asset Library for an asset with matching `domain` field
3. If found → link vulnerability to that asset
4. If not found → require the engineer to select the asset manually (or create one)

### Step 3: DevRev Sync on Import

For each vulnerability created from the import:

1. Call DevRev `POST /works.create` with:
   - `title`: `[VULN-ID] finding.name`
   - `body`: finding.notes + first request URL + severity
   - `priority`: severity mapped (critical→p0, high→p1, medium→p2, low→p3)
   - `custom_fields`: vulnhub_id, severity, asset_name
2. Store returned DevRev Issue ID on the vulnerability record
3. DevRev handles developer notifications (Slack + email)

### Step 4: Report Generator Integration

Two options for report generation:

**Option A: Embed Report Generator (Recommended)**
- The VAPT Report Generator runs as a separate service alongside VulnHub Manage
- VulnHub Manage sends the findings JSON to the Report Generator's API
- Report Generator processes it, applies template, generates PDF
- PDF is stored in S3 and linked back to VulnHub Manage

**Option B: Built-in Report Generation**
- Build a simpler report generator directly in VulnHub Manage
- Pull vulnerabilities for an asset from the database
- Generate a structured JSON/HTML report
- Convert to PDF using a library (puppeteer or pdfkit)
- Store in S3

### Step 5: Frontend — JSON Upload Page

Add a new page in VulnHub Manage: `/vulnerabilities/import`

**Features:**
- Drag-and-drop JSON file upload (same UX as the Report Generator's uploader)
- Preview: show finding count, severity breakdown before import
- Asset selection: if auto-match fails, let engineer pick the asset
- DevRev sync toggle (on by default)
- Import button → creates all vulns → shows summary
- Link to view imported vulnerabilities

### Step 6: VAPT Workflow Integration

The full workflow becomes:

```
1. Manager schedules VAPT for an asset, assigns engineer
2. Engineer starts VAPT (status: in_progress)
3. Engineer uses Burp Suite + VAPT Finding Recorder during testing
4. Engineer exports findings as JSON from Burp
5. Engineer uploads JSON to VulnHub Manage → /vulnerabilities/import
6. System creates vulnerabilities, syncs to DevRev
7. Developers get notified via DevRev (Slack + email)
8. Engineer completes VAPT
9. Engineer generates report (pulls all vulns for the asset)
10. Manager reviews, schedules next VAPT
```

---

## API Specification

### Import Findings from Burp Recorder

```
POST /api/v1/vulnerabilities/import
Min Role: security_engineer
Content-Type: application/json

Body: {
  "assetId": "ASSET-001",           // Required: target asset
  "vaptScheduleId": "uuid",         // Optional: link to active VAPT
  "syncToDevrev": true,             // Default: true
  "data": {                          // The Burp Recorder JSON
    "exportDate": "...",
    "totalFindings": 5,
    "findings": [...]
  }
}

Response: {
  "imported": 5,
  "synced_to_devrev": 5,
  "vulnerabilities": [
    { "vulnId": "VULN-2026-0043", "title": "SQL Injection...", "devrevId": "ISS-12350" },
    ...
  ],
  "errors": []
}
```

### Generate Report from Vulnerabilities

```
POST /api/v1/reports/generate
Min Role: security_engineer

Body: {
  "reportType": "vapt",
  "assetId": "ASSET-001",
  "testingPeriodStart": "2026-04-01",
  "testingPeriodEnd": "2026-04-21",
  "notes": "Q2 quarterly VAPT"
}

Response: {
  "report": { "reportId": "RPT-2026-008", ... },
  "findings": 5,
  "s3Key": "reports/RPT-2026-008.json"
}
```

---

## Implementation Priority

| Priority | Task | Effort |
|----------|------|--------|
| **P0** | JSON import endpoint (`/vulnerabilities/import`) | 1 day |
| **P0** | Asset auto-matching from request URLs | 0.5 day |
| **P0** | DevRev sync on bulk import | Already built, just loop |
| **P1** | Frontend upload page (`/vulnerabilities/import`) | 1 day |
| **P1** | Link import to active VAPT schedule | 0.5 day |
| **P2** | Report Generator service integration | 2-3 days |
| **P2** | PDF generation from vulnerability data | 2 days |
| **P3** | Direct Burp Suite → VulnHub API (skip JSON file) | 1 day |

**Total estimated: 1 week for P0+P1, 2 weeks for everything.**
