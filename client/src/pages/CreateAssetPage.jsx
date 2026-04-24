import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';

export default function CreateAssetPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    domain: '',
    assetType: 'web_app',
    owner: '',
    criticality: 'critical',
    environment: 'production',
    description: '',
    techStack: '',
    ipAddress: '',
  });

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.owner.trim()) {
      toast.warning('Name and Owner are required');
      return;
    }
    setSaving(true);
    try {
      await api.createAsset(form);
      toast.success('Asset created successfully');
      navigate('/assets');
    } catch (err) {
      toast.error(err.message || 'Failed to create asset');
    } finally {
      setSaving(false);
    }
  };

  const inputClass = 'w-full rounded-xl px-4 py-3 text-sm outline-none transition-all';
  const inputStyle = { background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' };
  const labelClass = 'block text-xs font-medium mb-1.5';

  return (
    <div className="max-w-2xl mx-auto">
      {/* Back link */}
      <Link to="/assets" className="text-xs hover:underline mb-6 inline-flex items-center gap-1" style={{ color: 'var(--muted)' }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6"/></svg>
        Back to Assets
      </Link>

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-semibold mb-2" style={{ color: 'var(--text)' }}>Register New Asset</h1>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>Add a new domain, application, or infrastructure component to monitor</p>
      </div>

      <form onSubmit={handleSubmit}>
        {/* Section 1: Basic Info */}
        <div className="card mb-6 animate-fade-in-up">
          <div className="text-[10px] font-mono uppercase tracking-[0.15em] mb-5 flex items-center gap-2" style={{ color: 'var(--accent)' }}>
            <span className="w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold" style={{ background: 'rgba(74,240,160,0.12)', color: 'var(--accent)' }}>1</span>
            Basic Information
          </div>

          <div className="space-y-4">
            <div>
              <label className={labelClass} style={{ color: 'var(--text)' }}>
                Asset Name <span style={{ color: 'var(--danger)' }}>*</span>
              </label>
              <input type="text" placeholder="e.g. Main Trading Platform" value={form.name} onChange={set('name')} required className={inputClass} style={inputStyle} />
            </div>

            <div>
              <label className={labelClass} style={{ color: 'var(--text)' }}>Domain / URL</label>
              <input type="text" placeholder="e.g. app.example.com" value={form.domain} onChange={set('domain')} className={inputClass} style={inputStyle} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass} style={{ color: 'var(--text)' }}>Asset Type</label>
                <select value={form.assetType} onChange={set('assetType')} className={inputClass} style={inputStyle}>
                  <option value="web_app">Web Application</option>
                  <option value="mobile_app">Mobile Application</option>
                  <option value="api">API / Backend Service</option>
                  <option value="infrastructure">Infrastructure</option>
                  <option value="domain">Domain</option>
                </select>
              </div>
              <div>
                <label className={labelClass} style={{ color: 'var(--text)' }}>Environment</label>
                <select value={form.environment} onChange={set('environment')} className={inputClass} style={inputStyle}>
                  <option value="production">Production</option>
                  <option value="staging">Staging</option>
                  <option value="dev">Development</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Ownership & Criticality */}
        <div className="card mb-6 animate-fade-in-up stagger-2">
          <div className="text-[10px] font-mono uppercase tracking-[0.15em] mb-5 flex items-center gap-2" style={{ color: 'var(--accent)' }}>
            <span className="w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold" style={{ background: 'rgba(74,240,160,0.12)', color: 'var(--accent)' }}>2</span>
            Ownership & Criticality
          </div>

          <div className="space-y-4">
            <div>
              <label className={labelClass} style={{ color: 'var(--text)' }}>
                Owner / Business Unit <span style={{ color: 'var(--danger)' }}>*</span>
              </label>
              <input type="text" placeholder="e.g. Trading Engineering" value={form.owner} onChange={set('owner')} required className={inputClass} style={inputStyle} />
            </div>

            <div>
              <label className={labelClass} style={{ color: 'var(--text)' }}>Criticality</label>
              <div className="grid grid-cols-2 gap-3 mt-1">
                <button type="button" onClick={() => setForm({ ...form, criticality: 'critical' })}
                  className="rounded-xl p-4 text-left transition-all"
                  style={{
                    background: form.criticality === 'critical' ? 'rgba(240,90,74,0.1)' : 'var(--surface)',
                    border: `1.5px solid ${form.criticality === 'critical' ? 'rgba(240,90,74,0.4)' : 'var(--border)'}`,
                  }}>
                  <div className="text-sm font-medium mb-1" style={{ color: form.criticality === 'critical' ? 'var(--danger)' : 'var(--text)' }}>
                    🔴 Critical
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--muted)' }}>VAPT every 90 days. Revenue-impacting, PII-handling systems.</div>
                </button>
                <button type="button" onClick={() => setForm({ ...form, criticality: 'non_critical' })}
                  className="rounded-xl p-4 text-left transition-all"
                  style={{
                    background: form.criticality === 'non_critical' ? 'rgba(139,144,160,0.1)' : 'var(--surface)',
                    border: `1.5px solid ${form.criticality === 'non_critical' ? 'rgba(139,144,160,0.3)' : 'var(--border)'}`,
                  }}>
                  <div className="text-sm font-medium mb-1" style={{ color: form.criticality === 'non_critical' ? 'var(--muted)' : 'var(--text)' }}>
                    ⚪ Non-Critical
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--muted)' }}>VAPT every 180 days. Internal tools, staging environments.</div>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Technical Details */}
        <div className="card mb-6 animate-fade-in-up stagger-3">
          <div className="text-[10px] font-mono uppercase tracking-[0.15em] mb-5 flex items-center gap-2" style={{ color: 'var(--accent)' }}>
            <span className="w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold" style={{ background: 'rgba(74,240,160,0.12)', color: 'var(--accent)' }}>3</span>
            Technical Details
            <span className="text-[9px] font-normal ml-1" style={{ color: 'var(--muted)' }}>(optional)</span>
          </div>

          <div className="space-y-4">
            <div>
              <label className={labelClass} style={{ color: 'var(--text)' }}>Tech Stack</label>
              <input type="text" placeholder="e.g. React, Node.js, PostgreSQL" value={form.techStack} onChange={set('techStack')} className={inputClass} style={inputStyle} />
            </div>

            <div>
              <label className={labelClass} style={{ color: 'var(--text)' }}>IP Address / CIDR</label>
              <input type="text" placeholder="e.g. 10.0.1.0/24" value={form.ipAddress} onChange={set('ipAddress')} className={inputClass} style={inputStyle} />
            </div>

            <div>
              <label className={labelClass} style={{ color: 'var(--text)' }}>Description</label>
              <textarea placeholder="Brief description of this asset and its business function..." value={form.description} onChange={set('description')}
                className={`${inputClass} h-28 resize-none`} style={inputStyle} />
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 mb-8 animate-fade-in-up stagger-4">
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving ? (
              <><span className="spinner" style={{ width: 14, height: 14 }} /> Creating...</>
            ) : (
              '+ Create Asset'
            )}
          </button>
          <Link to="/assets" className="btn btn-ghost">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
