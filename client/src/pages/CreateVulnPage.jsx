import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../lib/api';

const CWE_LIST = [
  { id: 'CWE-79', name: 'Cross-site Scripting (XSS)' },
  { id: 'CWE-89', name: 'SQL Injection' },
  { id: 'CWE-94', name: 'Code Injection' },
  { id: 'CWE-78', name: 'OS Command Injection' },
  { id: 'CWE-22', name: 'Path Traversal' },
  { id: 'CWE-352', name: 'Cross-Site Request Forgery (CSRF)' },
  { id: 'CWE-287', name: 'Improper Authentication' },
  { id: 'CWE-862', name: 'Missing Authorization' },
  { id: 'CWE-863', name: 'Incorrect Authorization' },
  { id: 'CWE-639', name: 'Insecure Direct Object Reference (IDOR)' },
  { id: 'CWE-200', name: 'Exposure of Sensitive Information' },
  { id: 'CWE-209', name: 'Error Message Information Leak' },
  { id: 'CWE-532', name: 'Information Exposure Through Log Files' },
  { id: 'CWE-311', name: 'Missing Encryption of Sensitive Data' },
  { id: 'CWE-319', name: 'Cleartext Transmission of Sensitive Info' },
  { id: 'CWE-326', name: 'Inadequate Encryption Strength' },
  { id: 'CWE-327', name: 'Use of Broken Crypto Algorithm' },
  { id: 'CWE-798', name: 'Use of Hard-coded Credentials' },
  { id: 'CWE-256', name: 'Plaintext Storage of Password' },
  { id: 'CWE-307', name: 'Improper Restriction of Auth Attempts (Brute Force)' },
  { id: 'CWE-384', name: 'Session Fixation' },
  { id: 'CWE-613', name: 'Insufficient Session Expiration' },
  { id: 'CWE-614', name: 'Sensitive Cookie Without Secure Flag' },
  { id: 'CWE-918', name: 'Server-Side Request Forgery (SSRF)' },
  { id: 'CWE-611', name: 'XML External Entity (XXE)' },
  { id: 'CWE-502', name: 'Deserialization of Untrusted Data' },
  { id: 'CWE-434', name: 'Unrestricted File Upload' },
  { id: 'CWE-601', name: 'Open Redirect' },
  { id: 'CWE-942', name: 'Overly Permissive CORS Policy' },
  { id: 'CWE-1021', name: 'Clickjacking (Improper Restriction of Rendered UI)' },
  { id: 'CWE-16', name: 'Security Misconfiguration' },
  { id: 'CWE-1104', name: 'Use of Unmaintained Third-Party Components' },
  { id: 'CWE-770', name: 'Allocation of Resources Without Limits (DoS)' },
  { id: 'CWE-400', name: 'Uncontrolled Resource Consumption' },
  { id: 'CWE-120', name: 'Buffer Overflow' },
  { id: 'CWE-269', name: 'Improper Privilege Management' },
  { id: 'CWE-732', name: 'Incorrect Permission Assignment' },
  { id: 'CWE-522', name: 'Insufficiently Protected Credentials' },
  { id: 'CWE-346', name: 'Origin Validation Error' },
  { id: 'CWE-1275', name: 'Sensitive Cookie with Improper SameSite' },
];

const OWASP_LIST = [
  { id: 'A01:2021', name: 'Broken Access Control' },
  { id: 'A02:2021', name: 'Cryptographic Failures' },
  { id: 'A03:2021', name: 'Injection' },
  { id: 'A04:2021', name: 'Insecure Design' },
  { id: 'A05:2021', name: 'Security Misconfiguration' },
  { id: 'A06:2021', name: 'Vulnerable and Outdated Components' },
  { id: 'A07:2021', name: 'Identification and Authentication Failures' },
  { id: 'A08:2021', name: 'Software and Data Integrity Failures' },
  { id: 'A09:2021', name: 'Security Logging and Monitoring Failures' },
  { id: 'A10:2021', name: 'Server-Side Request Forgery (SSRF)' },
];

