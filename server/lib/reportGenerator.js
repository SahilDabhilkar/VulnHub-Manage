/**
 * VAPT Report HTML Generator
 * Ported from vapt-report-generator-main/lib/template-html-generator.ts
 *
 * Generates self-contained HTML VAPT reports from vulnerability data.
 */

function escapeHtml(text) {
  if (!text) return '';
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getSeverityColors(severity) {
  const map = {
    CRITICAL: { bg: '#fee2e2', text: '#b91c1c', border: '#fca5a5' },
    HIGH: { bg: '#ffedd5', text: '#c2410c', border: '#fdba74' },
    MEDIUM: { bg: '#fef3c7', text: '#b45309', border: '#fcd34d' },
    LOW: { bg: '#dcfce7', text: '#15803d', border: '#86efac' },
    INFO: { bg: '#e0e7ff', text: '#4338ca', border: '#a5b4fc' },
  };
  return map[(severity || '').toUpperCase()] || { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' };
}

function getSeverityStyle(severity) {
  const colors = getSeverityColors(severity);
  return `background-color:${colors.bg};color:${colors.text};border:1px solid ${colors.border};`;
}

function countBySeverity(findings, severity) {
  return findings.filter(f => (f.severity || '').toUpperCase() === severity).length;
}

function getHighestSeverity(findings) {
  for (const s of ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']) {
    if (findings.some(f => (f.severity || '').toUpperCase() === s)) return s;
  }
  return 'INFO';
}

/**
 * Generate a complete HTML VAPT report
 */
function generateReportHTML({ 
  title, domain, testerName, testDate, findings = [], 
  companyName = 'VulnHub', 
  reportSubtitle = 'Internal VAPT Report 2026-27',
  logoUrl = '' 
}) {
  const encodeLocalImage = (imgPath) => {
    if (!imgPath) return '';
    let normalizedPath = imgPath;
    if (normalizedPath.startsWith('uploads/')) normalizedPath = '/' + normalizedPath;
    if (!normalizedPath.startsWith('/uploads/')) return imgPath; // already absolute or external
    const fs = require('fs');
    const path = require('path');
    try {
      const filePath = path.join(__dirname, '..', imgPath);
      if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath).toLowerCase().substring(1) || 'png';
        const base64 = fs.readFileSync(filePath, 'base64');
        return `data:image/${ext};base64,${base64}`;
      }
    } catch (err) {
      console.error('Failed to encode image:', err);
    }
    return '';
  };

  const getLogoHTML = () => {
    const finalLogoUrl = encodeLocalImage(logoUrl);
    if (finalLogoUrl) return `<img src="${escapeHtml(finalLogoUrl)}" alt="Logo" style="max-height:100px;margin-bottom:30px;display:block;" />`;
    return `<div style="font-size:38px;font-weight:900;color:#0f172a;margin-bottom:30px;letter-spacing:-1px;">${escapeHtml(companyName)}</div>`;
  };

  const highestSev = getHighestSeverity(findings);
  const highestSevColors = getSeverityColors(highestSev);

  // --- PAGE 1: COVER ---
  const coverPage = `
    <div style="height:100vh;display:flex;flex-direction:column;justify-content:center;position:relative;">
      <div style="position:absolute;left:-40px;top:0;bottom:0;width:20px;background:#0f172a;"></div>
      <div style="padding-left:40px;">
        ${getLogoHTML()}
        <h1 style="font-size:48px;color:#0f172a;margin-top:0;margin-bottom:10px;font-weight:800;line-height:1.1;">${escapeHtml(companyName)}</h1>
        <h2 style="font-size:22px;color:#64748b;margin-bottom:15px;font-weight:600;text-transform:uppercase;letter-spacing:1px;">${escapeHtml(reportSubtitle)}</h2>
        <div style="width:60px;height:6px;background:#3b82f6;margin-bottom:50px;"></div>
        
        <table style="text-align:left;font-size:16px;border-collapse:collapse;width:80%;max-width:600px;">
          <tr>
            <td style="padding:15px 0;border-bottom:1px solid #e2e8f0;color:#64748b;width:30%;font-weight:600;text-transform:uppercase;font-size:12px;letter-spacing:1px;">Report ID</td>
            <td style="padding:15px 0;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;font-size:18px;">RPT-${Date.now().toString().slice(-6)}</td>
          </tr>
          <tr>
            <td style="padding:15px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;text-transform:uppercase;font-size:12px;letter-spacing:1px;">Title</td>
            <td style="padding:15px 0;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;font-size:18px;">${escapeHtml(title)}</td>
          </tr>
          <tr>
            <td style="padding:15px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;text-transform:uppercase;font-size:12px;letter-spacing:1px;">Domain</td>
            <td style="padding:15px 0;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;font-size:18px;">${escapeHtml(domain)}</td>
          </tr>
          <tr>
            <td style="padding:15px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;text-transform:uppercase;font-size:12px;letter-spacing:1px;">Severity</td>
            <td style="padding:15px 0;border-bottom:1px solid #e2e8f0;">
              <span style="padding:6px 12px;border-radius:6px;font-size:13px;font-weight:bold;${getSeverityStyle(highestSev)}">${highestSev}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:15px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;text-transform:uppercase;font-size:12px;letter-spacing:1px;">Date</td>
            <td style="padding:15px 0;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;font-size:18px;">${escapeHtml(testDate)}</td>
          </tr>
        </table>
      </div>
    </div>
  `;

  // --- PAGE 2: INDEX ---
  const indexPage = `
    <div style="page-break-before:always;padding-top:40px;">
      <h2 style="color:#0f172a;font-size:32px;border-bottom:3px solid #e2e8f0;padding-bottom:15px;margin-bottom:30px;font-weight:800;">Table of Contents</h2>
      <ul style="list-style:none;padding:0;font-size:18px;line-height:2.8;font-weight:500;">
        <li style="border-bottom:1px dashed #cbd5e1;display:flex;justify-content:space-between;"><span style="color:#334155;">1. Cover Page</span></li>
        <li style="border-bottom:1px dashed #cbd5e1;display:flex;justify-content:space-between;"><span style="color:#334155;">2. Table of Contents</span></li>
        <li style="border-bottom:1px dashed #cbd5e1;display:flex;justify-content:space-between;"><span style="color:#334155;">3. Summary of Findings</span></li>
        <li style="border-bottom:1px dashed #cbd5e1;display:flex;justify-content:space-between;"><span style="color:#334155;">4. Methodology & SLA</span></li>
        <li style="border-bottom:1px dashed #cbd5e1;display:flex;justify-content:space-between;"><span style="color:#334155;">5. Technical Detail</span></li>
        ${findings.map((f, i) => `
        <li style="border-bottom:1px dashed #cbd5e1;display:flex;justify-content:space-between;padding-left:20px;font-size:16px;">
          <a href="#vuln-${i}" style="color:#475569;text-decoration:none;">5.${i + 1} ${escapeHtml(f.name)}</a>
        </li>`).join('')}
      </ul>
    </div>
  `;

  // --- PAGE 3: SUMMARY ---
  const summaryRows = findings.map((f, i) => `
    <tr>
      <td style="padding:15px;border-bottom:1px solid #e2e8f0;text-align:center;color:#64748b;font-weight:600;">${i + 1}</td>
      <td style="padding:15px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#1e293b;">${escapeHtml(f.name)}</td>
      <td style="padding:15px;border-bottom:1px solid #e2e8f0;text-align:center;">
        <span style="padding:6px 12px;border-radius:6px;font-size:12px;font-weight:bold;${getSeverityStyle(f.severity)}">${escapeHtml(f.severity)}</span>
      </td>
    </tr>
  `).join('');

  const summaryPage = `
    <div style="page-break-before:always;padding-top:40px;">
      <h2 style="color:#0f172a;font-size:32px;border-bottom:3px solid #e2e8f0;padding-bottom:15px;margin-bottom:30px;font-weight:800;">Summary of Findings</h2>
      <table style="width:100%;border-collapse:collapse;margin-bottom:30px;font-size:14px;box-shadow:0 1px 3px rgba(0,0,0,0.1);border-radius:8px;overflow:hidden;">
        <thead>
          <tr style="background:#0f172a;color:#ffffff;">
            <th style="padding:15px;text-align:center;width:10%;font-weight:600;text-transform:uppercase;font-size:12px;letter-spacing:1px;">SR No</th>
            <th style="padding:15px;text-align:left;font-weight:600;text-transform:uppercase;font-size:12px;letter-spacing:1px;">Vulnerability Found</th>
            <th style="padding:15px;text-align:center;width:20%;font-weight:600;text-transform:uppercase;font-size:12px;letter-spacing:1px;">Severity</th>
          </tr>
        </thead>
        <tbody style="background:#ffffff;">
          ${summaryRows || '<tr><td colspan="3" style="padding:30px;text-align:center;color:#64748b;font-style:italic;">No vulnerabilities found during this assessment.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;

  // --- PAGE 4: METHODOLOGY ---
  const methodologyPage = `
    <div style="page-break-before:always;padding-top:40px;">
      <h2 style="color:#0f172a;font-size:32px;border-bottom:3px solid #e2e8f0;padding-bottom:15px;margin-bottom:30px;font-weight:800;">Methodology & SLA</h2>
      
      <div style="text-align:center;margin-bottom:30px;">
        <img src="https://owasp.org/assets/images/logo.png" alt="OWASP Logo" style="height:60px;" />
      </div>
      <div style="background:#f8fafc;border-left:4px solid #3b82f6;padding:20px;border-radius:0 8px 8px 0;margin-bottom:30px;">
        <p style="margin-top:0;line-height:1.8;color:#334155;">The OWASP Testing Guide (https://www.owasp.org) was used as a baseline methodology to follow for the testing. A blended approach was employed to identify application vulnerabilities through manual and automated dynamic testing.</p>
        <p style="line-height:1.8;color:#334155;">Communications between the client and server were inspected for each request using a local proxy. This "man-in-the-middle" position allows all traffic to be inspected and modified both to and from the server. No denial-of-service testing was performed during the assessment.</p>
        <p style="margin-bottom:0;line-height:1.8;color:#334155;">Premier commercial and open-source toolsets are used including Burp Suite Professional Edition, Metasploit, OWASP ZAP, and Sonar Cube. The effort is focused on quality identification of vulnerabilities and ensuring a comprehensive approach to detection.</p>
      </div>
      
      <h3 style="color:#0f172a;font-size:22px;margin-bottom:20px;font-weight:700;">Service Level Agreement (SLA)</h3>
      <p style="line-height:1.6;margin-bottom:20px;color:#334155;">The SLA for resolving vulnerabilities according to severity is defined as follows:</p>
      <table style="width:100%;border-collapse:collapse;margin-bottom:30px;font-size:14px;box-shadow:0 1px 3px rgba(0,0,0,0.1);border-radius:8px;overflow:hidden;">
        <thead>
          <tr style="background:#0f172a;color:#ffffff;">
            <th style="padding:15px;text-align:center;width:15%;font-weight:600;text-transform:uppercase;font-size:12px;letter-spacing:1px;">Sr. No.</th>
            <th style="padding:15px;text-align:left;font-weight:600;text-transform:uppercase;font-size:12px;letter-spacing:1px;">Vulnerability Severity</th>
            <th style="padding:15px;text-align:center;width:30%;font-weight:600;text-transform:uppercase;font-size:12px;letter-spacing:1px;">Closure Timelines</th>
          </tr>
        </thead>
        <tbody style="background:#ffffff;">
          <tr>
            <td style="padding:15px;border-bottom:1px solid #e2e8f0;text-align:center;color:#64748b;font-weight:600;">1</td>
            <td style="padding:15px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#b91c1c;">Critical</td>
            <td style="padding:15px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:600;color:#1e293b;">7 Days</td>
          </tr>
          <tr>
            <td style="padding:15px;border-bottom:1px solid #e2e8f0;text-align:center;color:#64748b;font-weight:600;">2</td>
            <td style="padding:15px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#c2410c;">High</td>
            <td style="padding:15px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:600;color:#1e293b;">15 Days</td>
          </tr>
          <tr>
            <td style="padding:15px;border-bottom:1px solid #e2e8f0;text-align:center;color:#64748b;font-weight:600;">3</td>
            <td style="padding:15px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#b45309;">Medium</td>
            <td style="padding:15px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:600;color:#1e293b;">30 Days</td>
          </tr>
          <tr>
            <td style="padding:15px;text-align:center;color:#64748b;font-weight:600;">4</td>
            <td style="padding:15px;font-weight:700;color:#15803d;">Low</td>
            <td style="padding:15px;text-align:center;font-weight:600;color:#1e293b;">45 Days</td>
          </tr>
        </tbody>
      </table>
    </div>
  `;

  // --- PAGE 5: TECHNICAL DETAILS ---
  const techDetailsHTML = findings.map((f, i) => {
    const isClosed = f.status === 'closed' || f.status === 'resolved';
    const statusColor = isClosed ? '#15803d' : '#b91c1c';
    
    return `
    <div id="vuln-${i}" style="margin-bottom:40px;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;background:#ffffff;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05);">
      <div style="background:#f8fafc;border-bottom:1px solid #e2e8f0;padding:20px 25px;display:flex;justify-content:space-between;align-items:center;">
        <h3 style="font-size:20px;color:#0f172a;margin:0;font-weight:700;">${i + 1}. ${escapeHtml(f.name)}</h3>
        <span style="font-size:12px;padding:6px 12px;border-radius:6px;${getSeverityStyle(f.severity)}">${escapeHtml(f.severity)}</span>
      </div>
      
      <div style="padding:25px;">
        <table style="width:100%;border-collapse:collapse;margin-bottom:25px;font-size:14px;">
          <tr>
            <td style="padding:12px 15px;background:#f8fafc;border:1px solid #e2e8f0;color:#64748b;width:25%;font-weight:600;text-transform:uppercase;font-size:11px;letter-spacing:1px;">Status</td>
            <td style="padding:12px 15px;border:1px solid #e2e8f0;font-weight:700;color:${statusColor};width:25%;">${escapeHtml((f.status || 'open').toUpperCase())}</td>
            <td style="padding:12px 15px;background:#f8fafc;border:1px solid #e2e8f0;color:#64748b;width:25%;font-weight:600;text-transform:uppercase;font-size:11px;letter-spacing:1px;">Reported Date</td>
            <td style="padding:12px 15px;border:1px solid #e2e8f0;font-weight:600;color:#1e293b;width:25%;">${escapeHtml(f.reportedDate || testDate)}</td>
          </tr>
          <tr>
            <td style="padding:12px 15px;background:#f8fafc;border:1px solid #e2e8f0;color:#64748b;font-weight:600;text-transform:uppercase;font-size:11px;letter-spacing:1px;">Reported By</td>
            <td style="padding:12px 15px;border:1px solid #e2e8f0;font-weight:600;color:#1e293b;">${escapeHtml(f.reportedBy || testerName || 'N/A')}</td>
            <td style="padding:12px 15px;background:#f8fafc;border:1px solid #e2e8f0;color:#64748b;font-weight:600;text-transform:uppercase;font-size:11px;letter-spacing:1px;">CVSS / CWE</td>
            <td style="padding:12px 15px;border:1px solid #e2e8f0;font-weight:600;color:#1e293b;">${f.cvssScore || '-'} / ${escapeHtml(f.cweId || '-')}</td>
          </tr>
        </table>
        
        <div style="margin-bottom:20px;">
          <h4 style="font-size:12px;color:#64748b;margin-bottom:8px;text-transform:uppercase;letter-spacing:1px;font-weight:700;">Description</h4>
          <div style="background:#ffffff;border-left:4px solid #64748b;padding:10px 15px;line-height:1.6;color:#334155;font-size:14px;">${escapeHtml(f.description || 'No description provided.')}</div>
        </div>
        
        <div style="margin-bottom:20px;">
          <h4 style="font-size:12px;color:#64748b;margin-bottom:8px;text-transform:uppercase;letter-spacing:1px;font-weight:700;">Impact</h4>
          <div style="background:#ffffff;border-left:4px solid #dc2626;padding:10px 15px;line-height:1.6;color:#334155;font-size:14px;">${escapeHtml(f.impact || 'Impact assessment pending.')}</div>
        </div>
        
        <div>
          <h4 style="font-size:12px;color:#64748b;margin-bottom:8px;text-transform:uppercase;letter-spacing:1px;font-weight:700;">Remediation</h4>
          <div style="background:#ffffff;border-left:4px solid #16a34a;padding:10px 15px;line-height:1.6;color:#334155;font-size:14px;">${escapeHtml(f.remediation || 'Remediation steps to be defined.')}</div>
        </div>

        ${f.evidence && f.evidence.length > 0 ? `
        <div style="margin-top:30px;">
          <h4 style="font-size:14px;color:#0f172a;margin-bottom:15px;text-transform:uppercase;letter-spacing:1px;font-weight:800;border-bottom:1px solid #e2e8f0;padding-bottom:5px;">Evidence & Proof of Concept</h4>
          ${f.evidence.map((ev, idx) => `
            <div style="margin-bottom:20px;padding:15px;border:1px dashed #cbd5e1;border-radius:8px;background:#f8fafc;page-break-inside:avoid;">
              <div style="font-weight:700;font-size:12px;color:#475569;margin-bottom:10px;text-transform:uppercase;">Evidence #${idx + 1}</div>
              ${ev.method === 'IMAGE' ? `
                <div style="font-size:14px;color:#334155;margin-bottom:10px;line-height:1.5;">${escapeHtml(ev.requestBody || ev.url || '')}</div>
              ` : `
                <div style="font-family:monospace;font-size:12px;color:#0f172a;margin-bottom:10px;">
                  <span style="font-weight:bold;">${escapeHtml(ev.method)}</span> ${escapeHtml(ev.url)}
                </div>
                ${ev.requestBody ? `<div style="background:#0f172a;color:#f8fafc;padding:10px;border-radius:6px;font-family:monospace;font-size:11px;margin-bottom:10px;white-space:pre-wrap;">${escapeHtml(ev.requestBody)}</div>` : ''}
                ${ev.responseBody ? `<div style="background:#f1f5f9;color:#334155;border:1px solid #e2e8f0;padding:10px;border-radius:6px;font-family:monospace;font-size:11px;margin-bottom:10px;white-space:pre-wrap;max-height:200px;overflow:hidden;">${escapeHtml(ev.responseBody)}</div>` : ''}
              `}
              ${ev.imagePath ? `<div style="text-align:center;margin-top:15px;"><img src="${escapeHtml(encodeLocalImage(ev.imagePath))}" style="max-width:100%;max-height:400px;border:1px solid #cbd5e1;border-radius:6px;box-shadow:0 1px 3px rgba(0,0,0,0.1);" /></div>` : ''}
            </div>
          `).join('')}
        </div>
        ` : ''}

        ${f.comments && f.comments.filter(c => c.imagePath).length > 0 ? `
        <div style="margin-top:30px;">
          <h4 style="font-size:14px;color:#0f172a;margin-bottom:15px;text-transform:uppercase;letter-spacing:1px;font-weight:800;border-bottom:1px solid #e2e8f0;padding-bottom:5px;">Retest Reference / Resolution</h4>
          ${f.comments.filter(c => c.imagePath).map(c => `
            <div style="margin-bottom:20px;padding:15px;border:1px solid #bbf7d0;border-radius:8px;background:#f0fdf4;page-break-inside:avoid;">
              <div style="font-size:14px;color:#166534;margin-bottom:15px;line-height:1.5;">${escapeHtml((c.comment.startsWith('⚡ Status changed') ? c.comment.split(':').slice(1).join(':').trim() : c.comment).replace(/\*\*/g, ''))}</div>
              <div style="text-align:center;"><img src="${escapeHtml(encodeLocalImage(c.imagePath))}" style="max-width:100%;max-height:400px;border:1px solid #86efac;border-radius:6px;box-shadow:0 1px 3px rgba(0,0,0,0.1);" /></div>
            </div>
          `).join('')}
        </div>
        ` : ''}
      </div>
    </div>
  `}).join('');

  const techDetailsPage = `
    <div style="page-break-before:always;padding-top:40px;">
      <h2 style="color:#0f172a;font-size:32px;border-bottom:3px solid #e2e8f0;padding-bottom:15px;margin-bottom:30px;font-weight:800;">Technical Detail</h2>
      ${techDetailsHTML || '<p style="color:#64748b;">No findings to display.</p>'}
    </div>
  `;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(title || 'VAPT Report')}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Inter', sans-serif; margin: 0; padding: 0; color: #334155; background: #ffffff; }
    .container { max-width: 900px; margin: 0 auto; padding: 0 40px; }
    @media print { body { -webkit-print-color-adjust: exact; } .container { padding: 0; } }
  </style>
</head>
<body>
  <div class="container">
    ${coverPage}
    ${indexPage}
    ${summaryPage}
    ${methodologyPage}
    ${techDetailsPage}
  </div>
</body>
</html>`;
}

module.exports = { generateReportHTML };
