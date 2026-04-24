import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Badge from '../components/Badge';
import { SkeletonTable } from '../components/Skeleton';

export default function VulnsPage() {
  const [vulns, setVulns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 25;
  const { hasMinRole } = useAuth();
  const toast = useToast();

  const loadVulns = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (filterSeverity) params.set('severity', filterSeverity);
    if (filterStatus) params.set('status', filterStatus);
    params.set('page', page);
    params.set('limit', limit);
    api.getVulns(params.toString())
      .then((data) => { setVulns(data.vulnerabilities || []); setTotal(data.total || 0); })
      .catch((err) => toast.error(err.message || 'Failed to load vulnerabilities'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadVulns(); }, [search, filterSeverity, filterStatus, page]);

  const totalPages = Math.ceil(total / limit);
  const inputStyle = { background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold mb-1" style={{ color: 'var(--text)' }}>Vulnerability Management</h1>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>Track vulnerabilities from discovery to resolution</p>
        </div>
        {hasMinRole('security_engineer') && (
          <div className="flex gap-2">
            <Link to="/vulnerabilities/import" className="btn btn-outline btn-sm">↑ Import Findings</Link>
            <Link to="/vulnerabilities/new" className="btn btn-primary btn-sm">+ Report Vulnerability</Link>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-4 flex-wrap">
        <input type="text" placeholder="Search vulns..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="rounded-lg px-3 py-2 text-sm w-56" style={inputStyle} />
        <select value={filterSeverity} onChange={(e) => { setFilterSeverity(e.target.value); setPage(1); }} className="rounded-lg px-3 py-2 text-sm" style={inputStyle}>
          <option value="">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }} className="rounded-lg px-3 py-2 text-sm" style={inputStyle}>
          <option value="">All Statuses</option>
          <option value="new">New</option>
          <option value="in_review">In Review</option>
          <option value="in_progress">In Progress</option>
          <option value="pending_retest">Pending Retest</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
        {total > 0 && <span className="text-xs self-center font-mono" style={{ color: 'var(--muted)' }}>{total} results</span>}
      </div>

      {loading ? (
        <SkeletonTable rows={8} cols={6} />
      ) : vulns.length === 0 ? (
        <div className="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>
          <p className="text-sm">No vulnerabilities found</p>
          <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>Adjust filters or report a new one</p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <table className="w-full text-sm data-table">
            <thead>
              <tr style={{ background: 'var(--surface2)' }}>
                {['ID', 'Title', 'Asset', 'Severity', 'Status'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {vulns.map((v, idx) => (
                <tr key={v.id} className={`animate-fade-in stagger-${Math.min(idx + 1, 6)}`} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="px-4 py-3 font-mono text-[11px]" style={{ color: 'var(--muted)' }}>{v.vulnId}</td>
                  <td className="px-4 py-3">
                    <Link to={`/vulnerabilities/${v.id}`} className="hover:underline text-xs font-medium" style={{ color: 'var(--accent2)' }}>{v.title}</Link>
                  </td>
                  <td className="px-4 py-3 text-xs" style={{ color: 'var(--muted)' }}>{v.asset?.name || '—'}</td>
                  <td className="px-4 py-3"><Badge variant={v.severity} showIcon>{v.severity}</Badge></td>
                  <td className="px-4 py-3"><Badge>{v.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-4">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="btn btn-ghost btn-sm" style={{ opacity: page === 1 ? 0.4 : 1 }}>← Prev</button>
          <span className="text-xs font-mono" style={{ color: 'var(--muted)' }}>Page {page} of {totalPages}</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="btn btn-ghost btn-sm" style={{ opacity: page === totalPages ? 0.4 : 1 }}>Next →</button>
        </div>
      )}
    </div>
  );
}
