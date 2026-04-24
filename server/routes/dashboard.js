const express = require('express');
const prisma = require('../lib/prisma');
const { authenticate } = require('../middleware/auth');
const asyncHandler = require('../lib/asyncHandler');
const SimpleCache = require('../lib/cache');

const router = express.Router();
const metricsCache = new SimpleCache(60000); // 60s TTL

// GET /api/v1/dashboard/metrics
router.get('/metrics', authenticate, asyncHandler(async (req, res) => {
  // Return cached metrics if available
  const cached = metricsCache.get('metrics');
  if (cached) return res.json(cached);
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [
    totalAssets,
    openVulns,
    overdueVapts,
    totalScheduled,
    recentVulns,
    resolvedThisWeek,
    workload,
    vaptStatusCounts,
  ] = await Promise.all([
    prisma.asset.count(),

    prisma.vulnerability.groupBy({
      by: ['severity'],
      where: { status: { notIn: ['closed', 'wont_fix', 'false_positive', 'duplicate'] } },
      _count: true,
    }),

    prisma.vaptSchedule.count({
      where: { status: 'overdue' },
    }),

    prisma.vaptSchedule.count({
      where: { status: { not: 'completed' } },
    }),

    prisma.vulnerability.count({
      where: { createdAt: { gte: weekAgo } },
    }),

    prisma.vulnerability.count({
      where: { resolvedAt: { gte: weekAgo } },
    }),

    prisma.user.findMany({
      where: { role: { in: ['security_engineer', 'security_manager'] }, active: true },
      select: {
        id: true, name: true,
        assignedVapts: { where: { status: { not: 'completed' } }, select: { id: true } },
        reportedVulns: {
          where: { status: { notIn: ['closed', 'wont_fix', 'false_positive', 'duplicate'] } },
          select: { id: true },
        },
      },
    }),

    prisma.vaptSchedule.groupBy({
      by: ['status'],
      where: { status: { not: 'completed' } },
      _count: true,
    }),
  ]);

  // Format open vulns
  const vulnMap = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const row of openVulns) vulnMap[row.severity] = row._count;
  const totalOpenVulns = Object.values(vulnMap).reduce((a, b) => a + b, 0);

  // VAPT coverage
  const assetsWithSchedule = await prisma.vaptSchedule.findMany({
    distinct: ['assetId'],
    select: { assetId: true },
  });
  const vaptCoverage = totalAssets > 0 ? Math.round((assetsWithSchedule.length / totalAssets) * 100) : 0;

  // Format workload
  const engineerWorkload = workload.map(u => ({
    id: u.id,
    name: u.name,
    assignedAssets: u.assignedVapts.length,
    openVulns: u.reportedVulns.length,
  }));

  // SLA compliance
  const slaData = await prisma.vulnerability.groupBy({
    by: ['severity'],
    where: { status: { in: ['closed'] }, slaDeadline: { not: null } },
    _count: true,
  });

  const withinSla = await prisma.$queryRaw`
    SELECT severity, COUNT(*) as count
    FROM vulnerabilities
    WHERE status IN ('closed')
      AND sla_deadline IS NOT NULL
      AND resolved_at IS NOT NULL
      AND resolved_at <= sla_deadline
    GROUP BY severity
  `;

  const slaCompliance = {};
  for (const row of slaData) {
    const within = withinSla.find(w => w.severity === row.severity);
    const withinCount = within ? Number(within.count) : 0;
    slaCompliance[row.severity] = row._count > 0 ? Math.round((withinCount / row._count) * 100) : 100;
  }

  const result = {
    totalAssets,
    vaptCoverage,
    overdueVapts,
    openVulns: vulnMap,
    totalOpenVulns,
    vulnsThisWeek: recentVulns,
    resolvedThisWeek,
    vaptStatuses: vaptStatusCounts,
    engineerWorkload,
    slaCompliance,
  };

  metricsCache.set('metrics', result);
  res.json(result);
}));

// GET /api/v1/dashboard/risk-scores
router.get('/risk-scores', authenticate, asyncHandler(async (req, res) => {
  const cached = metricsCache.get('risk-scores');
  if (cached) return res.json(cached);
  const assets = await prisma.asset.findMany({
    include: {
      vulnerabilities: {
        where: { status: { notIn: ['closed', 'wont_fix', 'false_positive', 'duplicate'] } },
        select: { severity: true },
      },
    },
  });

  const scores = assets.map(asset => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const v of asset.vulnerabilities) counts[v.severity]++;
    
    let score = (counts.critical * 40) + (counts.high * 10) + (counts.medium * 3) + (counts.low * 1);
    if (asset.criticality === 'critical') score *= 2;
    
    const riskLevel = score >= 100 ? 'high' : score >= 40 ? 'medium' : 'low';
    
    return {
      id: asset.id,
      assetId: asset.assetId,
      name: asset.name,
      criticality: asset.criticality,
      score,
      riskLevel,
      vulnCounts: counts,
    };
  }).sort((a, b) => b.score - a.score);

  const result = { riskScores: scores };
  metricsCache.set('risk-scores', result);
  res.json(result);
}));

module.exports = router;
