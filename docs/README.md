# VulnHub Manage — Security Operations Platform

Enterprise-grade security operations platform for managing VAPT schedules, asset inventory, vulnerability lifecycle, and compliance reporting.

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Tech Stack](#tech-stack)
- [Modules](#modules)
- [Getting Started (Local)](#getting-started-local)
- [AWS Deployment Guide](./AWS_DEPLOYMENT.md)
- [DevRev Integration Guide](./DEVREV_INTEGRATION.md)
- [Google OAuth Setup](./GOOGLE_OAUTH_SETUP.md)
- [API Reference](./API_REFERENCE.md)
- [User Roles & Permissions](./ROLES_AND_PERMISSIONS.md)
- [Environment Variables](./ENV_VARIABLES.md)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                         USERS                                    │
│   Security Engineers · Developers · Managers · Admins            │
└──────────────────────────────┬──────────────────────────────────┘
                               │
                    Google OAuth (Domain Whitelisted)
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│                    FRONTEND (React + Vite)                        │
│   CloudFront + S3 (Production)                                   │
│   ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐          │
│   │Dashboard │ │  Assets  │ │  Vulns   │ │   VAPT   │          │
│   └──────────┘ └──────────┘ └──────────┘ └──────────┘          │
│   ┌──────────┐ ┌──────────┐ ┌──────────┐                       │
│   │ Reports  │ │  Users   │ │ Settings │                       │
│   └──────────┘ └──────────┘ └──────────┘                       │
└──────────────────────────────┬──────────────────────────────────┘
                               │ REST API (HTTPS)
┌──────────────────────────────▼──────────────────────────────────┐
│                    BACKEND (Node.js + Express)                    │
│   EC2 / ECS Fargate (Production)                                 │
│                                                                  │
│   ┌─────────────┐  ┌─────────────┐  ┌─────────────┐            │
│   │  Auth Layer │  │  API Routes │  │  Middleware  │            │
│   │  (JWT+OAuth)│  │  (REST v1)  │  │  (RBAC)     │            │
│   └─────────────┘  └─────────────┘  └─────────────┘            │
│                                                                  │
│   ┌─────────────┐  ┌─────────────┐  ┌─────────────┐            │
│   │ DevRev Sync │  │  AWS (S3,   │  │  Audit Log  │            │
│   │  (2-way)    │  │  SES)       │  │             │            │
│   └──────┬──────┘  └──────┬──────┘  └─────────────┘            │
└──────────┼─────────────────┼────────────────────────────────────┘
           │                 │
     ┌─────▼─────┐    ┌─────▼─────┐    ┌─────────────┐
     │  DevRev   │    │  AWS S3   │    │  AWS RDS    │
     │  (Issues, │    │  (Reports,│    │ PostgreSQL  │
     │   SLA,    │    │   Files)  │    │             │
     │   Slack)  │    └───────────┘    └─────────────┘
     └───────────┘
           │
     ┌─────▼─────┐    ┌─────────────┐
     │   Slack   │    │  AWS SES    │
     │  (Alerts) │    │  (Emails)   │
     └───────────┘    └─────────────┘
```

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | React 19, Vite, Tailwind CSS, React Router 7 | SPA with role-based views |
| Backend | Node.js, Express 5 | REST API server |
| ORM | Prisma | Type-safe database access |
| Database | PostgreSQL (AWS RDS) | Primary data store |
| Auth | Google OAuth 2.0 + JWT | Domain-whitelisted SSO |
| File Storage | AWS S3 | Reports, attachments |
| Email | AWS SES | Notifications, reminders |
| Bug Tracking | DevRev | Vulnerability sync, developer workflow |
| Hosting | AWS EC2/ECS + CloudFront | Production deployment |
| Scheduling | AWS EventBridge | Cron jobs (overdue checks) |

---

## Modules

### 1. Dashboard
Real-time metrics: open vulns by severity, VAPT coverage, SLA compliance, engineer workload, weekly trends.

### 2. Asset Library
Central registry of all domains, applications, APIs, and infrastructure. Tracks ownership, criticality, environment, and linked vulnerabilities.

### 3. Vulnerability Management
Full lifecycle from discovery to verified fix. Integrates with DevRev for developer assignment. Auto-calculates SLA deadlines based on severity.

### 4. VAPT Calendar
Automated scheduling based on asset criticality:
- **Critical assets** → Quarterly (every 90 days)
- **Non-critical assets** → Half-yearly (every 180 days)

Auto-creates next schedule when a VAPT is completed.

### 5. Report Generator
Generate VAPT reports, executive summaries, and compliance exports. Auto-populated from vulnerability data. Stored in S3.

### 6. Users & Roles
5 roles with hierarchical permissions:
- **Admin** → Full system access
- **Security Manager** → Manage team, reports, assignments
- **Security Engineer** → File vulns, run VAPTs, generate reports
- **Developer** → View/fix team bugs only
- **ReadOnly** → View only (default for new users)

### 7. API
Full REST API for all modules. Webhook support for external integrations.

### 8. DevRev Integration
Bidirectional sync: vulns created here auto-create DevRev Issues. Status changes sync both ways. Comments sync. SLA breach alerts via DevRev Slack snap-in.

---

## Getting Started (Local)

### Prerequisites
- Node.js 20+
- PostgreSQL 15+ (local or RDS)
- Google Cloud project with OAuth credentials
- DevRev account with API token

### Quick Start

```bash
# Clone the repo
git clone <your-repo-url>
cd vulnhub-manage

# Install dependencies
npm install
cd client && npm install && cd ..

# Copy and configure environment
cp .env.example .env
# Edit .env with your credentials

# Run database migration
npx prisma migrate dev --schema=server/prisma/schema.prisma --name init

# Seed sample data
node server/prisma/seed.js

# Start development (both server + client)
npm run dev
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:4000
- Prisma Studio: `npm run db:studio`

---

## Project Structure

```
vulnhub-manage/
├── server/                     # Backend API
│   ├── index.js                # Express server entry
│   ├── lib/
│   │   ├── prisma.js           # Prisma client instance
│   │   ├── devrev.js           # DevRev API integration
│   │   ├── aws.js              # S3 + SES services
│   │   └── audit.js            # Audit trail logging
│   ├── middleware/
│   │   └── auth.js             # JWT verification + RBAC
│   ├── routes/
│   │   ├── auth.js             # Google OAuth login
│   │   ├── assets.js           # Asset CRUD
│   │   ├── vulnerabilities.js  # Vuln lifecycle
│   │   ├── vapt.js             # VAPT scheduling
│   │   ├── dashboard.js        # Metrics API
│   │   ├── users.js            # User management
│   │   ├── reports.js          # Report generation
│   │   └── devrev.js           # DevRev webhooks
│   └── prisma/
│       ├── schema.prisma       # Database schema
│       └── seed.js             # Sample data
│
├── client/                     # React Frontend
│   ├── src/
│   │   ├── App.jsx             # Routes + auth guards
│   │   ├── context/            # Auth state
│   │   ├── components/         # Shared UI components
│   │   ├── lib/api.js          # API client
│   │   └── pages/              # All page components
│   ├── index.html
│   ├── vite.config.js
│   └── tailwind.config.js
│
├── docs/                       # Documentation
├── .env                        # Environment config
└── package.json
```
