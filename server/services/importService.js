const prisma = require('../lib/prisma');

const { logAudit } = require('../lib/audit');

const SLA_DAYS = {
  critical: 7,
  high: 15,
  medium: 30,
  low: 45,
};

const SEVERITY_MAP = {
  Critical: 'critical',
  High: 'high',
  Medium: 'medium',
  Low: 'low',
  Info: 'low',
};

const MAX_EVIDENCE_BYTES = 50 * 1024 * 1024; // 50MB per vulnerability

/**
 * Import findings from a Burp Suite Finding Recorder JSON export.
 *
 * @param {Object} params
 * @param {string} params.assetId - Target asset UUID or ASSET-XXX id
 * @param {string} [params.vaptScheduleId] - Optional linked VAPT schedule
 */
async function importBurpFindings({ assetId, vaptScheduleId, data, user }) {
  // Validate Burp JSON structure
  if (!data || !Array.isArray(data.findings)) {
    throw Object.assign(new Error('Invalid Burp JSON format: missing findings array'), { statusCode: 400 });
  }

  // Resolve asset
  const asset = await prisma.asset.findFirst({
    where: { OR: [{ id: assetId }, { assetId: assetId }] },
  });
  if (!asset) {
    throw Object.assign(new Error('Asset not found'), { statusCode: 400 });
  }

  // Validate optional VAPT schedule
  if (vaptScheduleId) {
    const schedule = await prisma.vaptSchedule.findUnique({ where: { id: vaptScheduleId } });
    if (!schedule) {
      throw Object.assign(new Error('VAPT schedule not found'), { statusCode: 400 });
    }
  }

  const results = {
    imported: 0,

    vulnerabilities: [],
    errors: [],
  };

  for (const finding of data.findings) {
    try {
      // Validate finding has a name
      if (!finding.name) {
        results.errors.push({ findingName: '(unnamed)', error: 'Finding missing required name field' });
        continue;
      }

      // Map severity
      const severity = SEVERITY_MAP[finding.severity] || 'low';

      // Generate VULN-YYYY-NNNN ID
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

      // Calculate SLA deadline
      const slaDays = SLA_DAYS[severity] || 30;
      const slaDeadline = new Date(Date.now() + slaDays * 24 * 60 * 60 * 1000);

      // Create vulnerability record
      const vuln = await prisma.vulnerability.create({
        data: {
          vulnId,
          title: finding.name,
          description: finding.notes || '',
          assetId: asset.id,
          severity,
          status: 'new',
          stepsToReproduce: finding.notes || 'Imported from Burp Suite',
          impact: finding.notes || 'See evidence for details',
          reporterId: user.id,
          vaptScheduleId: vaptScheduleId || null,
          slaDeadline,
        },
      });

      // Create VulnEvidence records for each request, enforcing 50MB cap
      if (Array.isArray(finding.requests)) {
        let cumulativeSize = 0;
        let evidenceTruncated = false;

        for (const req of finding.requests) {
          // Calculate size of this evidence entry
          const entrySize =
            (req.requestHeaders || '').length +
            (req.requestBody || '').length +
            (req.responseHeaders || '').length +
            (req.responseBody || '').length;

          if (cumulativeSize + entrySize > MAX_EVIDENCE_BYTES) {
            evidenceTruncated = true;
            break;
          }
          cumulativeSize += entrySize;

          await prisma.vulnEvidence.create({
            data: {
              vulnId: vuln.id,
              method: req.method || 'GET',
              url: req.url || '',
              host: req.host || null,
              port: req.port != null ? parseInt(req.port) : null,
              protocol: req.protocol || null,
              requestHeaders: req.requestHeaders || null,
              requestBody: req.requestBody || null,
              responseHeaders: req.responseHeaders || null,
              responseBody: req.responseBody || null,
              responseCode: req.responseCode != null ? parseInt(req.responseCode) : null,
              contentType: req.contentType || null,
              contentLength: req.contentLength != null ? parseInt(req.contentLength) : null,
              timestamp: req.timestamp ? new Date(req.timestamp) : null,
            },
          });
        }

        if (evidenceTruncated) {
          results.errors.push({
            findingName: finding.name,
            error: 'Evidence truncated: exceeded 50MB size cap per vulnerability',
          });
        }
      }



      results.imported++;
      results.vulnerabilities.push({
        vulnId,
        title: finding.name,
      });
    } catch (findingErr) {
      results.errors.push({
        findingName: finding.name || '(unnamed)',
        error: findingErr.message,
      });
    }
  }

  // Audit log for the bulk import
  await logAudit({
    userId: user.id,
    userEmail: user.email,
    action: 'vuln.bulk_import',
    resource: 'vulnerability',
    resourceId: asset.id,
    details: {
      assetName: asset.name,
      imported: results.imported,

      errorCount: results.errors.length,
    },
  });

  return results;
}

module.exports = { importBurpFindings };
