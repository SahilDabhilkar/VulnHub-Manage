# Environment Variables

All configuration is managed through environment variables. In production, use AWS Secrets Manager instead of a `.env` file.

---

## Complete Variable Reference

### Server

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `4000` | API server port |
| `NODE_ENV` | No | `development` | Environment: `development` or `production` |
| `JWT_SECRET` | **Yes** | — | Secret key for signing JWT tokens. Use a random 64+ character string. |

### Database

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | **Yes** | — | PostgreSQL connection string. Format: `postgresql://user:password@host:5432/dbname?schema=public` |

### Google OAuth

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `GOOGLE_CLIENT_ID` | **Yes** | — | Google OAuth 2.0 Client ID from Google Cloud Console |
| `ALLOWED_DOMAINS` | **Yes** | — | Comma-separated list of allowed email domains (e.g., `yourcompany.com,partner.com`) |

### DevRev

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DEVREV_API_BASE` | No | `https://api.devrev.ai` | DevRev API base URL |
| `DEVREV_PAT` | **Yes** | — | DevRev Personal Access Token |
| `DEVREV_ORG_ID` | No | — | DevRev organization ID |

### AWS

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `AWS_REGION` | No | `ap-south-1` | AWS region for S3 and SES |
| `AWS_S3_BUCKET` | No | `vulnhub-manage-reports` | S3 bucket name for report storage |
| `AWS_SES_FROM_EMAIL` | No | `security@yourcompany.com` | Sender email for SES notifications |

### Frontend

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `CLIENT_URL` | No | `http://localhost:5173` | Frontend URL (for CORS configuration) |

---

## Example .env File

```env
# ─── Server ───────────────────────────────────────────
PORT=4000
NODE_ENV=development
JWT_SECRET=a1b2c3d4e5f6g7h8i9j0-change-this-to-something-random-and-long

# ─── Database (AWS RDS PostgreSQL) ────────────────────
DATABASE_URL="postgresql://vulnhub_admin:MyStr0ngP@ss!@vulnhub-db.abc123.ap-south-1.rds.amazonaws.com:5432/vulnhub_manage?schema=public"

# ─── Google OAuth ─────────────────────────────────────
GOOGLE_CLIENT_ID=123456789-abcdefghijk.apps.googleusercontent.com
ALLOWED_DOMAINS=yourcompany.com

# ─── DevRev ──────────────────────────────────────────
DEVREV_API_BASE=https://api.devrev.ai
DEVREV_PAT=eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...
DEVREV_ORG_ID=don:core:dvrv-us-1:devo/abc123

# ─── AWS ─────────────────────────────────────────────
AWS_REGION=ap-south-1
AWS_S3_BUCKET=vulnhub-manage-reports
AWS_SES_FROM_EMAIL=security@yourcompany.com

# ─── Frontend ────────────────────────────────────────
CLIENT_URL=http://localhost:5173
```

---

## Production Notes

### Use AWS Secrets Manager (not .env files)

In production, store secrets in AWS Secrets Manager and load them at startup:

```bash
aws secretsmanager create-secret \
  --name vulnhub-manage/production \
  --secret-string '{
    "DATABASE_URL": "postgresql://...",
    "JWT_SECRET": "...",
    "GOOGLE_CLIENT_ID": "...",
    "DEVREV_PAT": "..."
  }'
```

Load in your application startup or ECS task definition environment variables.

### Generate a Strong JWT Secret

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### Database URL Format

```
postgresql://USERNAME:PASSWORD@HOSTNAME:PORT/DATABASE?schema=public
```

For RDS with SSL:
```
postgresql://USERNAME:PASSWORD@HOSTNAME:PORT/DATABASE?schema=public&sslmode=require
```
