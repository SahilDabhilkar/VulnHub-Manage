import { useState } from 'react';

const API_BASE = '/api/v1';

const ENDPOINTS = [
  {
    group: 'Authentication',
    description: 'Authenticate with JWT tokens or API keys',
    items: [
      { method: 'POST', path: '/auth/google', summary: 'Sign in with Google OAuth', body: '{ "token": "google_id_token" }', response: '{ "token": "jwt_token", "user": { ... } }', role: 'public' },
    ],
  },
  {
    group: 'Assets',
    description: 'Manage your asset inventory — applications, domains, APIs, and infrastructure',
    items: [
      { method: 'GET', path: '/assets', summary: 'List all assets', params: 'search, page, limit', response: '{ "assets": [...], "total": 42 }', role: 'readonly' },
      { method: 'GET', path: '/assets/:id', summary: 'Get asset details', response: '{ "asset": { "id": "...", "name": "...", ... } }', role: 'readonly' },
      { method: 'POST', path: '/assets', summary: 'Create a new asset', body: '{ "name": "Payment Gateway", "domain": "pay.example.com", "assetType": "web_app", "owner": "Payments Team", "criticality": "critical", "environment": "production" }', response: '{ "asset": { ... } }', role: 'security_manager' },
    ],
  },
  {
    group: 'Vulnerabilities',
    description: 'Report, track, and manage security vulnerabilities across your assets',
    items: [
      { method: 'GET', path: '/vulnerabilities', summary: 'List all vulnerabilities', params: 'severity, status, asset_id, search, page, limit', response: '{ "vulnerabilities": [...], "total": 128 }', role: 'readonly' },
      { method: 'GET', path: '/vulnerabilities/:id', summary: 'Get vulnerability details with comments', response: '{ "vulnerability": { "vulnId": "VULN-2026-0001", "title": "...", "comments": [...] } }', role: 'readonly' },
      { method: 'POST', path: '/vulnerabilities', summary: 'Report a new vulnerability', body: '{ "title": "SQL Injection in Login", "description": "...", "assetId": "uuid", "severity": "critical", "stepsToReproduce": "...", "impact": "...", "cvssScore": 9.8, "cweId": "CWE-89", "owaspCategory": "A03:2021" }', response: '{ "vulnerability": { "vulnId": "VULN-2026-0042", ... } }', role: 'security_engineer' },
      { method: 'PATCH', path: '/vulnerabilities/:id/status', summary: 'Change vulnerability status (reason required)', body: '{ "status": "in_review", "reason": "Started triage review" }', response: '{ "vulnerability": { ... }, "comment": { ... } }', role: 'developer' },
      { method: 'POST', path: '/vulnerabilities/:id/comments', summary: 'Add a comment', body: '{ "comment": "Confirmed on staging env" }', response: '{ "comment": { "id": "...", "comment": "...", "user": { ... } } }', role: 'developer' },
      { method: 'GET', path: '/vulnerabilities/:id/evidence', summary: 'Get HTTP evidence for a vulnerability', response: '{ "evidence": [{ "method": "POST", "url": "...", "requestHeaders": "...", ... }] }', role: 'readonly' },
    ],
  },
  {
    group: 'Import & Export',
    description: 'Bulk import from Burp Suite VAPT Findings Recorder or export for report generation',
    items: [
      { method: 'POST', path: '/vulnerabilities/import', summary: 'Bulk import from Burp JSON', body: '{ "assetId": "uuid", "data": { "findings": [{ "name": "XSS", "severity": "High", "requests": [...] }] } }', response: '{ "imported": 12, "syncedToDevrev": 12, "vulnerabilities": [...] }', role: 'security_engineer' },
      { method: 'GET', path: '/vulnerabilities/export', summary: 'Export vulns for report generator', params: 'assetId (required), vaptScheduleId', response: '{ "findings": [...], "asset": { ... } }', role: 'security_engineer' },
      { method: 'GET', path: '/vulnerabilities/match-asset', summary: 'Auto-match asset by domain', params: 'domain', response: '{ "asset": { "id": "...", "name": "..." } }', role: 'security_engineer' },
    ],
  },
  {
    group: 'VAPT Schedule',
    description: 'Schedule and track Vulnerability Assessment and Penetration Testing engagements',
    items: [
      { method: 'GET', path: '/vapt/schedule', summary: 'List VAPT schedules', params: 'status, asset_id', response: '{ "schedule": [...] }', role: 'readonly' },
      { method: 'POST', path: '/vapt/schedule', summary: 'Create a VAPT schedule', body: '{ "assetId": "uuid", "assignedToId": "uuid", "nextDueDate": "2026-06-01", "vaptType": "full", "scopeNotes": "..." }', response: '{ "schedule": { ... } }', role: 'security_manager' },
      { method: 'PATCH', path: '/vapt/schedule/:id/status', summary: 'Update VAPT status', body: '{ "status": "in_progress" }', role: 'security_engineer' },
    ],
  },
  {
    group: 'Reports',
    description: 'Generate VAPT, executive, and compliance reports',
    items: [
      { method: 'GET', path: '/reports', summary: 'List generated reports', response: '{ "reports": [...] }', role: 'readonly' },
      { method: 'POST', path: '/reports/generate', summary: 'Generate a VAPT report', body: '{ "reportType": "vapt", "assetId": "uuid", "testingPeriodStart": "2026-01-01", "testingPeriodEnd": "2026-01-15" }', response: '{ "report": { "reportId": "RPT-2026-001", ... } }', role: 'security_engineer' },
    ],
  },
  {
    group: 'Users',
    description: 'Manage users, roles, and team assignments',
    items: [
      { method: 'GET', path: '/users', summary: 'List all users', role: 'security_manager' },
      { method: 'PATCH', path: '/users/:id/role', summary: 'Change user role', body: '{ "role": "security_engineer" }', role: 'admin' },
      { method: 'PATCH', path: '/users/:id/team', summary: 'Assign user to team', body: '{ "team": "Payments" }', role: 'security_manager' },
    ],
  },
  {
    group: 'API Keys',
    description: 'Manage API keys for programmatic access',
    items: [
      { method: 'GET', path: '/api-keys', summary: 'List your API keys', role: 'developer' },
      { method: 'POST', path: '/api-keys', summary: 'Create a new API key', body: '{ "name": "CI/CD Pipeline", "scope": "read_write", "ipWhitelist": ["10.0.1.0/24"] }', response: '{ "apiKey": { "key": "vhm_...", "keyPrefix": "vhm_ab12" } }', role: 'developer' },
      { method: 'POST', path: '/api-keys/:id/rotate', summary: 'Rotate an API key', role: 'developer' },
      { method: 'DELETE', path: '/api-keys/:id', summary: 'Delete an API key', role: 'developer' },
    ],
  },
  {
    group: 'Dashboard',
    description: 'Aggregated metrics and analytics',
    items: [
      { method: 'GET', path: '/dashboard/metrics', summary: 'Get vulnerability metrics', response: '{ "total": 128, "byStatus": {...}, "bySeverity": {...}, "mttr": 72 }', role: 'readonly' },
      { method: 'GET', path: '/dashboard/risk-scores', summary: 'Get asset risk scores', response: '{ "scores": [{ "asset": "...", "score": 8.5 }] }', role: 'readonly' },
    ],
  },
];

