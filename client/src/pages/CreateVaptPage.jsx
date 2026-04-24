import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../lib/api';

export default function CreateVaptPage() {
  const navigate = useNavigate();
  const [assets, setAssets] = useState([]);
  const [engineers, setEngineers] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [suggestedDate, setSuggestedDate] = useState(null);
  const [lastVaptDate, setLastVaptDate] = useState(null);
  const [form, setForm] = useState({
    assetId: '',
    assignedToId: '',
    vaptType: 'full',
    nextDueDate: '',
    scopeNotes: '',
  });

  useEffect(() => {
    api.getAssets().then(d => setAssets(d.assets || [])).catch(console.error);
    // Fetch engineer workload
    api.getEngineerWorkload().then(d => setEngineers(d.engineers || [])).catch(() => {
      // Fallback to regular users list if workload endpoint not available
      api.getUsers().then(d => {
        const eligible = (d.users || []).filter(u => ['security_engineer', 'security_manager', 'admin'].includes(u.role));
        setEngineers(eligible.map(u => ({ ...u, activeVapts: 0 })));
      }).catch(() => {});
    });
  }, []);

  // Auto-suggest date when asset changes
  useEffect(() => {
    if (!form.assetId) {
      setSuggestedDate(null);
      setLastVaptDate(null);
      return;
    }
    api.suggestVaptDate(form.assetId).then(d => {
      if (d.suggestedDate) {
        const dateStr = d.suggestedDate.split('T')[0];
        setSuggestedDate(dateStr);
        if (!form.nextDueDate) {
          setForm(prev => ({ ...prev, nextDueDate: dateStr }));
        }
      }
      if (d.lastVaptDate) {
        setLastVaptDate(d.lastVaptDate);
      } else {
        setLastVaptDate(null);
      }
    }).catch(() => {
      setSuggestedDate(null);
      setLastVaptDate(null);
    });
  }, [form.assetId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.createVaptSchedule(form);
      navigate('/vapt');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAssetChange = (assetId) => {
    setForm(prev => ({ ...prev, assetId, nextDueDate: '' }));
  };

  const inputStyle = { background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' };

  return (
    <div className="max-w-2xl">
      <Link to="/vapt" className="text-xs hover:underline inline-block mb-4" style={{ color: 'var(--muted)' }}>← Back to VAPT Calendar</Link>

      <h1 className="text-xl font-semibold mb-1" style={{ color: 'var(--text)' }}>Schedule VAPT</h1>
      <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>
        Schedule a new Vulnerability Assessment & Penetration Test for an asset.
      </p>

      {error && (
        <div className="rounded-lg p-3 text-sm mb-6" style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', color: 'var(--danger)' }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="rounded-xl p-5 mb-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div className="text-[10px] font-mono uppercase tracking-wider mb-4" style={{ color: 'var(--accent)' }}>Schedule Details</div>

          <div className="mb-4">
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>Asset *</label>
            <select required value={form.assetId} onChange={(e) => handleAssetChange(e.target.value)} className="w-full rounded-lg px-3 py-2.5 text-sm" style={inputStyle}>
              <option value="">Select asset...</option>
              {assets.map(a => (
                <option key={a.id} value={a.id}>{a.name} ({a.assetId}) — {a.criticality === 'critical' ? '🔴 Critical (Quarterly)' : '⚪ Non-Critical (Half-yearly)'}</option>
              ))}
            </select>
            {lastVaptDate && (
              <div className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
                Last VAPT completed: <span style={{ color: 'var(--accent2)' }}>{new Date(lastVaptDate).toLocaleDateString()}</span>
              </div>
            )}
            {form.assetId && !lastVaptDate && (
              <div className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
                No previous VAPT on record for this asset.
              </div>
            )}
          </div>

          <div className="mb-4">
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>Assigned Security Engineer *</label>
            <select required value={form.assignedToId} onChange={(e) => setForm({ ...form, assignedToId: e.target.value })} className="w-full rounded-lg px-3 py-2.5 text-sm" style={inputStyle}>
              <option value="">Select engineer...</option>
              {engineers.map(u => (
                <option key={u.id} value={u.id}>
                  {u.name} ({(u.role || '').replace(/_/g, ' ')}) — {u.activeVapts || 0} active VAPT{(u.activeVapts || 0) !== 1 ? 's' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>VAPT Type</label>
              <select value={form.vaptType} onChange={(e) => setForm({ ...form, vaptType: e.target.value })} className="w-full rounded-lg px-3 py-2.5 text-sm" style={inputStyle}>
                <option value="full">Full Assessment</option>
                <option value="partial">Partial / Focused</option>
                <option value="retest">Re-test Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>Next Due Date *</label>
              <input type="date" required value={form.nextDueDate} onChange={(e) => setForm({ ...form, nextDueDate: e.target.value })} className="w-full rounded-lg px-3 py-2.5 text-sm" style={inputStyle} />
              {suggestedDate && form.nextDueDate !== suggestedDate && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, nextDueDate: suggestedDate })}
                  className="mt-1.5 text-xs hover:underline"
                  style={{ color: 'var(--accent2)' }}
                >
                  Use suggested: {new Date(suggestedDate + 'T00:00:00').toLocaleDateString()}
                </button>
              )}
              {suggestedDate && form.nextDueDate === suggestedDate && (
                <div className="mt-1.5 text-xs" style={{ color: 'var(--accent)' }}>
                  ✓ Using suggested date
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>Scope Notes</label>
            <textarea value={form.scopeNotes} onChange={(e) => setForm({ ...form, scopeNotes: e.target.value })} placeholder="Testing scope, boundaries, specific areas to focus on..." className="w-full rounded-lg px-3 py-2.5 text-sm h-24 resize-none" style={inputStyle} />
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button type="submit" disabled={saving} className="text-sm font-medium px-6 py-2.5 rounded-lg disabled:opacity-50" style={{ background: 'var(--accent)', color: '#000' }}>
            {saving ? 'Scheduling...' : 'Schedule VAPT'}
          </button>
          <Link to="/vapt" className="text-sm px-4 py-2.5 rounded-lg" style={{ color: 'var(--muted)', border: '1px solid var(--border)' }}>Cancel</Link>
        </div>
      </form>
    </div>
  );
}
