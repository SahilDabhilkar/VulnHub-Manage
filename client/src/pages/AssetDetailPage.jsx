import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import Badge from '../components/Badge';

export default function AssetDetailPage() {
  const { id } = useParams();
  const [asset, setAsset] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getAsset(id).then((data) => setAsset(data.asset)).catch(console.error).finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="text-muted">Loading...</div>;
  if (!asset) return <div className="text-muted">Asset not found</div>;

  return (
    <div>
      <Link to="/assets" className="text-xs text-muted hover:text-accent mb-4 inline-block">← Back to Assets</Link>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold">{asset.name}</h1>
          <p className="text-sm text-muted">{asset.assetId} · {asset.domain || 'No domain'}</p>
        </div>
        <Badge variant={asset.criticality === 'critical' ? 'red' : 'gray'}>{asset.criticality}</Badge>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-6">
        <InfoCard label="Type" value={asset.assetType?.replace('_', ' ')} />
        <InfoCard label="Owner" value={asset.owner} />
        <InfoCard label="Environment" value={asset.environment} />
      </div>

      {/* Vulnerabilities */}
      <div className="bg-surface border border-border rounded-xl p-5 mb-4">
        <h3 className="text-sm font-medium mb-3">Open Vulnerabilities</h3>
        {asset.vulnerabilities?.length > 0 ? (
          <div className="space-y-2">
            {asset.vulnerabilities.map((v) => (
              <div key={v.id} className="flex items-center justify-between text-xs py-2 border-b border-border last:border-0">
                <Link to={`/vulnerabilities/${v.id}`} className="text-accent2 hover:underline">{v.vulnId} — {v.title}</Link>
                <div className="flex gap-2">
                  <Badge variant={v.severity}>{v.severity}</Badge>
                  <Badge>{v.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted">No vulnerabilities linked to this asset</p>
        )}
      </div>

      {/* VAPT Schedule */}
      <div className="bg-surface border border-border rounded-xl p-5">
        <h3 className="text-sm font-medium mb-3">VAPT Schedule</h3>
        {asset.vaptSchedules?.length > 0 ? (
          <div className="space-y-2">
            {asset.vaptSchedules.map((s) => (
              <div key={s.id} className="flex items-center justify-between text-xs py-2 border-b border-border last:border-0">
                <span>Next: {new Date(s.nextDueDate).toLocaleDateString()} · Assigned: {s.assignedTo?.name}</span>
                <Badge>{s.status}</Badge>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted">No VAPT scheduled</p>
        )}
      </div>
    </div>
  );
}

function InfoCard({ label, value }) {
  return (
    <div className="bg-surface border border-border rounded-xl p-4">
      <div className="text-[10px] font-mono text-muted uppercase tracking-wider mb-1">{label}</div>
      <div className="text-sm font-medium capitalize">{value}</div>
    </div>
  );
}
