import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Badge from '../components/Badge';

export default function ImportFindingsPage() {
  const { hasMinRole } = useAuth();
  const fileInputRef = useRef(null);

  const [assets, setAssets] = useState([]);
  const [vaptSchedules, setVaptSchedules] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [fileError, setFileError] = useState('');
  const [parsedData, setParsedData] = useState(null);
  const [fileName, setFileName] = useState('');

  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [selectedVaptId, setSelectedVaptId] = useState('');


  const [importing, setImporting] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [draftMode, setDraftMode] = useState(false);
  const [draftFindings, setDraftFindings] = useState([]);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');

  useEffect(() => {
    api.getAssets().then(d => setAssets(d.assets || [])).catch(console.error);
    api.getVaptSchedule('status=in_progress').then(d => setVaptSchedules(d.schedule || [])).catch(() => {});
  }, []);

  if (!hasMinRole('security_engineer')) {
    return <div style={{ color: 'var(--muted)' }}>Insufficient permissions</div>;
  }

  const processFile = (file) => {
    setFileError('');
    setParsedData(null);
    setImportResult(null);
    setImportError('');
    setDraftMode(false);
    setDraftFindings([]);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target.result);
        if (!json.findings || !Array.isArray(json.findings)) {
          setFileError('Invalid format: JSON must contain a "findings" array.');
          return;
        }
        setParsedData(json);

        // Auto-match asset from first finding's request URL
        if (json.findings.length > 0 && json.findings[0].requests?.length > 0) {
          try {
            const url = new URL(json.findings[0].requests[0].url);
            api.matchAsset(url.hostname).then(d => {
              if (d.asset) setSelectedAssetId(d.asset.id);
            }).catch(() => {});
          } catch { /* ignore URL parse errors */ }
        }
      } catch {
        setFileError('Invalid JSON file. Please check the file format.');
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) processFile(file);
  };

  const handleImport = async (finalData) => {
    if (!selectedAssetId || !finalData) return;
    setImporting(true);
    setImportError('');
    setImportResult(null);
    try {
      const result = await api.importFindings({
        assetId: selectedAssetId,
        vaptScheduleId: selectedVaptId || undefined,
        data: finalData,
      });
      setImportResult(result);
      setDraftMode(false);
    } catch (err) {
      setImportError(err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleAIDraft = async () => {
    if (!parsedData) return;
    setDrafting(true);
    setImportError('');
    try {
      const result = await api.importAnalyze({ data: parsedData });
      if (result.findings) {
        // Map AI findings back to the parsedData structure for editing
        const mappedDrafts = parsedData.findings.map((f, i) => {
          const aiFinding = result.findings[i]?.vulnerability || {};
          return {
            ...f,
            name: aiFinding.name || f.name,
            severity: aiFinding.severity || f.severity,
            notes: (aiFinding.description || '') + '\n\nImpact:\n' + (aiFinding.impact || '') + '\n\nRemediation:\n' + (aiFinding.mitigation || ''),
          };
        });
        setDraftFindings(mappedDrafts);
        setDraftMode(true);
      }
    } catch (err) {
      setImportError(err.message);
    } finally {
      setDrafting(false);
    }
  };

  const updateDraftFinding = (index, field, value) => {
    const newDrafts = [...draftFindings];
    newDrafts[index][field] = value;
    setDraftFindings(newDrafts);
  };

  const severityBreakdown = parsedData ? parsedData.findings.reduce((acc, f) => {
    const sev = (f.severity || 'unknown').toLowerCase();
    const mapped = sev === 'info' ? 'low' : sev;
    acc[mapped] = (acc[mapped] || 0) + 1;
    return acc;
  }, {}) : {};

  const inputStyle = { background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' };

  return (
    <div className="max-w-3xl">
      <Link to="/vulnerabilities" className="text-xs hover:underline inline-block mb-4" style={{ color: 'var(--muted)' }}>← Back to Vulnerabilities</Link>

      <h1 className="text-xl font-semibold mb-1" style={{ color: 'var(--text)' }}>Import Findings</h1>
      <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>
        Bulk import vulnerabilities from a Burp Suite VAPT Finding Recorder JSON export.
      </p>

      {/* Drag and Drop Zone */}
      {!parsedData && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="rounded-xl p-10 text-center cursor-pointer transition-all mb-4"
          style={{
            background: dragOver ? 'rgba(74,240,160,0.05)' : 'var(--surface)',
            border: dragOver ? '2px dashed var(--accent)' : '2px dashed var(--border)',
          }}
        >
          <div className="text-4xl mb-3">📁</div>
          <p className="text-sm font-medium mb-1" style={{ color: 'var(--text)' }}>
            {dragOver ? 'Drop your file here' : 'Drag & drop a JSON file here'}
          </p>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>or click to browse — Burp VAPT Recorder JSON format</p>
          <input ref={fileInputRef} type="file" accept=".json" onChange={handleFileSelect} className="hidden" />
        </div>
      )}

      {fileError && (
        <div className="rounded-lg p-3 text-sm mb-4" style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', color: 'var(--danger)' }}>
          {fileError}
        </div>
      )}

        {/* Active Import Status */}
        {parsedData && !importResult && !draftMode && (
          <div className="animate-fade-in">
            <div className="rounded-xl p-5 mb-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between mb-4">
                <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--accent)' }}>File Preview</div>
                <button
                  onClick={() => { setParsedData(null); setFileName(''); setSelectedAssetId(''); setFileError(''); }}
                  className="text-xs px-2 py-1 rounded"
                  style={{ color: 'var(--muted)', border: '1px solid var(--border)' }}
                >
                  Remove
                </button>
              </div>

              <div className="flex items-center gap-2 mb-4 text-xs" style={{ color: 'var(--muted)' }}>
                <span>📄 {fileName}</span>
                {parsedData.tool && <span>· {parsedData.tool}</span>}
                {parsedData.version && <span>v{parsedData.version}</span>}
              </div>

              <div className="grid grid-cols-4 gap-3 mb-4">
                <div className="rounded-lg p-3 text-center" style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}>
                  <div className="text-lg font-mono font-semibold" style={{ color: 'var(--text)' }}>{parsedData.findings.length}</div>
                  <div className="text-[10px] uppercase" style={{ color: 'var(--muted)' }}>Total Findings</div>
                </div>
                {['critical', 'high', 'medium', 'low'].map(sev => (
                  <div key={sev} className="rounded-lg p-3 text-center" style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}>
                    <div className="text-lg font-mono font-semibold" style={{ color: sev === 'critical' ? 'var(--danger)' : sev === 'high' ? 'var(--warn)' : sev === 'medium' ? 'var(--accent2)' : 'var(--muted)' }}>
                      {severityBreakdown[sev] || 0}
                    </div>
                    <div className="text-[10px] uppercase" style={{ color: 'var(--muted)' }}>{sev}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-1 max-h-40 overflow-y-auto">
                {parsedData.findings.map((f, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs py-1" style={{ borderBottom: '1px solid var(--border)' }}>
                    <Badge variant={f.severity?.toLowerCase() === 'info' ? 'low' : f.severity?.toLowerCase()}>{f.severity}</Badge>
                    <span style={{ color: 'var(--text)' }}>{f.name}</span>
                    <span style={{ color: 'var(--muted)' }}>({f.requestCount || f.requests?.length || 0} requests)</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl p-5 mb-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div className="text-[10px] font-mono uppercase tracking-wider mb-4" style={{ color: 'var(--accent)' }}>Import Options</div>
              <div className="mb-4">
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>Target Asset *</label>
                <select
                  required
                  value={selectedAssetId}
                  onChange={(e) => setSelectedAssetId(e.target.value)}
                  className="w-full rounded-lg px-3 py-2.5 text-sm"
                  style={inputStyle}
                >
                  <option value="">Select asset...</option>
                  {assets.map(a => (
                    <option key={a.id} value={a.id}>{a.name} ({a.assetId})</option>
                  ))}
                </select>
              </div>
              <div className="mb-4">
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>Link to VAPT Schedule (optional)</label>
                <select
                  value={selectedVaptId}
                  onChange={(e) => setSelectedVaptId(e.target.value)}
                  className="w-full rounded-lg px-3 py-2.5 text-sm"
                  style={inputStyle}
                >
                  <option value="">No VAPT linkage</option>
                  {vaptSchedules.map(s => (
                    <option key={s.id} value={s.id}>{s.asset?.name || 'Unknown'} — {s.assignedTo?.name || 'Unassigned'} (in progress)</option>
                  ))}
                </select>
              </div>
            </div>

            {importError && (
              <div className="rounded-lg p-3 text-sm mb-4" style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', color: 'var(--danger)' }}>
                {importError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => handleImport(parsedData)}
                disabled={importing || drafting || !selectedAssetId}
                className="text-sm font-medium px-6 py-2.5 rounded-lg disabled:opacity-50 transition border"
                style={{ background: 'transparent', color: 'var(--text)', borderColor: 'var(--border)' }}
              >
                {importing ? 'Importing...' : `Import As Is`}
              </button>
              <button
                onClick={handleAIDraft}
                disabled={importing || drafting || !selectedAssetId}
                className="text-sm font-medium px-6 py-2.5 rounded-lg disabled:opacity-50 transition"
                style={{ background: 'var(--accent)', color: '#000' }}
              >
                {drafting ? 'AI is Analyzing...' : `Draft Report with AI ✦`}
              </button>
            </div>
          </div>
        )}

        {/* Draft Review Mode */}
        {draftMode && (
          <div className="animate-fade-in">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold" style={{ color: 'var(--text)' }}>AI Draft Review</h2>
              <button
                onClick={() => handleImport({ ...parsedData, findings: draftFindings })}
                disabled={importing}
                className="text-sm font-medium px-6 py-2.5 rounded-lg disabled:opacity-50 transition"
                style={{ background: 'var(--accent)', color: '#000' }}
              >
                {importing ? 'Submitting...' : 'Submit Approved Report'}
              </button>
            </div>
            <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>Please review and edit the AI-generated findings before finalizing the import.</p>
            
            <div className="space-y-4">
              {draftFindings.map((f, i) => (
                <div key={i} className="rounded-xl p-5" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-3">
                    <div className="col-span-3">
                      <label className="block text-[10px] font-mono uppercase mb-1" style={{ color: 'var(--muted)' }}>Vulnerability Name</label>
                      <input 
                        value={f.name} 
                        onChange={(e) => updateDraftFinding(i, 'name', e.target.value)}
                        className="w-full rounded-lg px-3 py-2 text-sm font-medium" 
                        style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} 
                      />
                    </div>
                    <div className="col-span-1">
                      <label className="block text-[10px] font-mono uppercase mb-1" style={{ color: 'var(--muted)' }}>Severity</label>
                      <select 
                        value={f.severity?.toUpperCase()} 
                        onChange={(e) => updateDraftFinding(i, 'severity', e.target.value)}
                        className="w-full rounded-lg px-3 py-2 text-sm" 
                        style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }}
                      >
                        <option value="CRITICAL">Critical</option>
                        <option value="HIGH">High</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="LOW">Low</option>
                        <option value="INFO">Info</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase mb-1" style={{ color: 'var(--muted)' }}>Description & Remediation</label>
                    <textarea 
                      value={f.notes} 
                      onChange={(e) => updateDraftFinding(i, 'notes', e.target.value)}
                      className="w-full rounded-lg px-3 py-2 text-sm h-32 resize-y font-mono" 
                      style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} 
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Import Results */}
      {importResult && (
        <div className="rounded-xl p-5" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div className="text-[10px] font-mono uppercase tracking-wider mb-4" style={{ color: 'var(--accent)' }}>Import Complete</div>

          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="rounded-lg p-3 text-center" style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}>
              <div className="text-2xl font-mono font-semibold" style={{ color: 'var(--accent)' }}>{importResult.imported}</div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--muted)' }}>Imported</div>
            </div>

            <div className="rounded-lg p-3 text-center" style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}>
              <div className="text-2xl font-mono font-semibold" style={{ color: importResult.errors?.length > 0 ? 'var(--danger)' : 'var(--muted)' }}>{importResult.errors?.length || 0}</div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--muted)' }}>Errors</div>
            </div>
          </div>

          {/* Imported Vulns */}
          {importResult.vulnerabilities?.length > 0 && (
            <div className="mb-4">
              <h3 className="text-xs font-medium mb-2" style={{ color: 'var(--text)' }}>Imported Vulnerabilities</h3>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {importResult.vulnerabilities.map((v, i) => (
                  <div key={i} className="flex items-center justify-between text-xs py-1" style={{ borderBottom: '1px solid var(--border)' }}>
                    <div className="flex items-center gap-2">
                      <span className="font-mono" style={{ color: 'var(--muted)' }}>{v.vulnId}</span>
                      <span style={{ color: 'var(--text)' }}>{v.title}</span>
                    </div>

                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Errors */}
          {importResult.errors?.length > 0 && (
            <div className="mb-4">
              <h3 className="text-xs font-medium mb-2" style={{ color: 'var(--danger)' }}>Errors</h3>
              <div className="space-y-1">
                {importResult.errors.map((err, i) => (
                  <div key={i} className="text-xs py-1" style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>
                    <span className="font-medium" style={{ color: 'var(--text)' }}>{err.findingName}:</span> {err.error}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-3 mt-4">
            <Link
              to="/vulnerabilities"
              className="text-sm font-medium px-4 py-2 rounded-lg inline-block"
              style={{ background: 'var(--accent)', color: '#000' }}
            >
              View Vulnerabilities
            </Link>
            <button
              onClick={() => { setParsedData(null); setFileName(''); setSelectedAssetId(''); setImportResult(null); }}
              className="text-sm px-4 py-2 rounded-lg"
              style={{ color: 'var(--muted)', border: '1px solid var(--border)' }}
            >
              Import Another
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
