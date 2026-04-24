import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import Badge from '../components/Badge';

export default function AuditLogPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Filters state
  const [filters, setFilters] = useState({ startDate: '', endDate: '', userEmail: '', action: '' });
  const [debouncedFilters, setDebouncedFilters] = useState(filters);

  // Debounce logic
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedFilters(filters), 500);
    return () => clearTimeout(handler);
  }, [filters]);

  useEffect(() => {
    setLoading(true);
    const query = new URLSearchParams(Object.entries(debouncedFilters).filter(([_, v]) => v)).toString();
    api.getAuditLogs(query)
      .then(data => setLogs(data.logs || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [debouncedFilters]);

  const actionColor = (action) => {
    if (action.includes('created')) return 'var(--accent)';
    if (action.includes('deleted') || action.includes('deactivated')) return 'var(--danger)';
    if (action.includes('updated') || action.includes('changed')) return 'var(--warn)';
    if (action.includes('login')) return 'var(--accent2)';
    return 'var(--muted)';
  };

  return (
    <div>
      <h1 className="text-xl font-semibold mb-1" style={{ color: 'var(--text)' }}>Audit Log</h1>
      <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>Complete trail of all actions performed on the platform</p>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Start Date</label>
          <input type="date" value={filters.startDate} onChange={e => setFilters({...filters, startDate: e.target.value})} className="w-full rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }} />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>End Date</label>
          <input type="date" value={filters.endDate} onChange={e => setFilters({...filters, endDate: e.target.value})} className="w-full rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }} />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>User Email</label>
          <input type="text" placeholder="Search email..." value={filters.userEmail} onChange={e => setFilters({...filters, userEmail: e.target.value})} className="w-full rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }} />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Action</label>
          <select value={filters.action} onChange={e => setFilters({...filters, action: e.target.value})} className="w-full rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }}>
            <option value="">All Actions</option>
            <option value="user.login">Login</option>
            <option value="vuln.created">Vuln Created</option>
            <option value="vuln.updated">Vuln Updated</option>
            <option value="vuln.status_changed">Status Changed</option>
            <option value="evidence.">Evidence</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div style={{ color: 'var(--muted)' }}>Loading...</div>
      ) : logs.length === 0 ? (
        <div className="text-center py-12" style={{ color: 'var(--muted)' }}>
          <div className="text-4xl mb-3">📋</div>
          <p>No audit logs yet</p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: 'var(--surface2)' }}>
                {['Timestamp', 'User', 'Action', 'Resource', 'Details'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="px-4 py-3 text-[11px] font-mono" style={{ color: 'var(--muted)' }}>{new Date(log.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-3 text-xs" style={{ color: 'var(--text)' }}>{log.userEmail || '—'}</td>
                  <td className="px-4 py-3 text-xs font-mono" style={{ color: actionColor(log.action) }}>{log.action}</td>
                  <td className="px-4 py-3 text-xs" style={{ color: 'var(--muted)' }}>{log.resource} {log.resourceId ? `(${log.resourceId.slice(0, 8)}...)` : ''}</td>
                  <td className="px-4 py-3 text-[11px]" style={{ color: 'var(--muted)' }}>{log.details ? JSON.stringify(log.details).slice(0, 80) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
