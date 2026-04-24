const express = require('express');
const prisma = require('../lib/prisma');
const { authenticate, requireMinRole } = require('../middleware/auth');
const { logAudit } = require('../lib/audit');
const { uploadReport } = require('../lib/aws');

const router = express.Router();

// GET /api/v1/reports
router.get('/', authenticate, async (req, res) => {
  const { report_type, asset_id, page = 1, limit = 20 } = req.query;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const where = {};
  if (report_type) where.reportType = report_type;
  if (asset_id) where.assetId = asset_id;

  const [reports, total] = await Promise.all([
    prisma.report.findMany({
      where,
      skip,
      take: parseInt(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        asset: { select: { id: true, assetId: true, name: true } },
        generatedBy: { select: { id: true, name: true } },
      },
    }),
    prisma.report.count({ where }),
  ]);

  res.json({ reports, total, page: parseInt(page), limit: parseInt(limit) });
});

// POST /api/v1/reports/generate
router.post('/generate', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { reportType, assetId, testingPeriodStart, testingPeriodEnd, notes } = req.body;

  if (!reportType) return res.status(400).json({ error: 'reportType is required' });

  let asset = null;
  if (assetId) {
    asset = await prisma.asset.findFirst({
      where: { OR: [{ id: assetId }, { assetId: assetId }] },
    });
    if (!asset) return res.status(400).json({ error: 'Asset not found' });
  }

  // Generate report ID
  const year = new Date().getFullYear();
  const lastReport = await prisma.report.findFirst({
    where: { reportId: { startsWith: `RPT-${year}-` } },
    orderBy: { reportId: 'desc' },
  });
  let nextNum = 1;
  if (lastReport) {
    const match = lastReport.reportId.match(/RPT-\d+-(\d+)/);
    if (match) nextNum = parseInt(match[1]) + 1;
  }
  const reportId = `RPT-${year}-${String(nextNum).padStart(3, '0')}`;

  // Get vulnerabilities for this asset/period (for VAPT reports)
  let vulnData = [];
  if (reportType === 'vapt' && asset) {
    const vulnWhere = { assetId: asset.id };
    if (testingPeriodStart) vulnWhere.createdAt = { gte: new Date(testingPeriodStart) };
    if (testingPeriodEnd) {
      vulnWhere.createdAt = { ...vulnWhere.createdAt, lte: new Date(testingPeriodEnd) };
    }
    vulnData = await prisma.vulnerability.findMany({
      where: vulnWhere,
      orderBy: [{ severity: 'asc' }, { createdAt: 'desc' }],
    });
  }

  // Create report record
  const report = await prisma.report.create({
    data: {
      reportId,
      reportType,
      assetId: asset?.id || null,
      testingPeriodStart: testingPeriodStart ? new Date(testingPeriodStart) : null,
      testingPeriodEnd: testingPeriodEnd ? new Date(testingPeriodEnd) : null,
      generatedById: req.user.id,
      notes: notes || null,
      fileFormat: 'json', // For now, store as JSON. PDF generation can be added later.
    },
    include: {
      asset: { select: { id: true, assetId: true, name: true } },
      generatedBy: { select: { id: true, name: true } },
    },
  });

  // Store report data in S3 (JSON for now, PDF generation is Phase 3)
  const reportContent = JSON.stringify({
    reportId,
    reportType,
    generatedAt: new Date().toISOString(),
    generatedBy: req.user.name,
    asset: asset ? { id: asset.assetId, name: asset.name, criticality: asset.criticality } : null,
    testingPeriod: { start: testingPeriodStart, end: testingPeriodEnd },
    findings: vulnData.map(v => ({
      id: v.vulnId, title: v.title, severity: v.severity, status: v.status,
      cvss: v.cvssScore, cwe: v.cweId, description: v.description,
      impact: v.impact, remediation: v.remediation,
    })),
    summary: {
      totalFindings: vulnData.length,
      critical: vulnData.filter(v => v.severity === 'critical').length,
      high: vulnData.filter(v => v.severity === 'high').length,
      medium: vulnData.filter(v => v.severity === 'medium').length,
      low: vulnData.filter(v => v.severity === 'low').length,
    },
    notes,
  }, null, 2);

  try {
    const s3Key = await uploadReport(`${reportId}.json`, Buffer.from(reportContent), 'application/json');
    await prisma.report.update({ where: { id: report.id }, data: { s3Key } });
  } catch (err) {
    console.warn('S3 upload skipped (not configured):', err.message);
  }

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'report.generated', resource: 'report', resourceId: report.id,
    details: { reportId, reportType, assetName: asset?.name },
  });

  res.status(201).json({ report, findings: vulnData.length });
});

