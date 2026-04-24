import { useState, useEffect, useRef } from 'react';
import { api } from '../lib/api';
import Badge from '../components/Badge';
import { SkeletonDashboard } from '../components/Skeleton';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

const PIE_COLORS = { critical: '#f05a4a', high: '#f0b84a', medium: '#4ab8f0', low: '#7c8298' };

export default function DashboardPage() {
  const [metrics, setMetrics] = useState(null);
  const [riskScores, setRiskScores] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.getMetrics(),
      api.getRiskScores().catch(() => ({ riskScores: [] })),
    ]).then(([m, r]) => {
      setMetrics(m);
      setRiskScores(r.riskScores || []);
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  if (loading) return <SkeletonDashboard />;
  if (!metrics) return <div className="empty-state"><p>Failed to load metrics</p></div>;

  const pieData = Object.entries(metrics.openVulns || {})
    .filter(([, v]) => v > 0)
    .map(([k, v]) => ({ name: k, value: v }));

  const topRiskAssets = riskScores.filter(a => a.score > 0).slice(0, 8);

  return (
    <div>
      <h1 className="text-xl font-semibold mb-1" style={{ color: 'var(--text)' }}>Dashboard</h1>
      <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>Security operations overview</p>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <AnimatedStatCard value={metrics.openVulns?.critical || 0} label="Critical Vulns" color="var(--danger)" delay={0} />
        <AnimatedStatCard value={`${metrics.vaptCoverage || 0}%`} label="VAPT Coverage" color="var(--accent)" delay={1} />
        <AnimatedStatCard value={metrics.totalAssets || 0} label="Total Assets" color="var(--accent2)" delay={2} />
        <AnimatedStatCard value={metrics.overdueVapts || 0} label="Overdue VAPTs" color="var(--warn)" delay={3} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {/* Vuln Breakdown — Pie Chart */}
        <div className="card animate-fade-in-up stagger-3">
          <h3 className="text-sm font-medium mb-4" style={{ color: 'var(--text)' }}>Vulnerability Breakdown</h3>
          {pieData.length > 0 ? (
            <div className="flex items-center gap-4">
              <div style={{ width: 140, height: 140 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={38} outerRadius={62} paddingAngle={3} dataKey="value" stroke="none">
                      {pieData.map(entry => <Cell key={entry.name} fill={PIE_COLORS[entry.name]} />)}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '8px', fontSize: '12px', color: 'var(--text)' }}
                      itemStyle={{ color: 'var(--text)' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 flex-1">
                {['critical', 'high', 'medium', 'low'].map(sev => (
                  <div key={sev} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ background: PIE_COLORS[sev] }} />
                      <span className="capitalize" style={{ color: 'var(--text)' }}>{sev}</span>
                    </div>
                    <span className="font-mono font-medium" style={{ color: 'var(--text)' }}>{metrics.openVulns?.[sev] || 0}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs" style={{ color: 'var(--muted)' }}>No open vulnerabilities 🎉</p>
          )}
          <div className="mt-4 pt-3 flex justify-between text-xs" style={{ borderTop: '1px solid var(--border)' }}>
            <span style={{ color: 'var(--muted)' }}>Total open</span>
            <span className="font-medium font-mono" style={{ color: 'var(--text)' }}>{metrics.totalOpenVulns || 0}</span>
          </div>
        </div>

        {/* SLA Compliance */}
        <div className="card animate-fade-in-up stagger-4">
          <h3 className="text-sm font-medium mb-4" style={{ color: 'var(--text)' }}>SLA Compliance</h3>
          <div className="space-y-3">
            {Object.entries(metrics.slaCompliance || {}).map(([sev, pct]) => (
              <div key={sev}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <Badge variant={sev}>{sev}</Badge>
                  <span className="font-mono font-medium" style={{ color: pct >= 90 ? 'var(--accent)' : pct >= 70 ? 'var(--warn)' : 'var(--danger)' }}>{pct}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface2)' }}>
                  <div
                    className="h-full rounded-full transition-all duration-1000 ease-out"
                    style={{
                      width: `${pct}%`,
                      background: pct >= 90 ? 'var(--accent)' : pct >= 70 ? 'var(--warn)' : 'var(--danger)',
                    }}
                  />
                </div>
              </div>
            ))}
            {Object.keys(metrics.slaCompliance || {}).length === 0 && (
              <p className="text-xs" style={{ color: 'var(--muted)' }}>No resolved vulnerabilities yet</p>
            )}
          </div>
        </div>
      </div>

      {/* Risk Heatmap */}
      {topRiskAssets.length > 0 && (
        <div className="card mb-6 animate-fade-in-up stagger-5">
          <h3 className="text-sm font-medium mb-4" style={{ color: 'var(--text)' }}>Asset Risk Scores</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {topRiskAssets.map(asset => (
              <div
                key={asset.id}
                className="rounded-lg p-3 text-center transition-all hover:scale-[1.02]"
                style={{
                  background: asset.riskLevel === 'high' ? 'rgba(240,90,74,0.08)' : asset.riskLevel === 'medium' ? 'rgba(240,184,74,0.08)' : 'rgba(74,240,160,0.05)',
                  border: `1px solid ${asset.riskLevel === 'high' ? 'rgba(240,90,74,0.2)' : asset.riskLevel === 'medium' ? 'rgba(240,184,74,0.2)' : 'rgba(74,240,160,0.15)'}`,
                }}
              >
                <div className="font-mono text-lg font-semibold" style={{
                  color: asset.riskLevel === 'high' ? 'var(--danger)' : asset.riskLevel === 'medium' ? 'var(--warn)' : 'var(--accent)',
                }}>{asset.score}</div>
                <div className="text-[10px] truncate mt-1" style={{ color: 'var(--muted)' }}>{asset.name}</div>
                <div className="text-[9px] font-mono mt-0.5" style={{ color: 'var(--muted)' }}>{asset.assetId}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Engineer Workload */}
      <div className="card mb-4 animate-fade-in-up stagger-5">
        <h3 className="text-sm font-medium mb-4" style={{ color: 'var(--text)' }}>Engineer Workload</h3>
        {metrics.engineerWorkload?.length > 0 ? (
          <div className="space-y-2">
            {metrics.engineerWorkload.map(eng => (
              <div key={eng.id} className="flex items-center justify-between text-xs py-2.5" style={{ borderBottom: '1px solid var(--border)' }}>
                <span className="font-medium" style={{ color: 'var(--text)' }}>{eng.name}</span>
                <div className="flex gap-3">
                  <span className="font-mono" style={{ color: 'var(--accent2)' }}>{eng.assignedAssets} <span style={{ color: 'var(--muted)' }}>assets</span></span>
                  <span className="font-mono" style={{ color: eng.openVulns > 5 ? 'var(--danger)' : 'var(--warn)' }}>{eng.openVulns} <span style={{ color: 'var(--muted)' }}>vulns</span></span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs" style={{ color: 'var(--muted)' }}>No engineer data</p>
        )}
      </div>

      {/* Weekly Stats */}
      <div className="grid grid-cols-2 gap-4">
        <AnimatedStatCard value={metrics.vulnsThisWeek || 0} label="New vulns this week" color="var(--warn)" delay={4} />
        <AnimatedStatCard value={metrics.resolvedThisWeek || 0} label="Resolved this week" color="var(--accent)" delay={5} />
      </div>
    </div>
  );
}

function AnimatedStatCard({ value, label, color, delay = 0 }) {
  const ref = useRef(null);
  const numVal = typeof value === 'number' ? value : null;
  const [display, setDisplay] = useState(numVal !== null ? 0 : value);

  useEffect(() => {
    if (numVal === null || numVal === 0) { setDisplay(value); return; }
    let start = 0;
    const steps = 30;
    const inc = numVal / steps;
    const timer = setInterval(() => {
      start += inc;
      if (start >= numVal) { clearInterval(timer); setDisplay(numVal); }
      else setDisplay(Math.floor(start));
    }, 25);
    return () => clearInterval(timer);
  }, [numVal, value]);

  return (
    <div className={`stat-card animate-fade-in-up stagger-${delay + 1}`} ref={ref}>
      <div className="stat-value" style={{ color }}>{display}</div>
      <div className="text-[11px] uppercase tracking-wide mt-1 font-medium" style={{ color: 'var(--muted)' }}>{label}</div>
    </div>
  );
}
