const prisma = require('../lib/prisma');

/**
 * Export vulnerabilities for the VAPT Report Generator.
 *
 * @param {string} assetId - Asset UUID or ASSET-XXX identifier
 * @param {Object} [options]
 * @param {string} [options.vaptScheduleId] - Filter to a specific VAPT engagement
 * @returns {Promise<Object>} Report Generator compatible JSON
 */
async function exportForReportGenerator(assetId, options = {}) {
  // Resolve asset
  const asset = await prisma.asset.findFirst({
    where: { OR: [{ id: assetId }, { assetId: assetId }] },
  });
  if (!asset) {
    throw Object.assign(new Error('Asset not found'), { statusCode: 400 });
  }

  // Build query filter
  const where = { assetId: asset.id };
  if (options.vaptScheduleId) {
    where.vaptScheduleId = options.vaptScheduleId;
  }

  // Fetch vulnerabilities with evidence
  const vulnerabilities = await prisma.vulnerability.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      evidence: true,
    },
  });

  // Format for Report Generator
  const findings = vulnerabilities.map((vuln) => ({
    name: vuln.title,
    severity: vuln.severity,
    description: vuln.description,
    impact: vuln.impact,
    mitigation: vuln.remediation || null,
    cvssScore: vuln.cvssScore || null,
    cvssVector: null,
    notes: vuln.description,
    requests: vuln.evidence.map((ev) => ({
      method: ev.method,
      url: ev.url,
      host: ev.host || null,
      port: ev.port || null,
      protocol: ev.protocol || null,
      requestHeaders: ev.requestHeaders || null,
      requestBody: ev.requestBody || null,
      responseHeaders: ev.responseHeaders || null,
      responseBody: ev.responseBody || null,
      responseCode: ev.responseCode || null,
      timestamp: ev.timestamp ? ev.timestamp.toISOString() : null,
      contentType: ev.contentType || null,
      contentLength: ev.contentLength || null,
    })),
  }));

  return {
    exportDate: new Date().toISOString(),
    assetName: asset.name,
    assetId: asset.assetId,
    totalFindings: findings.length,
    findings,
  };
}

module.exports = { exportForReportGenerator };