const METHOD_STYLES = {
  GET: { bg: 'rgba(74,240,160,0.12)', color: '#4af0a0' },
  POST: { bg: 'rgba(74,184,240,0.12)', color: '#4ab8f0' },
  PATCH: { bg: 'rgba(240,184,74,0.12)', color: '#f0b84a' },
  DELETE: { bg: 'rgba(240,90,74,0.12)', color: '#f05a4a' },
  PUT: { bg: 'rgba(139,92,246,0.12)', color: '#8b5cf6' },
};

const ROLE_COLORS = {
  public: 'var(--muted)', readonly: 'var(--muted)', developer: 'var(--accent2)',
  security_engineer: 'var(--accent)', security_manager: 'var(--purple)', admin: 'var(--danger)',
};

export default function ApiDocsPage() {
  const [expandedItems, setExpandedItems] = useState({});
  const [search, setSearch] = useState('');
  const [copiedPath, setCopiedPath] = useState('');

  const toggle = (key) => setExpandedItems(prev => ({ ...prev, [key]: !prev[key] }));

  const copyCurl = (item) => {
    const method = item.method === 'GET' ? '' : ` -X ${item.method}`;
    const headers = '-H "X-API-Key: vhm_your_key_here" -H "Content-Type: application/json"';
    const body = item.body ? ` -d '${item.body}'` : '';
    const url = `http://localhost:4000${API_BASE}${item.path.replace(/:(\w+)/g, '{$1}')}`;
    const curl = `curl${method} ${headers}${body} "${url}"`;
    navigator.clipboard.writeText(curl);
    setCopiedPath(item.path);
    setTimeout(() => setCopiedPath(''), 2000);
  };

  const filteredGroups = ENDPOINTS.map(g => ({
    ...g,
    items: g.items.filter(item =>
      item.path.toLowerCase().includes(search.toLowerCase()) ||
      item.summary.toLowerCase().includes(search.toLowerCase()) ||
      item.method.toLowerCase().includes(search.toLowerCase())
    ),
  })).filter(g => g.items.length > 0);

  return (
    <div className="max-w-4xl">
      <div className="mb-6">
        <h1 className="text-xl font-semibold mb-1" style={{ color: 'var(--text)' }}>API Documentation</h1>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          Complete REST API reference for VulnHub Manage. Use API keys or JWT tokens to authenticate.
        </p>
      </div>

      {/* Authentication Guide */}
      <div className="card mb-4 animate-fade-in stagger-1">
        <div className="text-[10px] font-mono uppercase tracking-wider mb-3" style={{ color: 'var(--accent)' }}>Authentication</div>
        <p className="text-xs mb-3" style={{ color: 'var(--muted)' }}>All API requests require authentication. You can authenticate using one of two methods:</p>

        <div className="grid grid-cols-1 md:grid-cols-1 gap-3 mb-3">
          <div className="rounded-lg p-3" style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}>
            <div className="text-xs font-medium mb-1" style={{ color: 'var(--text)' }}>🔑 API Key (recommended for scripts/CI)</div>
            <code className="text-[11px] font-mono block mt-2 p-2 rounded" style={{ background: 'var(--bg)', color: 'var(--accent)' }}>
              X-API-Key: vhm_your_key_here
            </code>
          </div>
        </div>

        <div className="text-xs" style={{ color: 'var(--muted)' }}>
          API keys inherit the permissions of the user who created them. Create one at <span style={{ color: 'var(--accent2)' }}>/api-keys</span>.
        </div>
      </div>

      {/* Rate Limits & Roles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div className="card animate-fade-in stagger-2">
          <div className="text-[10px] font-mono uppercase tracking-wider mb-3" style={{ color: 'var(--warn)' }}>Rate Limits</div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1" style={{ borderBottom: '1px solid var(--border)' }}>
              <span style={{ color: 'var(--muted)' }}>Auth endpoints</span>
              <span className="font-mono" style={{ color: 'var(--text)' }}>20 req / 15 min</span>
            </div>
            <div className="flex justify-between py-1" style={{ borderBottom: '1px solid var(--border)' }}>
              <span style={{ color: 'var(--muted)' }}>API endpoints</span>
              <span className="font-mono" style={{ color: 'var(--text)' }}>500 req / 15 min</span>
            </div>
            <div className="flex justify-between py-1">
              <span style={{ color: 'var(--muted)' }}>Exceeded</span>
              <span className="font-mono" style={{ color: 'var(--danger)' }}>429 Too Many Requests</span>
            </div>
          </div>
        </div>

        <div className="card animate-fade-in stagger-3">
          <div className="text-[10px] font-mono uppercase tracking-wider mb-3" style={{ color: 'var(--purple)' }}>Roles (least → most privileged)</div>
          <div className="space-y-1.5 text-xs">
            {[
              { role: 'readonly', desc: 'View data only' },
              { role: 'developer', desc: 'Comment, update own team\'s vulns' },
              { role: 'security_engineer', desc: 'Create/close vulns, import, reports' },
              { role: 'security_manager', desc: 'Manage assets, VAPT, assign roles' },
              { role: 'admin', desc: 'Full system access' },
            ].map(r => (
              <div key={r.role} className="flex items-center gap-2 py-1" style={{ borderBottom: '1px solid var(--border)' }}>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded" style={{ background: `${ROLE_COLORS[r.role]}15`, color: ROLE_COLORS[r.role] }}>{r.role}</span>
                <span style={{ color: 'var(--muted)' }}>{r.desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Error Codes */}
      <div className="card mb-4 animate-fade-in stagger-4">
        <div className="text-[10px] font-mono uppercase tracking-wider mb-3" style={{ color: 'var(--danger)' }}>Error Responses</div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
          {[
            { code: 400, label: 'Bad Request', desc: 'Missing or invalid parameters' },
            { code: 401, label: 'Unauthorized', desc: 'Invalid or expired token/key' },
            { code: 403, label: 'Forbidden', desc: 'Insufficient role permissions' },
            { code: 404, label: 'Not Found', desc: 'Resource does not exist' },
            { code: 429, label: 'Rate Limited', desc: 'Too many requests' },
            { code: 500, label: 'Server Error', desc: 'Internal failure' },
          ].map(e => (
            <div key={e.code} className="rounded-lg p-2" style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}>
              <span className="font-mono font-medium" style={{ color: e.code >= 500 ? 'var(--danger)' : e.code >= 400 ? 'var(--warn)' : 'var(--muted)' }}>{e.code}</span>
              <span className="ml-1" style={{ color: 'var(--text)' }}>{e.label}</span>
              <div className="text-[10px] mt-0.5" style={{ color: 'var(--muted)' }}>{e.desc}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-lg p-2" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <code className="text-[11px] font-mono" style={{ color: 'var(--muted)' }}>
            {'{ "error": "Error message describing what went wrong" }'}
          </code>
        </div>
      </div>

      {/* Search */}
      <div className="mb-4">
        <input
          type="text"
          placeholder="Search endpoints..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg px-3 py-2.5 text-sm outline-none"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }}
        />
      </div>

      {/* Endpoint Groups */}
      {filteredGroups.map((group, gi) => (
        <div key={group.group} className={`card mb-4 animate-fade-in stagger-${Math.min(gi + 5, 6)}`}>
          <div className="flex items-center justify-between mb-1">
            <div className="text-sm font-medium" style={{ color: 'var(--text)' }}>{group.group}</div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}>
              {group.items.length} endpoint{group.items.length !== 1 ? 's' : ''}
            </span>
          </div>
          <p className="text-xs mb-3" style={{ color: 'var(--muted)' }}>{group.description}</p>

          <div className="space-y-1.5">
            {group.items.map((item, ii) => {
              const key = `${gi}-${ii}`;
              const isOpen = expandedItems[key];
              const ms = METHOD_STYLES[item.method] || METHOD_STYLES.GET;

              return (
                <div key={key}>
                  <button
                    onClick={() => toggle(key)}
                    className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left transition-all hover:opacity-90"
                    style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}
                  >
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded shrink-0" style={{ background: ms.bg, color: ms.color }}>
                      {item.method}
                    </span>
                    <span className="font-mono text-xs flex-1 truncate" style={{ color: 'var(--text)' }}>
                      {API_BASE}{item.path}
                    </span>
                    <span className="text-[10px] hidden md:inline shrink-0" style={{ color: 'var(--muted)' }}>{item.summary}</span>
                    <span className="font-mono text-[9px] px-1.5 py-0.5 rounded shrink-0" style={{ background: `${ROLE_COLORS[item.role] || 'var(--muted)'}15`, color: ROLE_COLORS[item.role] || 'var(--muted)' }}>
                      {item.role}
                    </span>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2" className={`transition-transform ${isOpen ? 'rotate-180' : ''}`}>
                      <polyline points="6 9 12 15 18 9"/>
                    </svg>
                  </button>

                  {isOpen && (
                    <div className="mt-1 rounded-lg p-3 animate-fade-in" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                      <p className="text-xs mb-3" style={{ color: 'var(--text)' }}>{item.summary}</p>

                      {item.params && (
                        <div className="mb-3">
                          <div className="text-[10px] font-mono uppercase mb-1" style={{ color: 'var(--muted)' }}>Query Parameters</div>
                          <code className="text-[11px] font-mono" style={{ color: 'var(--accent2)' }}>{item.params}</code>
                        </div>
                      )}

                      {item.body && (
                        <div className="mb-3">
                          <div className="text-[10px] font-mono uppercase mb-1" style={{ color: 'var(--muted)' }}>Request Body</div>
                          <pre className="text-[11px] font-mono rounded p-2 overflow-x-auto" style={{ background: 'var(--surface2)', color: 'var(--accent)', border: '1px solid var(--border)' }}>
                            {item.body}
                          </pre>
                        </div>
                      )}

                      {item.response && (
                        <div className="mb-3">
                          <div className="text-[10px] font-mono uppercase mb-1" style={{ color: 'var(--muted)' }}>Response</div>
                          <pre className="text-[11px] font-mono rounded p-2 overflow-x-auto" style={{ background: 'var(--surface2)', color: 'var(--accent2)', border: '1px solid var(--border)' }}>
                            {item.response}
                          </pre>
                        </div>
                      )}

                      <button
                        onClick={() => copyCurl(item)}
                        className="text-[10px] font-mono px-2.5 py-1 rounded transition-all hover:scale-105"
                        style={{ background: copiedPath === item.path ? 'rgba(74,240,160,0.15)' : 'var(--surface2)', color: copiedPath === item.path ? 'var(--accent)' : 'var(--muted)', border: '1px solid var(--border)' }}
                      >
                        {copiedPath === item.path ? '✓ Copied!' : '📋 Copy as cURL'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}


    </div>
  );
}
