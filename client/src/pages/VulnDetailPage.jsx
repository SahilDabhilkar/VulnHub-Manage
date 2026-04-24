import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Badge from '../components/Badge';
import { SkeletonText } from '../components/Skeleton';

const STATUS_FLOW = ['new', 'in_review', 'in_progress', 'pending_retest', 'closed', 'wont_fix'];
const STATUS_COLORS = {
  new: 'var(--accent2)', in_review: 'var(--purple)', in_progress: 'var(--warn)',
  pending_retest: 'var(--accent)', closed: 'var(--muted)', wont_fix: 'var(--muted)',
};

export default function VulnDetailPage() {
  const { id } = useParams();
  const [vuln, setVuln] = useState(null);
  const [comments, setComments] = useState([]);
  const [evidence, setEvidence] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [expandedEvidence, setExpandedEvidence] = useState({});
  const [statusModal, setStatusModal] = useState(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusImage, setStatusImage] = useState(null);
  const [changingStatus, setChangingStatus] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [teamSearch, setTeamSearch] = useState('');
  const [teamResults, setTeamResults] = useState([]);
  
  // Evidence management state
  const [editingEvidence, setEditingEvidence] = useState(null);
  const [evidenceForm, setEvidenceForm] = useState({});
  const [evidenceFile, setEvidenceFile] = useState(null);

  const { user, canWrite, canManageVulns, hasMinRole } = useAuth();
  const toast = useToast();

  useEffect(() => {
    api.getVuln(id).then((data) => {
      setVuln(data.vulnerability);
      setComments(data.vulnerability?.comments || []);
    }).catch((err) => toast.error(err.message)).finally(() => setLoading(false));
    api.getVulnEvidence(id).then((data) => setEvidence(data.evidence || [])).catch(() => {});
  }, [id]);

  const handleStatusChange = async (e) => {
    e.preventDefault();
    if (!statusReason.trim()) { toast.warning('Please provide a reason'); return; }
    setChangingStatus(true);
    try {
      const formData = new FormData();
      formData.append('status', statusModal.targetStatus);
      formData.append('reason', statusReason.trim());
      if (statusImage) formData.append('image', statusImage);

      const data = await api.updateVulnStatus(vuln.id, formData);
      setVuln(data.vulnerability);
      if (data.comment) setComments(prev => [...prev, data.comment]);
      toast.success(`Status changed to ${statusModal.targetStatus.replace(/_/g, ' ')}`);
      setStatusModal(null);
      setStatusReason('');
      setStatusImage(null);
    } catch (err) { toast.error(err.message); }
    finally { setChangingStatus(false); }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    try {
      const data = await api.addComment(vuln.id, newComment);
      setComments([...comments, data.comment]);
      setNewComment('');
      toast.success('Comment added');
    } catch (err) { toast.error(err.message); }
  };

  const toggleEvidencePanel = (evidenceId, panel) => {
    const key = `${evidenceId}-${panel}`;
    setExpandedEvidence(prev => ({ ...prev, [key]: !prev[key] }));
  };

  if (loading) return (
    <div className="space-y-4 animate-fade-in">
      <SkeletonText width="100px" height="12px" />
      <SkeletonText width="300px" height="24px" />
      <div className="grid grid-cols-2 gap-4">
        <div className="skeleton" style={{ height: '200px', borderRadius: '16px' }} />
        <div className="skeleton" style={{ height: '200px', borderRadius: '16px' }} />
      </div>
    </div>
  );
  if (!vuln) return <div className="empty-state"><p>Vulnerability not found</p></div>;

  const isStatusEntry = (c) => c.comment?.startsWith('⚡ Status changed') || c.comment?.startsWith('✏️ Edited') || c.comment?.startsWith('🤖 AI Analysis');

  const startEdit = () => {
    setEditForm({ title: vuln.title, description: vuln.description, severity: vuln.severity, stepsToReproduce: vuln.stepsToReproduce, impact: vuln.impact, remediation: vuln.remediation || '', cvssScore: vuln.cvssScore || '', cweId: vuln.cweId || '', owaspCategory: vuln.owaspCategory || '', assignedTeam: vuln.assignedTeam || '' });
    setTeamSearch(vuln.assignedTeam || '');
    setEditing(true);
  };

  const handleTeamSearch = async (q) => {
    setTeamSearch(q);
    if (q.length < 2) { setTeamResults([]); return; }
    try {
      const data = await api.searchUsers(q);
      setTeamResults(data.users || []);
    } catch { setTeamResults([]); }
  };

  const selectTeamUser = (userIdentifier) => {
    const currentList = editForm.assignedTeam ? editForm.assignedTeam.split(',').map(s => s.trim()).filter(Boolean) : [];
    if (!currentList.includes(userIdentifier)) {
      currentList.push(userIdentifier);
      setEditForm({ ...editForm, assignedTeam: currentList.join(', ') });
    }
    setTeamSearch('');
    setTeamResults([]);
  };

  const removeTeamUser = (userIdentifier) => {
    const currentList = editForm.assignedTeam ? editForm.assignedTeam.split(',').map(s => s.trim()).filter(Boolean) : [];
    setEditForm({ ...editForm, assignedTeam: currentList.filter(u => u !== userIdentifier).join(', ') });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...editForm, cvssScore: editForm.cvssScore ? parseFloat(editForm.cvssScore) : null };
      const data = await api.updateVuln(vuln.id, payload);
      setVuln(data.vulnerability);
      setComments(data.vulnerability?.comments || []);
      setEditing(false);
      toast.success('Vulnerability updated');
    } catch (err) { toast.error(err.message); }
    finally { setSaving(false); }
  };

  // Evidence handlers
  const handleSaveEvidence = async (e) => {
    e.preventDefault();
    try {
      let savedEv;
      if (editingEvidence === 'new') {
        const data = await api.addEvidence(vuln.id, evidenceForm);
        savedEv = data.evidence;
        toast.success('Evidence added');
      } else {
        const data = await api.updateEvidence(vuln.id, editingEvidence, evidenceForm);
        savedEv = data.evidence;
        toast.success('Evidence updated');
      }
      if (evidenceFile) {
        await api.uploadEvidenceImage(vuln.id, savedEv.id, evidenceFile);
      }
      const refreshed = await api.getVulnEvidence(id);
      setEvidence(refreshed.evidence || []);
      setEditingEvidence(null);
      setEvidenceFile(null);
    } catch (err) { toast.error(err.message); }
  };

  const handleDeleteEvidence = async (evId) => {
    if (!window.confirm('Delete this evidence?')) return;
    try {
      await api.deleteEvidence(vuln.id, evId);
      setEvidence(evidence.filter(e => e.id !== evId));
      toast.success('Evidence deleted');
    } catch (err) { toast.error(err.message); }
  };

  return (
    <div>
      <Link to="/vulnerabilities" className="text-xs hover:underline mb-4 inline-flex items-center gap-1" style={{ color: 'var(--muted)' }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6"/></svg>
        Back to Vulnerabilities
      </Link>

      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>{vuln.vulnId}</span>
            <Badge variant={vuln.severity} showIcon>{vuln.severity}</Badge>
            <Badge>{vuln.status}</Badge>
          </div>
          <h1 className="text-xl font-semibold" style={{ color: 'var(--text)' }}>{vuln.title}</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            Reported by {vuln.reporter?.name} · {new Date(vuln.createdAt).toLocaleDateString()}
          </p>
        </div>
        {hasMinRole('security_engineer') && !editing && (
          <button onClick={startEdit} className="btn btn-outline btn-sm flex items-center gap-1.5">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            Edit
          </button>
        )}
      </div>

      {/* Edit Form */}
      {editing && (
        <div className="card mb-4 animate-fade-in" style={{ borderLeft: '3px solid var(--accent2)' }}>
          <form onSubmit={handleSaveEdit}>
            <div className="text-[10px] font-mono uppercase tracking-wider mb-3" style={{ color: 'var(--accent2)' }}>Edit Vulnerability</div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Title</label>
                <input required value={editForm.title} onChange={e => setEditForm({...editForm, title: e.target.value})} className="w-full rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Severity</label>
                  <select value={editForm.severity} onChange={e => setEditForm({...editForm, severity: e.target.value})} className="w-full rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                    <option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>CVSS Score</label>
                  <input type="number" step="0.1" min="0" max="10" value={editForm.cvssScore} onChange={e => setEditForm({...editForm, cvssScore: e.target.value})} placeholder="0.0–10.0" className="w-full rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                </div>
                <div className="relative">
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Assigned Developer(s)</label>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {editForm.assignedTeam && editForm.assignedTeam.split(',').map(s => s.trim()).filter(Boolean).map(u => (
                      <span key={u} className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs" style={{ background: 'var(--accent)', color: 'var(--bg)', fontWeight: '500' }}>
                        {u} <button type="button" onClick={() => removeTeamUser(u)} className="hover:text-black">×</button>
                      </span>
                    ))}
                  </div>
                  <input value={teamSearch} onChange={e => handleTeamSearch(e.target.value)} placeholder="Search and assign users..." className="w-full rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                  {teamResults.length > 0 && (
                    <div className="absolute z-10 w-full mt-1 rounded-lg py-1 shadow-lg border" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
                      {teamResults.map(u => (
                        <div key={u.id} onClick={() => selectTeamUser(u.name)} className="px-3 py-2 text-sm cursor-pointer hover:bg-black/5" style={{ color: 'var(--text)' }}>
                          {u.name} <span className="text-xs" style={{ color: 'var(--muted)' }}>({u.email})</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Description</label>
                <textarea required value={editForm.description} onChange={e => setEditForm({...editForm, description: e.target.value})} className="w-full rounded-lg px-3 py-2 text-xs h-24 resize-none" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Steps to Reproduce</label>
                <textarea required value={editForm.stepsToReproduce} onChange={e => setEditForm({...editForm, stepsToReproduce: e.target.value})} className="w-full rounded-lg px-3 py-2 text-xs h-24 resize-none font-mono" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Impact</label>
                  <textarea required value={editForm.impact} onChange={e => setEditForm({...editForm, impact: e.target.value})} className="w-full rounded-lg px-3 py-2 text-xs h-20 resize-none" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>Remediation</label>
                  <textarea value={editForm.remediation} onChange={e => setEditForm({...editForm, remediation: e.target.value})} className="w-full rounded-lg px-3 py-2 text-xs h-20 resize-none" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>CWE ID</label>
                  <input value={editForm.cweId} onChange={e => setEditForm({...editForm, cweId: e.target.value})} placeholder="e.g. CWE-89" className="w-full rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>OWASP Category</label>
                  <input value={editForm.owaspCategory} onChange={e => setEditForm({...editForm, owaspCategory: e.target.value})} placeholder="e.g. A03:2021" className="w-full rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                </div>
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <button type="submit" disabled={saving} className="btn btn-primary btn-sm">{saving ? 'Saving...' : 'Save Changes'}</button>
              <button type="button" onClick={() => setEditing(false)} className="btn btn-ghost btn-sm">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Status Progression Bar */}
      <div className="card mb-4">
        <div className="text-[10px] font-mono uppercase mb-3" style={{ color: 'var(--muted)' }}>Status Lifecycle</div>
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {STATUS_FLOW.map((s, i) => {
            const isCurrent = s === vuln.status;
            const isPast = STATUS_FLOW.indexOf(vuln.status) > i;
            const isClickable = canWrite() && s !== vuln.status;
            return (
              <div key={s} className="flex items-center">
                <button
                  onClick={() => isClickable && setStatusModal({ targetStatus: s })}
                  disabled={!isClickable}
                  className="text-[10px] px-3 py-1.5 rounded-lg transition-all whitespace-nowrap"
                  style={{
                    border: isCurrent ? `1.5px solid ${STATUS_COLORS[s]}` : '1px solid var(--border)',
                    background: isCurrent ? `${STATUS_COLORS[s]}15` : isPast ? 'rgba(74,240,160,0.05)' : 'transparent',
                    color: isCurrent ? STATUS_COLORS[s] : isPast ? 'var(--accent)' : 'var(--muted)',
                    cursor: isClickable ? 'pointer' : 'default',
                    fontWeight: isCurrent ? 600 : 400,
                  }}
                >
                  {isCurrent && '● '}{s.replace(/_/g, ' ')}
                </button>
                {i < STATUS_FLOW.length - 1 && (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={isPast ? 'var(--accent)' : 'var(--border)'} strokeWidth="2" className="mx-0.5 shrink-0">
                    <polyline points="9 6 15 12 9 18"/>
                  </svg>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Status Change Modal */}
      {statusModal && (
        <div className="card mb-4 animate-fade-in" style={{ borderLeft: `3px solid ${STATUS_COLORS[statusModal.targetStatus]}` }}>
          <form onSubmit={handleStatusChange}>
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sm font-medium" style={{ color: 'var(--text)' }}>
                Change status to
              </span>
              <Badge variant={statusModal.targetStatus === 'closed' ? 'green' : statusModal.targetStatus === 'wont_fix' ? 'gray' : 'amber'}>
                {statusModal.targetStatus.replace(/_/g, ' ')}
              </Badge>
            </div>
            <textarea
              required
              placeholder="Why are you changing the status? (required)&#10;e.g. Fix deployed to production, verified no longer exploitable"
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              className="w-full rounded-lg px-3 py-2.5 text-xs h-20 resize-none mb-3 outline-none"
              style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }}
              autoFocus
            />
            {statusModal.targetStatus === 'closed' && (
              <div className="mb-3 p-3 rounded-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>Retest Reference Image (Optional)</label>
                <input 
                  type="file" 
                  accept="image/*" 
                  onChange={(e) => setStatusImage(e.target.files[0])}
                  className="text-xs w-full" 
                  style={{ color: 'var(--text)' }}
                />
              </div>
            )}
            <div className="flex gap-2">
              <button type="submit" disabled={changingStatus} className="btn btn-primary btn-sm">
                {changingStatus ? 'Updating...' : 'Confirm Change'}
              </button>
              <button type="button" onClick={() => { setStatusModal(null); setStatusReason(''); }} className="btn btn-ghost btn-sm">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Linked VAPT */}
      {vuln.vaptScheduleId && (
        <div className="card mb-4" style={{ borderLeft: '3px solid var(--accent2)' }}>
          <div className="text-[10px] font-mono uppercase mb-1" style={{ color: 'var(--accent2)' }}>Linked VAPT Schedule</div>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            Imported as part of a VAPT engagement.
            <Link to="/vapt" className="ml-2 hover:underline" style={{ color: 'var(--accent2)' }}>View VAPT Calendar →</Link>
          </p>
        </div>
      )}

      {/* Details Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div className="card">
          <h3 className="text-sm font-medium mb-3" style={{ color: 'var(--text)' }}>Details</h3>
          <div className="space-y-2 text-xs">
            <Row label="Asset" value={<Link to={`/assets/${vuln.assetId}`} className="hover:underline" style={{ color: 'var(--accent2)' }}>{vuln.asset?.name}</Link>} />
            <Row label="CVSS" value={vuln.cvssScore ? <span className="font-mono font-medium" style={{ color: vuln.cvssScore >= 9 ? 'var(--danger)' : vuln.cvssScore >= 7 ? 'var(--warn)' : 'var(--accent2)' }}>{vuln.cvssScore}</span> : '—'} />
            <Row label="CWE" value={vuln.cweId || '—'} />
            <Row label="OWASP" value={vuln.owaspCategory || '—'} />
            <Row label="Assigned Dev(s)" value={vuln.assignedTeam ? (
              <div className="flex flex-wrap gap-1">
                {vuln.assignedTeam.split(',').map(s => s.trim()).filter(Boolean).map(dev => (
                  <Badge key={dev} variant="gray">{dev}</Badge>
                ))}
              </div>
            ) : '—'} />
            <Row label="SLA Deadline" value={vuln.slaDeadline ? <span style={{ color: new Date(vuln.slaDeadline) < new Date() ? 'var(--danger)' : 'var(--muted)' }}>{new Date(vuln.slaDeadline).toLocaleString()}</span> : '—'} />
          </div>
        </div>
        <div className="card">
          <h3 className="text-sm font-medium mb-3" style={{ color: 'var(--text)' }}>Impact</h3>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>{vuln.impact}</p>
          {vuln.remediation && (
            <>
              <h3 className="text-sm font-medium mt-4 mb-2" style={{ color: 'var(--text)' }}>Remediation</h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>{vuln.remediation}</p>
            </>
          )}
        </div>
      </div>

      {/* Description */}
      <div className="card mb-4">
        <h3 className="text-sm font-medium mb-3" style={{ color: 'var(--text)' }}>Description</h3>
        <p className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--muted)' }}>{vuln.description}</p>
      </div>

      {/* Steps to Reproduce */}
      <div className="card mb-4">
        <h3 className="text-sm font-medium mb-3" style={{ color: 'var(--text)' }}>Steps to Reproduce</h3>
        <pre className="text-xs rounded-lg p-4 overflow-x-auto whitespace-pre-wrap font-mono" style={{ color: 'var(--muted)', background: 'var(--bg)', border: '1px solid var(--border)' }}>{vuln.stepsToReproduce}</pre>
      </div>

      {/* Evidence */}
      <div className="card mb-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium" style={{ color: 'var(--text)' }}>Evidence ({evidence.length})</h3>
          {hasMinRole('security_engineer') && (
            <button onClick={() => { setEvidenceForm({ method: 'GET', url: '' }); setEditingEvidence('new'); }} className="btn btn-outline btn-sm">+ Add Evidence</button>
          )}
        </div>

        {editingEvidence && (
          <div className="mb-4 p-4 rounded-lg" style={{ background: 'var(--surface2)', border: '1px dashed var(--border)' }}>
            <div className="text-[10px] font-mono uppercase tracking-wider mb-3" style={{ color: 'var(--accent)' }}>{editingEvidence === 'new' ? 'New Evidence' : 'Edit Evidence'}</div>
            <form onSubmit={handleSaveEvidence} className="space-y-3">
              <div className="flex gap-4 mb-2">
                <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                  <input type="radio" name="evidenceType" checked={evidenceForm.method !== 'IMAGE'} onChange={() => setEvidenceForm({...evidenceForm, method: 'GET', url: '', requestBody: ''})} /> HTTP Request
                </label>
                <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                  <input type="radio" name="evidenceType" checked={evidenceForm.method === 'IMAGE'} onChange={() => setEvidenceForm({ method: 'IMAGE', url: 'Image Attachment', requestBody: '' })} /> Image Only
                </label>
              </div>

              {evidenceForm.method === 'IMAGE' ? (
                <div>
                  <textarea required placeholder="Description of the image..." value={evidenceForm.requestBody || ''} onChange={e => setEvidenceForm({...evidenceForm, requestBody: e.target.value})} className="rounded-lg p-2 text-xs w-full h-20 mb-3" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }} />
                  <div>
                    <label className="block text-xs mb-1 font-medium">Upload Image *</label>
                    <input type="file" required accept="image/*" onChange={e => setEvidenceFile(e.target.files[0])} className="text-xs" />
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-[100px_1fr] gap-2">
                    <select value={evidenceForm.method || 'GET'} onChange={e => setEvidenceForm({...evidenceForm, method: e.target.value})} className="rounded-lg px-2 text-sm" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                      <option>GET</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option>
                    </select>
                    <input required placeholder="URL or target" value={evidenceForm.url || ''} onChange={e => setEvidenceForm({...evidenceForm, url: e.target.value})} className="rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <textarea placeholder="Request Headers" value={evidenceForm.requestHeaders || ''} onChange={e => setEvidenceForm({...evidenceForm, requestHeaders: e.target.value})} className="rounded-lg p-2 text-xs h-20 font-mono" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }} />
                    <textarea placeholder="Request Body" value={evidenceForm.requestBody || ''} onChange={e => setEvidenceForm({...evidenceForm, requestBody: e.target.value})} className="rounded-lg p-2 text-xs h-20 font-mono" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }} />
                    <textarea placeholder="Response Headers" value={evidenceForm.responseHeaders || ''} onChange={e => setEvidenceForm({...evidenceForm, responseHeaders: e.target.value})} className="rounded-lg p-2 text-xs h-20 font-mono" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }} />
                    <textarea placeholder="Response Body" value={evidenceForm.responseBody || ''} onChange={e => setEvidenceForm({...evidenceForm, responseBody: e.target.value})} className="rounded-lg p-2 text-xs h-20 font-mono" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }} />
                  </div>
                  <div>
                    <label className="block text-xs mb-1">Image / Screenshot (Optional)</label>
                    <input type="file" accept="image/*" onChange={e => setEvidenceFile(e.target.files[0])} className="text-xs" />
                  </div>
                </>
              )}

              <div className="flex gap-2 pt-2">
                <button type="submit" className="btn btn-primary btn-sm">Save</button>
                <button type="button" onClick={() => setEditingEvidence(null)} className="btn btn-ghost btn-sm">Cancel</button>
              </div>
            </form>
          </div>
        )}

        {evidence.length > 0 && (
          <div className="space-y-3">
            {evidence.map((ev) => (
              <div key={ev.id} className="rounded-lg p-3 group relative" style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}>
                {hasMinRole('security_engineer') && !editingEvidence && (
                  <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition flex gap-1">
                    <button onClick={() => { setEvidenceForm(ev); setEditingEvidence(ev.id); }} className="p-1.5 rounded bg-black/10 hover:bg-black/20 text-xs">✏️</button>
                    <button onClick={() => handleDeleteEvidence(ev.id)} className="p-1.5 rounded bg-black/10 hover:bg-black/20 text-xs">🗑️</button>
                  </div>
                )}
                <div className="flex items-center gap-2 mb-2 flex-wrap pr-16">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded" style={{
                    background: ev.method === 'GET' ? 'rgba(74,240,160,0.15)' : ev.method === 'POST' ? 'rgba(74,184,240,0.15)' : ev.method === 'DELETE' ? 'rgba(240,90,74,0.15)' : 'rgba(139,144,160,0.15)',
                    color: ev.method === 'GET' ? 'var(--accent)' : ev.method === 'POST' ? 'var(--accent2)' : ev.method === 'DELETE' ? 'var(--danger)' : 'var(--muted)',
                  }}>{ev.method}</span>
                  <span className="text-xs font-mono truncate flex-1" style={{ color: 'var(--text)' }}>{ev.url}</span>
                  {ev.responseCode && (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded" style={{
                      background: ev.responseCode < 300 ? 'rgba(74,240,160,0.15)' : ev.responseCode < 400 ? 'rgba(240,184,74,0.15)' : 'rgba(240,90,74,0.15)',
                      color: ev.responseCode < 300 ? 'var(--accent)' : ev.responseCode < 400 ? 'var(--warn)' : 'var(--danger)',
                    }}>{ev.responseCode}</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['requestHeaders', 'requestBody', 'responseHeaders', 'responseBody'].map(panel => {
                    const labels = { requestHeaders: 'Req Headers', requestBody: 'Req Body', responseHeaders: 'Res Headers', responseBody: 'Res Body' };
                    if (!ev[panel]) return null;
                    const key = `${ev.id}-${panel}`;
                    const isOpen = expandedEvidence[key];
                    return (
                      <button key={panel} onClick={() => toggleEvidencePanel(ev.id, panel)}
                        className="text-[10px] px-2 py-0.5 rounded transition font-mono"
                        style={{ border: '1px solid var(--border)', background: isOpen ? 'rgba(74,240,160,0.1)' : 'transparent', color: isOpen ? 'var(--accent)' : 'var(--muted)' }}>
                        {isOpen ? '▾' : '▸'} {labels[panel]}
                      </button>
                    );
                  })}
                  {ev.imagePath && (
                    <button onClick={() => toggleEvidencePanel(ev.id, 'image')}
                      className="text-[10px] px-2 py-0.5 rounded transition font-mono"
                      style={{ border: '1px solid var(--border)', background: expandedEvidence[`${ev.id}-image`] ? 'rgba(74,240,160,0.1)' : 'transparent', color: expandedEvidence[`${ev.id}-image`] ? 'var(--accent)' : 'var(--muted)' }}>
                      {expandedEvidence[`${ev.id}-image`] ? '▾' : '▸'} Screenshot
                    </button>
                  )}
                </div>
                {['requestHeaders', 'requestBody', 'responseHeaders', 'responseBody'].map(panel => {
                  const key = `${ev.id}-${panel}`;
                  if (!expandedEvidence[key] || !ev[panel]) return null;
                  return (
                    <div key={panel} className="mt-2">
                      <pre className="text-[11px] font-mono rounded-lg p-3 overflow-x-auto whitespace-pre-wrap max-h-64 overflow-y-auto"
                        style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>{ev[panel]}</pre>
                    </div>
                  );
                })}
                {expandedEvidence[`${ev.id}-image`] && ev.imagePath && (
                  <div className="mt-3">
                    <img src={ev.imagePath.startsWith('/') ? ev.imagePath : '/' + ev.imagePath} alt="Evidence screenshot" className="max-w-full rounded border border-gray-200 shadow-sm" />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Activity Timeline */}
      <div className="card">
        <h3 className="text-sm font-medium mb-4" style={{ color: 'var(--text)' }}>Activity ({comments.length})</h3>
        {comments.length > 0 ? (
          <div className="space-y-0 mb-4">
            {comments.map((c) => {
              const isStatus = isStatusEntry(c);
              return (
                <div key={c.id} className="flex gap-3 pb-4 relative" style={{ borderLeft: `2px solid ${isStatus ? 'var(--accent)' : 'var(--border)'}` }}>
                  {/* Timeline dot */}
                  <div className="absolute -left-[5px] top-0 w-2 h-2 rounded-full" style={{ background: isStatus ? 'var(--accent)' : 'var(--accent2)' }} />
                  <div className="pl-4 flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      {isStatus ? (
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><path d="M12 2v20M2 12h20"/></svg>
                      ) : (
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--accent2)" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                      )}
                      <span className="text-xs font-medium" style={{ color: 'var(--text)' }}>{c.user?.name}</span>
                      <Badge variant="gray">{c.user?.role?.replace(/_/g, ' ')}</Badge>
                      <span className="text-[10px]" style={{ color: 'var(--muted)' }}>{new Date(c.createdAt).toLocaleString()}</span>
                    </div>
                    {isStatus ? (
                      <div className="text-xs rounded-lg p-2.5" style={{ background: 'rgba(74,240,160,0.04)', border: '1px solid rgba(74,240,160,0.1)', color: 'var(--text)' }}>
                        {c.comment.replace(/\*\*/g, '')}
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap mt-1.5">{isStatusEntry(c) ? c.comment.split(':').slice(1).join(':').trim() : c.comment}</p>
                    )}
                    {c.imagePath && (
                      <div className="mt-3">
                        <img src={c.imagePath.startsWith('/') ? c.imagePath : '/' + c.imagePath} alt="Retest Reference" className="max-w-full rounded-lg shadow-sm border" style={{ maxHeight: '250px', borderColor: 'var(--border)' }} />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs mb-4" style={{ color: 'var(--muted)' }}>No activity yet</p>
        )}
        {canWrite() && (
          <form onSubmit={handleAddComment} className="flex gap-2" style={{ borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
            <input type="text" placeholder="Add a comment..." value={newComment} onChange={(e) => setNewComment(e.target.value)}
              className="flex-1 rounded-lg px-3 py-2 text-xs outline-none"
              style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
            <button type="submit" className="btn btn-primary btn-sm">Post</button>
          </form>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between py-1.5" style={{ borderBottom: '1px solid var(--border)' }}>
      <span style={{ color: 'var(--muted)' }}>{label}</span>
      <span style={{ color: 'var(--text)' }}>{value}</span>
    </div>
  );
}
