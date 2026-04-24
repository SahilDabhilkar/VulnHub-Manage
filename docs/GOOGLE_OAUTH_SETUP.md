# Google OAuth Setup Guide

VulnHub Manage uses Google OAuth 2.0 for authentication with domain whitelisting — only users with your company email domain can sign in.

---

## How It Works

1. User clicks "Sign in with Google" on the login page
2. Google authenticates the user and returns an ID token
3. Our backend verifies the token with Google
4. Backend checks if the email domain is in the whitelist
5. If valid: creates/finds user, issues JWT, returns session
6. If invalid domain: returns 403 error

**New users automatically get the `readonly` role.** An admin must upgrade their role.

---

## Setup Steps

### 1. Create a Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project: `VulnHub Manage`
3. Enable the **Google Identity** API (no additional APIs needed for basic OAuth)

### 2. Configure OAuth Consent Screen

1. Go to **APIs & Services → OAuth consent screen**
2. User type: **Internal** (if using Google Workspace) or **External**
3. Fill in:
   - App name: `VulnHub Manage`
   - User support email: your email
   - Authorized domains: `yourcompany.com`
   - Developer contact: your email
4. Scopes: add `email`, `profile`, `openid`
5. Save

### 3. Create OAuth 2.0 Credentials

1. Go to **APIs & Services → Credentials**
2. Click **Create Credentials → OAuth client ID**
3. Application type: **Web application**
4. Name: `VulnHub Manage Web Client`
5. Authorized JavaScript origins:
   ```
   http://localhost:5173          (development)
   https://vulnhub.yourcompany.com  (production)
   ```
6. Authorized redirect URIs: (not needed for Google Identity Services, but add anyway)
   ```
   http://localhost:5173
   https://vulnhub.yourcompany.com
   ```
7. Click **Create**
8. Copy the **Client ID** (looks like: `123456789-abcdef.apps.googleusercontent.com`)

### 4. Configure Environment

Add to your `.env`:
```env
GOOGLE_CLIENT_ID=123456789-abcdef.apps.googleusercontent.com
ALLOWED_DOMAINS=yourcompany.com
```

Multiple domains (comma-separated):
```env
ALLOWED_DOMAINS=yourcompany.com,subsidiary.com
```

### 5. Test Locally

1. Start the dev server: `npm run dev`
2. Open http://localhost:5173
3. Click "Sign in with Google"
4. Sign in with your company Google account
5. You should be redirected to the dashboard

---

## Domain Whitelisting

The `ALLOWED_DOMAINS` environment variable controls which email domains can access the platform.

**How it works:**
- When a user signs in, the backend extracts the domain from their email (e.g., `user@yourcompany.com` → `yourcompany.com`)
- If the domain is in the whitelist → access granted
- If not → 403 error: "Access denied — unauthorized email domain"

**Examples:**
```env
# Single domain
ALLOWED_DOMAINS=yourcompany.com

# Multiple domains
ALLOWED_DOMAINS=yourcompany.com,partner.com,contractor.io

# Allow all domains (not recommended for production)
ALLOWED_DOMAINS=
```

---

## Role Assignment After Sign-In

| Scenario | What Happens |
|----------|-------------|
| First-time user signs in | Account created with `readonly` role |
| Existing user signs in | Logged in with their current role |
| Deactivated user signs in | Gets 403 error |
| Non-whitelisted domain | Gets 403 error (no account created) |

**To upgrade a user's role:**
1. Sign in as Admin
2. Go to Users & Roles page
3. Change the user's role from the dropdown
4. The change takes effect on their next API call (JWT contains role)

---

## Google Workspace (Internal App)

If your organization uses Google Workspace, you can set the OAuth consent screen to **Internal**. This means:
- Only users in your Google Workspace org can see the sign-in option
- No need for domain whitelisting (but we keep it as defense-in-depth)
- No app verification needed from Google

---

## Production Checklist

- [ ] OAuth consent screen configured with correct authorized domains
- [ ] Client ID created with production JavaScript origin
- [ ] `GOOGLE_CLIENT_ID` set in production environment
- [ ] `ALLOWED_DOMAINS` set to your company domain(s)
- [ ] Tested sign-in with a real company Google account
- [ ] Verified that non-company emails are rejected
- [ ] First admin user role assigned manually in database or via seed
