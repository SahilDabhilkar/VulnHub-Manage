const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const prisma = require('../lib/prisma');
const { authenticate, requireMinRole, ROLE_LEVELS } = require('../middleware/auth');
const { logAudit } = require('../lib/audit');

const { importBurpFindings } = require('../services/importService');
const { exportForReportGenerator } = require('../services/exportService');
const { matchAssetByDomain } = require('../services/assetMatcher');
const NotificationService = require('../services/notificationService');

// Helper to check if a user can modify a vulnerability
const canEditVuln = (user, vuln) => {
  if (ROLE_LEVELS[user.role] >= ROLE_LEVELS['security_manager']) return true;
  if (user.role === 'security_engineer' && vuln.reporterId === user.id) return true;
  
  if (user.role === 'developer' && vuln.assignedTeam) {
    const assignedList = vuln.assignedTeam.split(',').map(s => s.trim().toLowerCase());
    if (assignedList.includes(user.name.toLowerCase()) || 
        (user.team && assignedList.includes(user.team.toLowerCase())) || 
        assignedList.includes(user.email.toLowerCase())) {
      return true;
    }
  }
  return false;
};

// Multer config for evidence image uploads
const uploadsDir = path.join(__dirname, '..', 'uploads', 'evidence');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname)}`),
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (req, file, cb) => {
  const allowed = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'];
  cb(null, allowed.includes(path.extname(file.originalname).toLowerCase()));
}});

const router = express.Router();

const SLA_HOURS = { critical: 168, high: 360, medium: 720, low: 1080 };

// POST /api/v1/vulnerabilities/import — Bulk import from Burp JSON
router.post('/import', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { assetId, vaptScheduleId, data } = req.body;
  if (!assetId || !data) return res.status(400).json({ error: 'Asset ID and Data required' });

  try {
    const result = await importBurpFindings({ assetId, vaptScheduleId, data, user: req.user });
    res.json(result);
  } catch (err) {
    console.error('Import error:', err);
    res.status(err.statusCode || 500).json({ error: 'Import failed', detail: err.message });
  }
});

// POST /api/v1/vulnerabilities/import-analyze — AI Draft Review for imported JSON
router.post('/import-analyze', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { data } = req.body;
  if (!data || !Array.isArray(data.findings)) return res.status(400).json({ error: 'Valid JSON with findings array required' });

  try {
    const { parseSecurityToolJSON, batchAnalyzeVulnerabilities, isAvailable } = require('../lib/bedrock');
    if (!isAvailable()) {
      return res.status(503).json({ error: 'AI Analysis is not available. Please configure AWS Bedrock.' });
    }

    // Convert raw Burp format to generic format
    const genericItems = parseSecurityToolJSON(data);
    
    // Batch analyze with Bedrock (this might take a while depending on findings length)
    const result = await batchAnalyzeVulnerabilities(genericItems);
    
    res.json(result);
  } catch (err) {
    console.error('Import analysis error:', err);
    res.status(500).json({ error: 'AI Analysis failed', detail: err.message });
  }
});

// GET /api/v1/vulnerabilities/export — Export for Report Generator
router.get('/export', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { assetId, vaptScheduleId } = req.query;

  if (!assetId) {
    return res.status(400).json({ error: 'assetId query parameter is required' });
  }

  try {
    const exportData = await exportForReportGenerator(assetId, { vaptScheduleId });
    res.json(exportData);
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ error: err.message });
  }
});

// GET /api/v1/vulnerabilities/match-asset — Auto-match asset by domain
router.get('/match-asset', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { domain } = req.query;

  if (!domain) {
    return res.status(400).json({ error: 'domain query parameter is required' });
  }

  const asset = await matchAssetByDomain(domain);
  res.json({ asset: asset || null });
});

// GET /api/v1/vulnerabilities
router.get('/', authenticate, async (req, res) => {
  const { severity, status, asset_id, search, page = 1, limit = 50 } = req.query;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const where = {};

  // Developer scoping — only see vulns for their team's assets
  if (req.user.role === 'developer' && req.user.team) {
    where.asset = { owner: { contains: req.user.team, mode: 'insensitive' } };
  }

  if (severity) where.severity = severity;
  if (status) where.status = status;
  if (asset_id) where.assetId = asset_id;
  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { vulnId: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [vulns, total] = await Promise.all([
    prisma.vulnerability.findMany({
      where,
      skip,
      take: parseInt(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        asset: { select: { id: true, assetId: true, name: true, owner: true } },
        reporter: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.vulnerability.count({ where }),
  ]);

  res.json({ vulnerabilities: vulns, total, page: parseInt(page), limit: parseInt(limit) });
});

// GET /api/v1/vulnerabilities/:id
router.get('/:id', authenticate, async (req, res) => {
  const vuln = await prisma.vulnerability.findFirst({
    where: { OR: [{ id: req.params.id }, { vulnId: req.params.id }] },
    include: {
      asset: { select: { id: true, assetId: true, name: true, owner: true, criticality: true } },
      reporter: { select: { id: true, name: true, email: true } },
      comments: {
        orderBy: { createdAt: 'asc' },
        include: { user: { select: { id: true, name: true, role: true } } },
      },
    },
  });

  if (!vuln) return res.status(404).json({ error: 'Vulnerability not found' });
  res.json({ vulnerability: vuln });
});

// POST /api/v1/vulnerabilities
router.post('/', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { title, description, assetId, severity, stepsToReproduce, impact, cvssScore, cweId, owaspCategory, remediation, assignedTeam } = req.body;

  if (!title || !description || !assetId || !severity || !stepsToReproduce || !impact) {
    return res.status(400).json({ error: 'title, description, assetId, severity, stepsToReproduce, and impact are required' });
  }

  // Validate asset
  const asset = await prisma.asset.findFirst({
    where: { OR: [{ id: assetId }, { assetId: assetId }] },
  });
  if (!asset) return res.status(400).json({ error: 'Asset not found' });

  // Generate vuln ID
  const year = new Date().getFullYear();
  const lastVuln = await prisma.vulnerability.findFirst({
    where: { vulnId: { startsWith: `VULN-${year}-` } },
    orderBy: { vulnId: 'desc' },
  });
  let nextNum = 1;
  if (lastVuln) {
    const match = lastVuln.vulnId.match(/VULN-\d+-(\d+)/);
    if (match) nextNum = parseInt(match[1]) + 1;
  }
  const vulnId = `VULN-${year}-${String(nextNum).padStart(4, '0')}`;

  // SLA deadline
  const slaHours = SLA_HOURS[severity] || 720;
  const slaDeadline = new Date(Date.now() + slaHours * 60 * 60 * 1000);


  const vuln = await prisma.vulnerability.create({
    data: {
      vulnId,
      title,
      description,
      assetId: asset.id,
      severity,
      cvssScore: cvssScore || null,
      cweId: cweId || null,
      owaspCategory: owaspCategory || null,
      stepsToReproduce,
      impact,
      remediation: remediation || null,
      reporterId: req.user.id,
      assignedTeam: assignedTeam || null,

      slaDeadline,
    },
    include: {
      asset: { select: { id: true, assetId: true, name: true } },
      reporter: { select: { id: true, name: true } },
    },
  });

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'vuln.created', resource: 'vulnerability', resourceId: vuln.id,
    details: { vulnId, severity, assetName: asset.name },
  });

  res.status(201).json({ vulnerability: vuln });
});

// PATCH /api/v1/vulnerabilities/:id — Edit vulnerability details
router.patch('/:id', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { title, description, severity, stepsToReproduce, impact, remediation, cvssScore, cweId, owaspCategory, assignedTeam } = req.body;

  const vuln = await prisma.vulnerability.findFirst({
    where: { OR: [{ id: req.params.id }, { vulnId: req.params.id }] },
  });
  if (!vuln) return res.status(404).json({ error: 'Vulnerability not found' });
  if (!canEditVuln(req.user, vuln)) return res.status(403).json({ error: 'You do not have permission to modify this vulnerability' });

  // Build update data — only include fields that were explicitly provided
  const data = {};
  if (title !== undefined) data.title = title;
  if (description !== undefined) data.description = description;
  if (severity !== undefined) {
    data.severity = severity;
    // Recalculate SLA if severity changed
    const SLA_HOURS_MAP = { critical: 168, high: 360, medium: 720, low: 1080 };
    data.slaDeadline = new Date(vuln.createdAt.getTime() + (SLA_HOURS_MAP[severity] || 720) * 60 * 60 * 1000);
  }
  if (stepsToReproduce !== undefined) data.stepsToReproduce = stepsToReproduce;
  if (impact !== undefined) data.impact = impact;
  if (remediation !== undefined) data.remediation = remediation;
  if (cvssScore !== undefined) data.cvssScore = cvssScore;
  if (cweId !== undefined) data.cweId = cweId;
  if (owaspCategory !== undefined) data.owaspCategory = owaspCategory;
  if (assignedTeam !== undefined) data.assignedTeam = assignedTeam;

  if (Object.keys(data).length === 0) {
    return res.status(400).json({ error: 'No fields to update' });
  }

  // Log which fields were changed
  const changedFields = Object.keys(data).join(', ');
  await prisma.vulnComment.create({
    data: {
      vulnId: vuln.id,
      userId: req.user.id,
      comment: `✏️ Edited: ${changedFields}`,
    },
  });

  const updated = await prisma.vulnerability.update({
    where: { id: vuln.id },
    data,
    include: {
      asset: { select: { id: true, assetId: true, name: true, owner: true, criticality: true } },
      reporter: { select: { id: true, name: true, email: true } },
      comments: {
        orderBy: { createdAt: 'asc' },
        include: { user: { select: { id: true, name: true, role: true } } },
      },
    },
  });

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'vuln.updated', resource: 'vulnerability', resourceId: vuln.id,
    details: { vulnId: vuln.vulnId, changedFields, changes: data },
  });
  if (data.assignedTeam && data.assignedTeam !== vuln.assignedTeam) {
    NotificationService.notifyVulnerabilityEvent('assigned', updated, req.user);
  }

  res.json({ vulnerability: updated });
});

// PATCH /api/v1/vulnerabilities/:id/status
router.patch('/:id/status', authenticate, requireMinRole('developer'), upload.single('image'), async (req, res) => {
  const { status, reason } = req.body;
  if (!status) return res.status(400).json({ error: 'status is required' });
  if (!reason || !reason.trim()) return res.status(400).json({ error: 'reason is required when changing status' });

  const closingStatuses = ['closed', 'wont_fix', 'false_positive'];
  if (closingStatuses.includes(status) && ROLE_LEVELS[req.user.role] < ROLE_LEVELS['security_engineer']) {
    return res.status(403).json({ error: 'Only security engineers or above can close vulnerabilities' });
  }

  const vuln = await prisma.vulnerability.findFirst({
    where: { OR: [{ id: req.params.id }, { vulnId: req.params.id }] },
  });
  if (!vuln) return res.status(404).json({ error: 'Vulnerability not found' });
  if (!canEditVuln(req.user, vuln)) return res.status(403).json({ error: 'You do not have permission to change the status of this vulnerability' });

  const oldStatus = vuln.status;
  const data = { status };
  if (['closed'].includes(status)) data.resolvedAt = new Date();

  const updated = await prisma.vulnerability.update({ where: { id: vuln.id }, data });

  // Auto-create a comment with the status change reason and optional image
  const imagePath = req.file ? `/uploads/evidence/${req.file.filename}` : null;
  const statusComment = `⚡ Status changed from **${oldStatus.replace(/_/g, ' ')}** → **${status.replace(/_/g, ' ')}**: ${reason.trim()}`;
  
  const autoComment = await prisma.vulnComment.create({
    data: { vulnId: vuln.id, userId: req.user.id, comment: statusComment, imagePath },
    include: { user: { select: { id: true, name: true, role: true } } },
  });



  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'vuln.status_changed', resource: 'vulnerability', resourceId: vuln.id,
    details: { vulnId: vuln.vulnId, from: oldStatus, to: status, reason: reason.trim() },
  });

  NotificationService.notifyVulnerabilityEvent('status_changed', updated, req.user);

  res.json({ vulnerability: updated, comment: autoComment });
});

// GET /api/v1/vulnerabilities/:id/evidence
router.get('/:id/evidence', authenticate, async (req, res) => {
  const vuln = await prisma.vulnerability.findFirst({
    where: { OR: [{ id: req.params.id }, { vulnId: req.params.id }] },
  });
  if (!vuln) return res.status(404).json({ error: 'Vulnerability not found' });

  const evidence = await prisma.vulnEvidence.findMany({
    where: { vulnId: vuln.id },
    orderBy: { timestamp: 'asc' },
  });

  res.json({ evidence });
});

// POST /api/v1/vulnerabilities/:id/comments
router.post('/:id/comments', authenticate, requireMinRole('developer'), async (req, res) => {
  const { comment } = req.body;
  if (!comment) return res.status(400).json({ error: 'comment is required' });

  const vuln = await prisma.vulnerability.findFirst({
    where: { OR: [{ id: req.params.id }, { vulnId: req.params.id }] },
  });
  if (!vuln) return res.status(404).json({ error: 'Vulnerability not found' });
  if (!canEditVuln(req.user, vuln)) return res.status(403).json({ error: 'You do not have permission to comment on this vulnerability' });

  const created = await prisma.vulnComment.create({
    data: { vulnId: vuln.id, userId: req.user.id, comment },
    include: { user: { select: { id: true, name: true, role: true } } },
  });



  NotificationService.notifyVulnerabilityEvent('comment_added', vuln, req.user);

  res.status(201).json({ comment: created });
});

// POST /api/v1/vulnerabilities/:id/ai-analyze — Run AI analysis on a vulnerability
router.post('/:id/ai-analyze', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const bedrock = require('../lib/bedrock');
  if (!bedrock.isAvailable()) {
    return res.status(503).json({ error: 'AI analysis unavailable — AWS Bedrock SDK not installed' });
  }

  const vuln = await prisma.vulnerability.findFirst({
    where: { OR: [{ id: req.params.id }, { vulnId: req.params.id }] },
    include: { evidence: true, asset: true },
  });
  if (!vuln) return res.status(404).json({ error: 'Vulnerability not found' });

  try {
    const vulnData = {
      name: vuln.title,
      url: vuln.evidence?.[0]?.url || vuln.asset?.domain || '',
      method: vuln.evidence?.[0]?.method || '',
      request: vuln.evidence?.[0]?.requestHeaders || '',
      response: vuln.evidence?.[0]?.responseHeaders || '',
      issueBackground: vuln.description,
      severity: vuln.severity,
    };

    const analysis = await bedrock.analyzeVulnerability(vulnData);

    // Enrich the vulnerability with AI analysis
    const updated = await prisma.vulnerability.update({
      where: { id: vuln.id },
      data: {
        description: analysis.vulnerability.description || vuln.description,
        impact: analysis.vulnerability.impact || vuln.impact,
        remediation: analysis.vulnerability.mitigation || vuln.remediation,
        cvssScore: analysis.vulnerability.cvssScore || vuln.cvssScore,
      },
    });

    // Auto-comment about AI analysis
    await prisma.vulnComment.create({
      data: {
        vulnId: vuln.id,
        userId: req.user.id,
        comment: `🤖 AI Analysis completed (confidence: ${analysis.confidence}%). Severity: ${analysis.vulnerability.severity}, CVSS: ${analysis.vulnerability.cvssScore}`,
      },
    });

    await logAudit({
      userId: req.user.id, userEmail: req.user.email,
      action: 'vuln.ai_analyzed', resource: 'vulnerability', resourceId: vuln.id,
      details: { vulnId: vuln.vulnId, confidence: analysis.confidence, severity: analysis.vulnerability.severity },
    });

    res.json({ vulnerability: updated, analysis });
  } catch (err) {
    res.status(500).json({ error: `AI analysis failed: ${err.message}` });
  }
});

// ─── Evidence Management ─────────────────────────────────

// POST /api/v1/vulnerabilities/:id/evidence — Add evidence
router.post('/:id/evidence', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { method, url, host, port, protocol, requestHeaders, requestBody, responseHeaders, responseBody, responseCode } = req.body;
  const vuln = await prisma.vulnerability.findFirst({ where: { OR: [{ id: req.params.id }, { vulnId: req.params.id }] } });
  if (!vuln) return res.status(404).json({ error: 'Vulnerability not found' });
  if (!method || !url) return res.status(400).json({ error: 'method and url are required' });

  const evidence = await prisma.vulnEvidence.create({
    data: { vulnId: vuln.id, method, url, host, port: port ? parseInt(port) : null, protocol, requestHeaders, requestBody, responseHeaders, responseBody, responseCode: responseCode ? parseInt(responseCode) : null },
  });
  res.status(201).json({ evidence });
});

// PATCH /api/v1/vulnerabilities/:id/evidence/:evidenceId — Edit evidence
router.patch('/:id/evidence/:evidenceId', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { method, url, host, requestHeaders, requestBody, responseHeaders, responseBody, responseCode } = req.body;
  const evidence = await prisma.vulnEvidence.findUnique({ where: { id: req.params.evidenceId } });
  if (!evidence) return res.status(404).json({ error: 'Evidence not found' });

  const data = {};
  if (method !== undefined) data.method = method;
  if (url !== undefined) data.url = url;
  if (host !== undefined) data.host = host;
  if (requestHeaders !== undefined) data.requestHeaders = requestHeaders;
  if (requestBody !== undefined) data.requestBody = requestBody;
  if (responseHeaders !== undefined) data.responseHeaders = responseHeaders;
  if (responseBody !== undefined) data.responseBody = responseBody;
  if (responseCode !== undefined) data.responseCode = parseInt(responseCode) || null;

  const updated = await prisma.vulnEvidence.update({ where: { id: req.params.evidenceId }, data });
  res.json({ evidence: updated });
});

// DELETE /api/v1/vulnerabilities/:id/evidence/:evidenceId — Delete evidence
router.delete('/:id/evidence/:evidenceId', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const evidence = await prisma.vulnEvidence.findUnique({ where: { id: req.params.evidenceId } });
  if (!evidence) return res.status(404).json({ error: 'Evidence not found' });
  // Delete image file if exists
  if (evidence.imagePath) {
    const filePath = path.join(__dirname, '..', evidence.imagePath);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
  await prisma.vulnEvidence.delete({ where: { id: req.params.evidenceId } });
  res.json({ success: true });
});

// POST /api/v1/vulnerabilities/:id/evidence/:evidenceId/upload-image — Upload evidence screenshot
router.post('/:id/evidence/:evidenceId/upload-image', authenticate, requireMinRole('security_engineer'), upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image file uploaded or invalid format (png, jpg, gif, webp)' });
  const evidence = await prisma.vulnEvidence.findUnique({ where: { id: req.params.evidenceId } });
  if (!evidence) { fs.unlinkSync(req.file.path); return res.status(404).json({ error: 'Evidence not found' }); }

  // Delete old image if exists
  if (evidence.imagePath) {
    const oldPath = path.join(__dirname, '..', evidence.imagePath);
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }

  const imagePath = `uploads/evidence/${req.file.filename}`;
  const updated = await prisma.vulnEvidence.update({ where: { id: req.params.evidenceId }, data: { imagePath } });
  res.json({ evidence: updated, imageUrl: `/${imagePath}` });
});

// POST /api/v1/vulnerabilities/:id/evidence/add-with-image — Add evidence with image in one request
router.post('/:id/evidence/add-with-image', authenticate, requireMinRole('security_engineer'), upload.single('image'), async (req, res) => {
  const vuln = await prisma.vulnerability.findFirst({ where: { OR: [{ id: req.params.id }, { vulnId: req.params.id }] } });
  if (!vuln) { if (req.file) fs.unlinkSync(req.file.path); return res.status(404).json({ error: 'Vulnerability not found' }); }

  const { method, url, host, requestHeaders, requestBody, responseHeaders, responseBody, responseCode } = req.body;
  const imagePath = req.file ? `uploads/evidence/${req.file.filename}` : null;

  const evidence = await prisma.vulnEvidence.create({
    data: { vulnId: vuln.id, method: method || 'GET', url: url || 'screenshot', host, requestHeaders, requestBody, responseHeaders, responseBody, responseCode: responseCode ? parseInt(responseCode) : null, imagePath },
  });
  res.status(201).json({ evidence });
});

module.exports = router;
