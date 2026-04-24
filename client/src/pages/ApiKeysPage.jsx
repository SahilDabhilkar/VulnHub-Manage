import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Badge from '../components/Badge';

export default function ApiKeysPage() {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [newKey, setNewKey] = useState(null);
  const [copied, setCopied] = useState(false);
  const { user } = useAuth();

  const loadKeys = () => {
    setLoading(true);
    api.getApiKeys().then(d => setKeys(d.apiKeys || [])).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => { loadKeys(); }, []);

  const handleDeactivate = async (id) => {
    if (!confirm('Deactivate this API key? It will stop working immediately.')) return;
    try {
      await api.deactivateApiKey(id);
      loadKeys();
    } catch (err) { alert(err.message); }
  };

  const handleDelete = async (id) => {
    if (!confirm('Permanently delete this API key? This cannot be undone.')) return;
    try {
      await api.deleteApiKey(id);
      loadKeys();
    } catch (err) { alert(err.message); }
  };

  const handleRotate = async (id) => {
    if (!confirm('Rotate this key? The old key will stop working immediately and a new one will be generated.')) return;
    try {
      const data = await api.rotateApiKey(id);
      setNewKey(data.apiKey.key);
      loadKeys();
    } catch (err) { alert(err.message); }
  };

  const copyKey = () => {
    navigator.clipboard.writeText(newKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold mb-1" style={{ color: 'var(--text)' }}>API Keys</h1>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>Create API keys to access VulnHub Manage via REST API, scripts, or CI/CD pipelines</p>
        </div>
        <button onClick={() => { setShowForm(true); setNewKey(null); }} className="text-xs font-medium px-4 py-2 rounded-lg" style={{ background: 'var(--accent)', color: '#000' }}>
          + Create API Key
        </button>
      </div>

      {/* How to use */}
      <div className="rounded-xl p-4 mb-6" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <div className="text-[10px] font-mono uppercase tracking-wider mb-3" style={{ color: 'var(--accent)' }}>How to use</div>
        <div className="font-mono text-xs p-3 rounded-lg" style={{ background: 'var(--bg)', color: 'var(--muted)' }}>
          curl -H "X-API-Key: vhm_your_key_here" https://your-domain.com/api/v1/vulnerabilities
        </div>
        <p className="text-[11px] mt-2" style={{ color: 'var(--muted)' }}>
          API keys inherit your role's permissions. A security engineer's key can create vulnerabilities. A developer's key can only update status on their team's vulns.
        </p>
      </div>

      {/* New key display */}
      {newKey && (
        <div className="rounded-xl p-4 mb-6" style={{ background: 'rgba(74,240,160,0.06)', border: '1px solid rgba(74,240,160,0.2)' }}>
          <div className="text-xs font-medium mb-2" style={{ color: 'var(--accent)' }}>⚠️ Copy your API key now — it won't be shown again!</div>
          <div className="flex items-center gap-2">
            <code className="flex-1 font-mono text-xs p-3 rounded-lg break-all" style={{ background: 'var(--bg)', color: 'var(--text)' }}>{newKey}</code>
            <button onClick={copyKey} className="text-xs px-3 py-2 rounded-lg shrink-0" style={{ background: 'var(--accent)', color: '#000' }}>
              {copied ? '✓ Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}

      {/* Keys table */}
      {loading ? (
        <div style={{ color: 'var(--muted)' }}>Loading...</div>
      ) : keys.length === 0 ? (
        <div className="text-center py-12" style={{ color: 'var(--muted)' }}>
          <div className="text-4xl mb-3">🔑</div>
          <p>No API keys yet. Create one to get started.</p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: 'var(--surface2)' }}>
                {['Name', 'Key Prefix', 'Scope', 'Role', 'Last Used', 'Uses', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {keys.map(k => (
                <tr key={k.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="px-4 py-3 text-xs font-medium" style={{ color: 'var(--text)' }}>{k.name}</td>
                  <td className="px-4 py-3 font-mono text-[11px]" style={{ color: 'var(--muted)' }}>{k.keyPrefix}••••••</td>
                  <td className="px-4 py-3"><Badge variant={k.scope === 'read' ? 'blue' : 'green'}>{k.scope}</Badge></td>
                  <td className="px-4 py-3 text-xs" style={{ color: 'var(--muted)' }}>{k.roleScope?.replace(/_/g, ' ') || 'inherited'}</td>
                  <td className="px-4 py-3 text-[11px]" style={{ color: 'var(--muted)' }}>{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleDateString() : 'Never'}</td>
                  <td className="px-4 py-3 text-xs" style={{ color: 'var(--muted)' }}>{k.usageCount}</td>
                  <td className="px-4 py-3">
                    <Badge variant={k.active ? 'green' : 'gray'}>{k.active ? 'Active' : 'Inactive'}</Badge>
                    {k.expiresAt && new Date(k.expiresAt) < new Date() && <Badge variant="red" className="ml-1">Expired</Badge>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      {k.active && (
                        <>
                          <button onClick={() => handleRotate(k.id)} className="text-[10px] rounded px-2 py-0.5" style={{ color: 'var(--accent2)', border: '1px solid var(--accent2)', opacity: 0.7 }}>Rotate</button>
                          <button onClick={() => handleDeactivate(k.id)} className="text-[10px] rounded px-2 py-0.5" style={{ color: 'var(--warn)', border: '1px solid var(--warn)', opacity: 0.7 }}>Deactivate</button>
                        </>
                      )}
                      <button onClick={() => handleDelete(k.id)} className="text-[10px] rounded px-2 py-0.5" style={{ color: 'var(--danger)', border: '1px solid var(--danger)', opacity: 0.7 }}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && <CreateKeyForm onClose={() => setShowForm(false)} onCreated={(key) => { setNewKey(key); loadKeys(); setShowForm(false); }} userRole={user?.role} />}
    </div>
  );
}

function CreateKeyForm({ onClose, onCreated, userRole }) {
  const [form, setForm] = useState({ name: '', scope: 'read_write', roleScope: '', ipWhitelist: '', expiresAt: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const ROLE_LEVELS = { admin: 5, security_manager: 4, security_engineer: 3, developer: 2, readonly: 1 };
  const availableRoles = Object.keys(ROLE_LEVELS).filter(r => ROLE_LEVELS[r] <= ROLE_LEVELS[userRole]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name,
        scope: form.scope,
        roleScope: form.roleScope || undefined,
        ipWhitelist: form.ipWhitelist ? form.ipWhitelist.split(',').map(s => s.trim()).filter(Boolean) : undefined,
        expiresAt: form.expiresAt || undefined,
      };
      const data = await api.createApiKey(payload);
      onCreated(data.apiKey.key);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = { background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="rounded-xl p-6 w-full max-w-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <h2 className="text-lg font-semibold mb-1" style={{ color: 'var(--text)' }}>Create API Key</h2>
        <p className="text-xs mb-4" style={{ color: 'var(--muted)' }}>The key will only be shown once after creation. Store it securely.</p>

        {error && <div className="rounded p-2 text-xs mb-4" style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', color: 'var(--danger)' }}>{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Key Name *</label>
            <input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Burp Scanner, CI/CD Pipeline, My Script" className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Scope</label>
              <select value={form.scope} onChange={e => setForm({ ...form, scope: e.target.value })} className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle}>
                <option value="read_write">Read + Write</option>
                <option value="read">Read Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Role Override</label>
              <select value={form.roleScope} onChange={e => setForm({ ...form, roleScope: e.target.value })} className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle}>
                <option value="">Same as my role ({userRole?.replace(/_/g, ' ')})</option>
                {availableRoles.map(r => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>IP Whitelist (optional)</label>
            <input value={form.ipWhitelist} onChange={e => setForm({ ...form, ipWhitelist: e.target.value })} placeholder="e.g. 10.0.1.50, 192.168.1.0/24" className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle} />
            <p className="text-[10px] mt-1" style={{ color: 'var(--muted)' }}>Comma-separated IPs or CIDRs. Leave empty to allow from any IP.</p>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Expiry Date (optional)</label>
            <input type="date" value={form.expiresAt} onChange={e => setForm({ ...form, expiresAt: e.target.value })} className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle} />
          </div>

          <div className="flex gap-3 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
            <button type="submit" disabled={saving} className="text-xs font-medium px-4 py-2 rounded-lg disabled:opacity-50" style={{ background: 'var(--accent)', color: '#000' }}>
              {saving ? 'Creating...' : 'Create Key'}
            </button>
            <button type="button" onClick={onClose} className="text-xs px-4 py-2 rounded-lg" style={{ color: 'var(--muted)', border: '1px solid var(--border)' }}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}
