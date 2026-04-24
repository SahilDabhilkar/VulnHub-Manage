import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Badge from '../components/Badge';
import { SkeletonTable } from '../components/Skeleton';

const ROLES = ['admin', 'security_manager', 'security_engineer', 'developer', 'readonly'];

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const { isAdmin } = useAuth();
  const toast = useToast();

  const loadUsers = () => {
    setLoading(true);
    api.getUsers().then((data) => setUsers(data.users || [])).catch((err) => toast.error(err.message)).finally(() => setLoading(false));
  };

  useEffect(() => { loadUsers(); }, []);

  const handleRoleChange = async (userId, newRole) => {
    try {
      await api.updateUserRole(userId, newRole);
      toast.success(`Role updated to ${newRole.replace(/_/g, ' ')}`);
      loadUsers();
    } catch (err) { toast.error(err.message); }
  };

  const handleToggleActive = async (userId, currentlyActive) => {
    try {
      if (currentlyActive) await api.deactivateUser(userId);
      else await api.activateUser(userId);
      toast.success(currentlyActive ? 'User deactivated' : 'User activated');
      loadUsers();
    } catch (err) { toast.error(err.message); }
  };

  const handleDelete = async (userId, userName) => {
    if (!confirm(`Permanently delete user "${userName}"? This cannot be undone.`)) return;
    try {
      await api.deleteUser(userId);
      toast.success(`User "${userName}" deleted`);
      loadUsers();
    } catch (err) { toast.error(err.message); }
  };

  return (
    <div>
      <h1 className="text-xl font-semibold mb-1" style={{ color: 'var(--text)' }}>Users & Roles</h1>
      <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>Manage platform users and access levels. Default role: ReadOnly.</p>

      {/* Role Legend */}
      <div className="card mb-6">
        <div className="text-[10px] font-mono uppercase tracking-wider mb-3" style={{ color: 'var(--accent)' }}>Role Hierarchy</div>
        <div className="flex flex-wrap gap-4 text-xs" style={{ color: 'var(--text)' }}>
          <span className="flex items-center gap-1.5"><Badge variant="green">admin</Badge> Full access</span>
          <span className="flex items-center gap-1.5"><Badge variant="amber">security manager</Badge> Manage team</span>
          <span className="flex items-center gap-1.5"><Badge variant="red">security engineer</Badge> File vulns</span>
          <span className="flex items-center gap-1.5"><Badge variant="blue">developer</Badge> Fix team bugs</span>
          <span className="flex items-center gap-1.5"><Badge variant="gray">readonly</Badge> View only</span>
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={5} cols={6} />
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <table className="w-full text-sm data-table">
            <thead>
              <tr style={{ background: 'var(--surface2)' }}>
                {['Name', 'Email', 'Role', 'Team', 'Status', ...(isAdmin() ? ['Actions'] : [])].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="px-4 py-3 text-xs font-medium flex items-center gap-2" style={{ color: 'var(--text)' }}>
                    {u.avatar ? <img src={u.avatar} alt="" className="w-6 h-6 rounded-full" /> : (
                      <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}>
                        {u.name?.charAt(0)?.toUpperCase()}
                      </div>
                    )}
                    {u.name}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono" style={{ color: 'var(--muted)' }}>{u.email}</td>
                  <td className="px-4 py-3">
                    {isAdmin() ? (
                      <select value={u.role} onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        className="rounded px-2 py-1 text-[11px]"
                        style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                        {ROLES.map((r) => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
                      </select>
                    ) : <Badge>{u.role}</Badge>}
                  </td>
                  <td className="px-4 py-3 text-xs" style={{ color: 'var(--muted)' }}>{u.team || '—'}</td>
                  <td className="px-4 py-3"><Badge variant={u.active ? 'green' : 'gray'}>{u.active ? 'Active' : 'Inactive'}</Badge></td>
                  {isAdmin() && (
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button onClick={() => handleToggleActive(u.id, u.active)}
                          className={`btn btn-sm ${u.active ? 'btn-danger' : 'btn-outline'}`}>
                          {u.active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button onClick={() => handleDelete(u.id, u.name)} className="btn btn-danger btn-sm">Delete</button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
