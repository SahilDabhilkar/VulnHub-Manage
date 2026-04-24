import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Badge from '../components/Badge';
import { SkeletonTable } from '../components/Skeleton';

export default function VaptPage() {
  const [schedule, setSchedule] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterEngineer, setFilterEngineer] = useState('');
  const { canManageVulns, hasMinRole } = useAuth();
  const toast = useToast();

  const loadSchedule = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (filterStatus) params.set('status', filterStatus);
    api.getVaptSchedule(params.toString())
      .then((data) => setSchedule(data.schedule || []))
      .catch((err) => toast.error(err.message || 'Failed to load VAPT schedule'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadSchedule(); }, [filterStatus]);

  const handleComplete = async (id) => {
    if (!confirm('Mark this VAPT as completed?')) return;
    try {
      await api.completeVapt(id);
      toast.success('VAPT marked as completed');
      loadSchedule();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await api.updateVaptStatus(id, status);
      toast.success(`VAPT status updated to ${status.replace(/_/g, ' ')}`);
      loadSchedule();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const engineers = [...new Map(
    schedule.filter(s => s.assignedTo).map(s => [s.assignedTo.id, s.assignedTo])
  ).values()];

  const filteredSchedule = filterEngineer
    ? schedule.filter(s => s.assignedTo?.id === filterEngineer)
    : schedule;

  const inputStyle = { background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' };

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-xl font-semibold" style={{ color: 'var(--text)' }}>VAPT Calendar</h1>
        {hasMinRole('security_manager') && (
          <Link to="/vapt/new" className="btn btn-primary btn-sm">+ Schedule VAPT</Link>
        )}
      </div>
      <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>Scheduled security assessments by asset criticality</p>

      {/* Legend */}
      <div className="flex gap-6 mb-4 text-xs" style={{ color: 'var(--muted)' }}>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: 'var(--danger)' }}></span> Critical = Quarterly (90 days)</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: 'var(--muted)' }}></span> Non-Critical = Half-yearly (180 days)</span>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-4 flex-wrap">
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="rounded-lg px-3 py-2 text-sm" style={inputStyle}>
          <option value="">All Statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="overdue">Overdue</option>
        </select>
        <select value={filterEngineer} onChange={(e) => setFilterEngineer(e.target.value)} className="rounded-lg px-3 py-2 text-sm" style={inputStyle}>
          <option value="">All Engineers</option>
          {engineers.map(eng => <option key={eng.id} value={eng.id}>{eng.name}</option>)}
        </select>
      </div>

      {loading ? (
        <SkeletonTable rows={6} cols={7} />
      ) : filteredSchedule.length === 0 ? (
        <div className="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          <p className="text-sm">No VAPT schedules</p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <table className="w-full text-sm data-table">
            <thead>
              <tr style={{ background: 'var(--surface2)' }}>
                {['Asset', 'Criticality', 'Assigned To', 'Next Due', 'Status', 'Vulns', ...(canManageVulns() ? ['Actions'] : [])].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredSchedule.map((s) => {
                const dueDate = new Date(s.nextDueDate);
                const isOverdue = dueDate < new Date() && s.status !== 'completed';
                const daysUntil = Math.ceil((dueDate - new Date()) / (1000 * 60 * 60 * 24));
                const vulnCount = s._count?.vulnerabilities ?? s.vulnerabilities?.length ?? 0;
                return (
                  <tr key={s.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td className="px-4 py-3 text-xs font-medium" style={{ color: 'var(--text)' }}>{s.asset?.name || '—'}</td>
                    <td className="px-4 py-3"><Badge variant={s.asset?.criticality === 'critical' ? 'red' : 'gray'}>{s.asset?.criticality}</Badge></td>
                    <td className="px-4 py-3 text-xs" style={{ color: 'var(--muted)' }}>{s.assignedTo?.name || '—'}</td>
                    <td className="px-4 py-3 text-xs font-mono" style={{ color: isOverdue ? 'var(--danger)' : daysUntil <= 30 ? 'var(--warn)' : 'var(--muted)' }}>
                      {dueDate.toLocaleDateString()}
                      {isOverdue && <span className="ml-1 text-[10px]">(overdue)</span>}
                      {!isOverdue && daysUntil <= 30 && <span className="ml-1 text-[10px]">({daysUntil}d)</span>}
                    </td>
                    <td className="px-4 py-3"><Badge>{s.status}</Badge></td>
                    <td className="px-4 py-3">
                      {vulnCount > 0 ? (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded" style={{ background: 'rgba(74,184,240,0.1)', color: 'var(--accent2)', border: '1px solid rgba(74,184,240,0.2)' }}>
                          {vulnCount} vuln{vulnCount !== 1 ? 's' : ''}
                        </span>
                      ) : <span className="text-xs" style={{ color: 'var(--muted)' }}>—</span>}
                    </td>
                    {canManageVulns() && (
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          {s.status === 'scheduled' && <button onClick={() => handleStatusChange(s.id, 'in_progress')} className="btn btn-outline btn-sm" style={{ borderColor: 'var(--accent2)', color: 'var(--accent2)' }}>Start</button>}
                          {s.status === 'in_progress' && <button onClick={() => handleComplete(s.id)} className="btn btn-outline btn-sm">Complete</button>}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
