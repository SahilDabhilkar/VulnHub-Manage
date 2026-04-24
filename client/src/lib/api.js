const API_BASE = '/api/v1';
const TIMEOUT_MS = 30000;
const MAX_RETRIES = 2;

function getToken() {
  return localStorage.getItem('vulnhub_token');
}

async function apiFetch(endpoint, options = {}, retries = 0) {
  const token = getToken();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });

    clearTimeout(timeoutId);

    if (res.status === 401) {
      localStorage.removeItem('vulnhub_token');
      window.location.href = '/login';
      return null;
    }

    const data = await res.json();
    if (!res.ok) {
      const errMsg = data.error || data.message || `Request failed (${res.status})`;
      throw new Error(errMsg);
    }
    return data;
  } catch (err) {
    clearTimeout(timeoutId);

    // Retry on network errors (not on 4xx/5xx)
    if (err.name === 'AbortError') {
      throw new Error('Request timed out. Please try again.');
    }

    if (err.name === 'TypeError' && retries < MAX_RETRIES) {
      // Network error — retry
      await new Promise(r => setTimeout(r, 500 * (retries + 1)));
      return apiFetch(endpoint, options, retries + 1);
    }

    throw err;
  }
}

export const api = {
  // Auth
  getConfig: () => apiFetch('/auth/config'),
  googleLogin: (credential) => apiFetch('/auth/google', { method: 'POST', body: JSON.stringify({ credential }) }),
  getMe: () => apiFetch('/auth/me'),

  // Dashboard
  getMetrics: () => apiFetch('/dashboard/metrics'),

  // Assets
  getAssets: (params = '') => apiFetch(`/assets?${params}`),
  getAsset: (id) => apiFetch(`/assets/${id}`),
  createAsset: (data) => apiFetch('/assets', { method: 'POST', body: JSON.stringify(data) }),
  updateAsset: (id, data) => apiFetch(`/assets/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteAsset: (id) => apiFetch(`/assets/${id}`, { method: 'DELETE' }),

  // Vulnerabilities
  getVulns: (params = '') => apiFetch(`/vulnerabilities?${params}`),
  getVuln: (id) => apiFetch(`/vulnerabilities/${id}`),
  createVuln: (data) => apiFetch('/vulnerabilities', { method: 'POST', body: JSON.stringify(data) }),
  updateVuln: (id, data) => apiFetch(`/vulnerabilities/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  updateVulnStatus: (id, formData) => {
    const token = localStorage.getItem('vulnhub_token');
    return fetch(`${API_BASE}/vulnerabilities/${id}/status`, {
      method: 'PATCH', headers: { Authorization: `Bearer ${token}` }, body: formData,
    }).then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(new Error(d.error || d.detail))));
  },
  aiAnalyzeVuln: (id) => apiFetch(`/vulnerabilities/${id}/ai-analyze`, { method: 'POST' }),
  addComment: (id, comment) => apiFetch(`/vulnerabilities/${id}/comments`, { method: 'POST', body: JSON.stringify({ comment }) }),

  // Evidence
  addEvidence: (vulnId, data) => apiFetch(`/vulnerabilities/${vulnId}/evidence`, { method: 'POST', body: JSON.stringify(data) }),
  updateEvidence: (vulnId, evId, data) => apiFetch(`/vulnerabilities/${vulnId}/evidence/${evId}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteEvidence: (vulnId, evId) => apiFetch(`/vulnerabilities/${vulnId}/evidence/${evId}`, { method: 'DELETE' }),
  uploadEvidenceImage: (vulnId, evId, file) => {
    const formData = new FormData();
    formData.append('image', file);
    const token = localStorage.getItem('vulnhub_token');
    return fetch(`${API_BASE}/vulnerabilities/${vulnId}/evidence/${evId}/upload-image`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formData,
    }).then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(new Error(d.error))));
  },
  addEvidenceWithImage: (vulnId, formData) => {
    const token = localStorage.getItem('vulnhub_token');
    return fetch(`${API_BASE}/vulnerabilities/${vulnId}/evidence/add-with-image`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formData,
    }).then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(new Error(d.error))));
  },

  // VAPT
  getVaptSchedule: (params = '') => apiFetch(`/vapt/schedule?${params}`),
  createVaptSchedule: (data) => apiFetch('/vapt/schedule', { method: 'POST', body: JSON.stringify(data) }),
  completeVapt: (id) => apiFetch(`/vapt/${id}/complete`, { method: 'PATCH' }),
  updateVaptStatus: (id, status) => apiFetch(`/vapt/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  // Users
  searchUsers: (q = '') => apiFetch(`/users/search?q=${encodeURIComponent(q)}`),
  getUsers: (params = '') => apiFetch(`/users?${params}`),
  updateUserRole: (id, role) => apiFetch(`/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }),
  updateUserTeam: (id, team) => apiFetch(`/users/${id}/team`, { method: 'PATCH', body: JSON.stringify({ team }) }),
  deactivateUser: (id) => apiFetch(`/users/${id}/deactivate`, { method: 'PATCH' }),
  activateUser: (id) => apiFetch(`/users/${id}/activate`, { method: 'PATCH' }),
  deleteUser: (id) => apiFetch(`/users/${id}`, { method: 'DELETE' }),

  // Reports
  getReports: (params = '') => apiFetch(`/reports?${params}`),
  generateReport: (data) => apiFetch('/reports/generate', { method: 'POST', body: JSON.stringify(data) }),
  generateDocument: (data) => {
    const token = localStorage.getItem('vulnhub_token');
    return fetch(`${API_BASE}/reports/generate-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(data)
    }).then(r => r.ok ? r : r.json().then(d => Promise.reject(new Error(d.error || d.detail))));
  },

  // Audit Logs
  getAuditLogs: (params = '') => apiFetch(`/audit-logs?${params}`),

  // Risk Scores
  getRiskScores: () => apiFetch('/dashboard/risk-scores'),

  // Settings
  getBrandingSettings: () => apiFetch('/settings/branding'),
  updateBrandingSettings: (data) => apiFetch('/settings/branding', { method: 'PATCH', body: JSON.stringify(data) }),
  uploadBrandingLogo: (file) => {
    const formData = new FormData();
    formData.append('logo', file);
    const token = localStorage.getItem('vulnhub_token');
    return fetch(`${API_BASE}/settings/branding/logo`, {
      method: 'PATCH', headers: { Authorization: `Bearer ${token}` }, body: formData,
    }).then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(new Error(d.error))));
  },

  // DevRev
  getDevrevStatus: () => apiFetch('/devrev/status'),

  // Import
  importFindings: (payload) => apiFetch('/vulnerabilities/import', { method: 'POST', body: JSON.stringify(payload) }),
  importAnalyze: (payload) => apiFetch('/vulnerabilities/import-analyze', { method: 'POST', body: JSON.stringify(payload) }),
  matchAsset: (domain) => apiFetch(`/vulnerabilities/match-asset?domain=${encodeURIComponent(domain)}`),
  exportForReportGenerator: (assetId, vaptScheduleId) => apiFetch(`/vulnerabilities/export?assetId=${assetId}${vaptScheduleId ? `&vaptScheduleId=${vaptScheduleId}` : ''}&format=report-generator`),

  // VAPT enhancements
  suggestVaptDate: (assetId) => apiFetch(`/vapt/suggest-date?assetId=${assetId}`),
  getEngineerWorkload: () => apiFetch('/vapt/engineer-workload'),

  // Evidence
  getVulnEvidence: (vulnId) => apiFetch(`/vulnerabilities/${vulnId}/evidence`),

  // API Keys
  getApiKeys: () => apiFetch('/api-keys'),
  createApiKey: (data) => apiFetch('/api-keys', { method: 'POST', body: JSON.stringify(data) }),
  deactivateApiKey: (id) => apiFetch(`/api-keys/${id}/deactivate`, { method: 'PATCH' }),
  deleteApiKey: (id) => apiFetch(`/api-keys/${id}`, { method: 'DELETE' }),
  rotateApiKey: (id) => apiFetch(`/api-keys/${id}/rotate`, { method: 'PATCH' }),
};