export default function CreateVulnPage() {
  const navigate = useNavigate();
  const [assets, setAssets] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [cweSearch, setCweSearch] = useState('');
  const [showCweDropdown, setShowCweDropdown] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    assetId: '',
    severity: 'medium',
    stepsToReproduce: '',
    impact: '',
    cvssScore: '',
    cweId: '',
    owaspCategory: '',
    remediation: '',
    assignedTeam: '',
  });

  useEffect(() => {
    api.getAssets().then((data) => setAssets(data.assets || [])).catch(console.error);
  }, []);

  const filteredCwe = CWE_LIST.filter(c =>
    c.id.toLowerCase().includes(cweSearch.toLowerCase()) ||
    c.name.toLowerCase().includes(cweSearch.toLowerCase())
  );

  const handleCweSelect = (cwe) => {
    setForm({ ...form, cweId: cwe.id });
    setCweSearch('');
    setShowCweDropdown(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        cvssScore: form.cvssScore ? parseFloat(form.cvssScore) : null,
      };
      const data = await api.createVuln(payload);
      navigate(`/vulnerabilities/${data.vulnerability.id}`);
    } catch (err) {
      setError(err.message);
      window.scrollTo(0, 0);
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = { background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' };
  const labelStyle = { color: 'var(--muted)' };

  return (
    <div className="max-w-3xl">
      <Link to="/vulnerabilities" className="text-xs hover:underline inline-block mb-4" style={{ color: 'var(--muted)' }}>← Back to Vulnerabilities</Link>

      <h1 className="text-xl font-semibold mb-1" style={{ color: 'var(--text)' }}>Report Vulnerability</h1>
      <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>
        Submit a new security vulnerability. It will be assigned a unique ID and SLA deadline automatically.
        Vuln ID will be auto-generated.
      </p>

      {error && (
        <div className="rounded-lg p-3 text-sm mb-6" style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', color: 'var(--danger)' }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {/* Section: Basic Info */}
        <div className="rounded-xl p-5 mb-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div className="text-[10px] font-mono uppercase tracking-wider mb-4" style={{ color: 'var(--accent)' }}>Basic Information</div>

          <div className="mb-4">
            <label className="block text-xs font-medium mb-1.5" style={labelStyle}>Vulnerability Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. SQL Injection in Payment Gateway login form" className="w-full rounded-lg px-3 py-2.5 text-sm" style={inputStyle} />
          </div>

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={labelStyle}>Affected Asset *</label>
              <select required value={form.assetId} onChange={(e) => setForm({ ...form, assetId: e.target.value })} className="w-full rounded-lg px-3 py-2.5 text-sm" style={inputStyle}>
                <option value="">Select asset...</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.assetId})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5" style={labelStyle}>Severity *</label>
              <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} className="w-full rounded-lg px-3 py-2.5 text-sm" style={inputStyle}>
                <option value="critical">🔴 Critical — Fix within 24 hours</option>
                <option value="high">🟠 High — Fix within 3 days</option>
                <option value="medium">🔵 Medium — Fix within 2 weeks</option>
                <option value="low">⚪ Low — Next sprint</option>
              </select>
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-xs font-medium mb-1.5" style={labelStyle}>Description *</label>
            <textarea required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Detailed description of the vulnerability, what it is, where it exists, and why it's a risk..." className="w-full rounded-lg px-3 py-2.5 text-sm h-28 resize-none" style={inputStyle} />
          </div>

          <div className="mb-4">
            <label className="block text-xs font-medium mb-1.5" style={labelStyle}>Assigned Developer Team</label>
            <input value={form.assignedTeam} onChange={(e) => setForm({ ...form, assignedTeam: e.target.value })} placeholder="e.g. Payments, Frontend, Platform, Mobile" className="w-full rounded-lg px-3 py-2.5 text-sm" style={inputStyle} />
          </div>
        </div>

        {/* Section: Reproduction & Impact */}
        <div className="rounded-xl p-5 mb-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div className="text-[10px] font-mono uppercase tracking-wider mb-4" style={{ color: 'var(--accent)' }}>Reproduction & Impact</div>

          <div className="mb-4">
            <label className="block text-xs font-medium mb-1.5" style={labelStyle}>Steps to Reproduce *</label>
            <textarea required value={form.stepsToReproduce} onChange={(e) => setForm({ ...form, stepsToReproduce: e.target.value })} placeholder={"1. Navigate to https://pay.company.com/login\n2. Enter ' OR 1=1-- in the username field\n3. Click Login\n4. Observe that authentication is bypassed"} className="w-full rounded-lg px-3 py-2.5 text-sm h-32 resize-none font-mono text-xs leading-relaxed" style={inputStyle} />
          </div>

          <div className="mb-4">
            <label className="block text-xs font-medium mb-1.5" style={labelStyle}>Impact *</label>
            <textarea required value={form.impact} onChange={(e) => setForm({ ...form, impact: e.target.value })} placeholder="What can an attacker achieve? e.g. Full database access, credential theft, unauthorized data modification..." className="w-full rounded-lg px-3 py-2.5 text-sm h-20 resize-none" style={inputStyle} />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5" style={labelStyle}>Remediation Recommendation</label>
            <textarea value={form.remediation} onChange={(e) => setForm({ ...form, remediation: e.target.value })} placeholder="How should the development team fix this? e.g. Use parameterized queries, implement input validation..." className="w-full rounded-lg px-3 py-2.5 text-sm h-20 resize-none" style={inputStyle} />
          </div>
        </div>

        {/* Section: Classification */}
        <div className="rounded-xl p-5 mb-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div className="text-[10px] font-mono uppercase tracking-wider mb-4" style={{ color: 'var(--accent)' }}>Classification</div>

          <div className="grid grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={labelStyle}>CVSS Score</label>
              <input type="number" step="0.1" min="0" max="10" value={form.cvssScore} onChange={(e) => setForm({ ...form, cvssScore: e.target.value })} placeholder="0.0 – 10.0" className="w-full rounded-lg px-3 py-2.5 text-sm" style={inputStyle} />
            </div>

            {/* CWE Searchable Dropdown */}
            <div className="relative">
              <label className="block text-xs font-medium mb-1.5" style={labelStyle}>CWE ID</label>
              <input
                value={form.cweId || cweSearch}
                onChange={(e) => {
                  setCweSearch(e.target.value);
                  setForm({ ...form, cweId: '' });
                  setShowCweDropdown(true);
                }}
                onFocus={() => setShowCweDropdown(true)}
                placeholder="Search CWE..."
                className="w-full rounded-lg px-3 py-2.5 text-sm"
                style={inputStyle}
              />
              {form.cweId && (
                <button type="button" onClick={() => { setForm({ ...form, cweId: '' }); setCweSearch(''); }} className="absolute right-2 top-8 text-xs" style={{ color: 'var(--muted)' }}>✕</button>
              )}
              {showCweDropdown && !form.cweId && (
                <div className="absolute z-50 w-full mt-1 rounded-lg max-h-48 overflow-y-auto shadow-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  {filteredCwe.slice(0, 15).map((cwe) => (
                    <button
                      key={cwe.id}
                      type="button"
                      onClick={() => handleCweSelect(cwe)}
                      className="w-full text-left px-3 py-2 text-xs hover:opacity-80 transition"
                      style={{ borderBottom: '1px solid var(--border)', color: 'var(--text)' }}
                    >
                      <span className="font-mono font-medium" style={{ color: 'var(--accent2)' }}>{cwe.id}</span>
                      <span className="ml-2" style={{ color: 'var(--muted)' }}>{cwe.name}</span>
                    </button>
                  ))}
                  {filteredCwe.length === 0 && (
                    <div className="px-3 py-2 text-xs" style={{ color: 'var(--muted)' }}>No matching CWE found</div>
                  )}
                </div>
              )}
            </div>

            {/* OWASP Dropdown */}
            <div>
              <label className="block text-xs font-medium mb-1.5" style={labelStyle}>OWASP Top 10</label>
              <select value={form.owaspCategory} onChange={(e) => setForm({ ...form, owaspCategory: e.target.value })} className="w-full rounded-lg px-3 py-2.5 text-sm" style={inputStyle}>
                <option value="">Select...</option>
                {OWASP_LIST.map((o) => (
                  <option key={o.id} value={o.id}>{o.id} — {o.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Selected CWE info */}
          {form.cweId && (
            <div className="rounded-lg p-3 text-xs" style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}>
              <span className="font-mono font-medium" style={{ color: 'var(--accent2)' }}>{form.cweId}</span>
              <span className="ml-2" style={{ color: 'var(--muted)' }}>{CWE_LIST.find(c => c.id === form.cweId)?.name}</span>
            </div>
          )}
        </div>



        {/* Submit */}
        <div className="flex items-center gap-4">
          <button type="submit" disabled={saving} className="text-sm font-medium px-6 py-2.5 rounded-lg disabled:opacity-50 transition" style={{ background: 'var(--accent)', color: '#000' }}>
            {saving ? 'Submitting...' : 'Submit Vulnerability'}
          </button>
          <Link to="/vulnerabilities" className="text-sm px-4 py-2.5 rounded-lg" style={{ color: 'var(--muted)', border: '1px solid var(--border)' }}>
            Cancel
          </Link>
          <span className="text-[11px]" style={{ color: 'var(--muted)' }}>
            A unique ID (VULN-XXXX-XXXX) and SLA deadline will be assigned automatically.
          </span>
        </div>
      </form>
    </div>
  );
}
