# User Roles & Permissions

VulnHub Manage uses a hierarchical role-based access control (RBAC) system with 5 roles.

---

## Role Hierarchy

```
Admin (Level 5)
  └── Security Manager (Level 4)
       └── Security Engineer (Level 3)
            └── Developer (Level 2)
                 └── ReadOnly (Level 1) ← DEFAULT
```

Higher roles inherit all permissions of lower roles.

---

## Default Role

**Every new user who signs in via Google OAuth is assigned the `readonly` role by default.**

This follows the principle of least privilege. An Admin must explicitly upgrade a user's role after they first sign in.

---

## Role Definitions

### 👁️ ReadOnly (Default)

View-only access. Cannot create, edit, or delete anything.

| Permission | Access |
|-----------|--------|
| View dashboard (summary) | ✅ |
| View asset library | ✅ |
| View vulnerability list | ✅ |
| View VAPT calendar | ✅ |
| Download published reports | ✅ |
| Create or edit records | ❌ |
| Change vulnerability status | ❌ |
| Generate reports | ❌ |
| API write endpoints | ❌ |

---

### 💻 Developer

Receives vulnerability reports for their team's assets. Can update fix status and add comments.

| Permission | Access |
|-----------|--------|
| All ReadOnly permissions | ✅ |
| View vulns for own team's assets only | ✅ |
| Update vuln status (In Progress / Fixed) | ✅ |
| Add comments on vulnerabilities | ✅ |
| Attach fix references (PR links) | ✅ |
| View reports for own team's assets | ✅ |
| Close/resolve vulns | ❌ (security does this) |
| View vulns from other teams | ❌ |
| Access VAPT calendar (write) | ❌ |
| Modify severity levels | ❌ |

**Team scoping:** A developer with `team: "Payments"` only sees vulnerabilities linked to assets owned by the Payments team. They never see bugs for Auth Service or other teams.

---

### 🛡️ Security Engineer

Files vulnerabilities, performs VAPTs, manages the security testing lifecycle.

| Permission | Access |
|-----------|--------|
| All Developer permissions | ✅ |
| View ALL vulns across organization | ✅ |
| Create new vulnerabilities | ✅ |
| Close / resolve vulnerabilities | ✅ |
| Create and manage assets | ✅ |
| Mark VAPT tests as complete | ✅ |
| Schedule new VAPTs | ✅ |
| Upload test reports and evidence | ✅ |
| Generate VAPT reports | ✅ |
| Add or remove users | ❌ |
| Change asset criticality | ❌ |
| System configuration | ❌ |

---

### 📊 Security Manager

Oversees the full security program. Assigns work, views all reports and metrics.

| Permission | Access |
|-----------|--------|
| All Security Engineer permissions | ✅ |
| Assign assets to engineers | ✅ |
| Change asset criticality classification | ✅ |
| View full dashboard with all metrics | ✅ |
| Generate executive & compliance reports | ✅ |
| Export reports (PDF / CSV / JSON) | ✅ |
| Manage notification settings | ✅ |
| Reassign vulns across teams | ✅ |
| View user list | ✅ |
| System administration | ❌ |

---

### ⚙️ Admin

Platform administrator. Full access to everything.

| Permission | Access |
|-----------|--------|
| All Security Manager permissions | ✅ |
| Add / remove / edit users | ✅ |
| Assign and change user roles | ✅ |
| Configure DevRev integration | ✅ |
| Configure Slack / Email / Calendar | ✅ |
| Set SLA thresholds and policies | ✅ |
| Manage API keys and webhooks | ✅ |
| View full audit logs | ✅ |
| System configuration and backup | ✅ |
| Deactivate/activate users | ✅ |
| Delete assets | ✅ |

---

## Permission Matrix

| Permission | ReadOnly | Developer | Sec Engineer | Sec Manager | Admin |
|-----------|:--------:|:---------:|:------------:|:-----------:|:-----:|
| View dashboard | ✅ | ✅ | ✅ | ✅ | ✅ |
| View vulns (own team) | ✅ | ✅ | ✅ | ✅ | ✅ |
| View vulns (all teams) | ✅ | ❌ | ✅ | ✅ | ✅ |
| Create vulnerabilities | ❌ | ❌ | ✅ | ✅ | ✅ |
| Update vuln status | ❌ | ✅ | ✅ | ✅ | ✅ |
| Close / resolve vulns | ❌ | ❌ | ✅ | ✅ | ✅ |
| Manage assets | ❌ | ❌ | ✅ | ✅ | ✅ |
| Change asset criticality | ❌ | ❌ | ❌ | ✅ | ✅ |
| Schedule VAPTs | ❌ | ❌ | ✅ | ✅ | ✅ |
| Complete VAPTs | ❌ | ❌ | ✅ | ✅ | ✅ |
| Generate reports | ❌ | ❌ | ✅ | ✅ | ✅ |
| View user list | ❌ | ❌ | ❌ | ✅ | ✅ |
| Manage users & roles | ❌ | ❌ | ❌ | ❌ | ✅ |
| API write access | ❌ | ✅ | ✅ | ✅ | ✅ |
| System configuration | ❌ | ❌ | ❌ | ❌ | ✅ |
| Delete assets | ❌ | ❌ | ❌ | ❌ | ✅ |

---

## How to Assign Roles

### First Admin Setup

After deploying, the first admin must be set manually:

```sql
-- Connect to your PostgreSQL database
UPDATE users SET role = 'admin' WHERE email = 'your-email@yourcompany.com';
```

Or use the seed script which creates a default admin user.

### Subsequent Role Changes

1. Sign in as Admin
2. Navigate to **Users & Roles** page
3. Find the user in the list
4. Select their new role from the dropdown
5. Change takes effect immediately

### Via API

```bash
curl -X PATCH https://api.vulnhub.yourcompany.com/api/v1/users/<user-id>/role \
  -H "Authorization: Bearer <admin-jwt>" \
  -H "Content-Type: application/json" \
  -d '{"role": "security_engineer"}'
```

---

## Team-Based Scoping

Developers are scoped to their team's assets. This is controlled by the `team` field on the user record.

**How it works:**
- User has `team: "Payments"`
- When they query vulnerabilities, the API filters: `WHERE asset.owner LIKE '%Payments%'`
- They only see vulns for assets owned by teams matching their team name

**Setting a user's team:**
```bash
curl -X PATCH https://api.vulnhub.yourcompany.com/api/v1/users/<user-id>/team \
  -H "Authorization: Bearer <admin-jwt>" \
  -H "Content-Type: application/json" \
  -d '{"team": "Payments"}'
```

---

## Audit Trail

All role changes and sensitive actions are logged in the `audit_logs` table:

```json
{
  "action": "user.role_changed",
  "userId": "admin-user-id",
  "resourceId": "target-user-id",
  "details": { "from": "readonly", "to": "security_engineer", "targetEmail": "user@company.com" }
}
```
