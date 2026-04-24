import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Badge from '../components/Badge';
import { SkeletonTable } from '../components/Skeleton';

export default function AssetsPage() {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const { hasMinRole } = useAuth();
  const toast = useToast();

  const loadAssets = () => {
    setLoading(true);
    const params = search ? `search=${encodeURIComponent(search)}` : '';
    api.getAssets(params)
      .then((data) => setAssets(data.assets || []))
      .catch((err) => toast.error(err.message || 'Failed to load assets'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadAssets(); }, [search]);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold mb-1" style={{ color: 'var(--text)' }}>Asset Library</h1>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>All registered domains, applications, and infrastructure</p>
        </div>
        {hasMinRole('security_manager') && (
          <Link to="/assets/new" className="btn btn-primary btn-sm">+ Add Asset</Link>
        )}
      </div>

      <input
        type="text" placeholder="Search assets..." value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="rounded-lg px-3 py-2 text-sm w-64 mb-4"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }}
      />

      {loading ? (
        <SkeletonTable rows={6} cols={6} />
      ) : assets.length === 0 ? (
        <div className="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/></svg>
          <p className="text-sm">No assets found</p>
          <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>Add your first asset to get started</p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <table className="w-full text-sm data-table">
            <thead>
              <tr style={{ background: 'var(--surface2)' }}>
                {['Asset ID', 'Name', 'Type', 'Owner', 'Criticality', 'Open Vulns'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {assets.map((asset, idx) => (
                <tr key={asset.id} className={`animate-fade-in stagger-${Math.min(idx + 1, 6)}`} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="px-4 py-3 font-mono text-xs" style={{ color: 'var(--muted)' }}>{asset.assetId}</td>
                  <td className="px-4 py-3">
                    <Link to={`/assets/${asset.id}`} style={{ color: 'var(--accent2)' }} className="hover:underline text-sm font-medium">{asset.name}</Link>
                    {asset.domain && <div className="text-[11px]" style={{ color: 'var(--muted)' }}>{asset.domain}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs" style={{ color: 'var(--muted)' }}>{asset.assetType?.replace('_', ' ')}</td>
                  <td className="px-4 py-3 text-xs" style={{ color: 'var(--muted)' }}>{asset.owner}</td>
                  <td className="px-4 py-3"><Badge variant={asset.criticality === 'critical' ? 'red' : 'gray'}>{asset.criticality}</Badge></td>
                  <td className="px-4 py-3 text-xs font-medium font-mono" style={{ color: asset._count?.vulnerabilities > 0 ? 'var(--danger)' : 'var(--muted)' }}>
                    {asset._count?.vulnerabilities || 0}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