// GET /api/v1/reports/:id
router.get('/:id', authenticate, async (req, res) => {
  const report = await prisma.report.findFirst({
    where: { OR: [{ id: req.params.id }, { reportId: req.params.id }] },
    include: {
      asset: { select: { id: true, assetId: true, name: true, criticality: true } },
      generatedBy: { select: { id: true, name: true } },
    },
  });

  if (!report) return res.status(404).json({ error: 'Report not found' });
  res.json({ report });
});

// POST /api/v1/reports/generate-document — Generate a downloadable VAPT report (HTML or PDF)
router.post('/generate-document', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { assetId, testingPeriodStart, testingPeriodEnd, title, format = 'html' } = req.body;

  if (!['html', 'pdf'].includes(format)) return res.status(400).json({ error: 'Only html and pdf formats are supported' });
  if (!assetId) return res.status(400).json({ error: 'assetId is required' });

  const asset = await prisma.asset.findFirst({
    where: { OR: [{ id: assetId }, { assetId: assetId }] },
  });
  if (!asset) return res.status(400).json({ error: 'Asset not found' });

  const vulnWhere = { assetId: asset.id };
  if (testingPeriodStart) vulnWhere.createdAt = { gte: new Date(testingPeriodStart) };
  if (testingPeriodEnd) vulnWhere.createdAt = { ...vulnWhere.createdAt, lte: new Date(testingPeriodEnd) };

  const vulns = await prisma.vulnerability.findMany({
    where: vulnWhere,
    orderBy: [{ severity: 'asc' }, { createdAt: 'desc' }],
    include: {
      evidence: true,
      comments: {
        include: { user: { select: { name: true, role: true } } },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  const { generateReportHTML } = require('../lib/reportGenerator');
  const { getSettings } = require('./settings');
  const settings = getSettings();

  const html = generateReportHTML({
    title: title || `VAPT Report — ${asset.name}`,
    domain: asset.domain || asset.name,
    testerName: req.user.name,
    testDate: new Date().toLocaleDateString(),
    companyName: settings.companyName,
    reportSubtitle: settings.reportSubtitle,
    logoUrl: settings.logoUrl,
    findings: vulns.map(v => ({
      name: v.title, severity: (v.severity || 'medium').toUpperCase(),
      cvssScore: v.cvssScore, cweId: v.cweId, owaspCategory: v.owaspCategory,
      description: v.description, impact: v.impact, remediation: v.remediation,
      stepsToReproduce: v.stepsToReproduce,
      status: v.status,
      assignedTeam: v.assignedTeam,
      reportedBy: req.user.name,
      reportedDate: v.createdAt ? new Date(v.createdAt).toLocaleDateString() : '',
      evidence: v.evidence || [],
      comments: v.comments || [],
    })),
  });

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: `report.${format}_generated`, resource: 'report', resourceId: asset.id,
    details: { assetName: asset.name, findingsCount: vulns.length, format },
  });

  const filenameBase = `VAPT-Report-${asset.assetId}-${new Date().toISOString().split('T')[0]}`;

  try {
    if (format === 'pdf') {
      const htmlPdf = require('html-pdf-node');
      const options = { 
        format: 'A4', 
        printBackground: true, 
        margin: { top: '20px', bottom: '50px', left: '20px', right: '20px' },
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: '<div style="font-size:10px;width:100%;text-align:center;color:#64748b;font-family:Arial,sans-serif;padding-bottom:10px;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
      };
      const pdfBuffer = await htmlPdf.generatePdf({ content: html }, options);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.pdf"`);
      return res.send(pdfBuffer);
    } else {
      // HTML format
      res.setHeader('Content-Type', 'text/html');
      res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.html"`);
      return res.send(html);
    }
  } catch (err) {
    console.error('Document generation error:', err);
    res.status(500).json({ error: `Failed to generate ${format.toUpperCase()}`, detail: err.message });
  }
});

module.exports = router;
