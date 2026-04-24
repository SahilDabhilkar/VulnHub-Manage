const express = require('express');
const prisma = require('../lib/prisma');
const { authenticate, requireMinRole } = require('../middleware/auth');
const { logAudit } = require('../lib/audit');

const router = express.Router();

// GET /api/v1/assets
router.get('/', authenticate, async (req, res) => {
  const { criticality, asset_type, environment, search, page = 1, limit = 50 } = req.query;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const where = {};
  if (criticality) where.criticality = criticality;
  if (asset_type) where.assetType = asset_type;
  if (environment) where.environment = environment;
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { domain: { contains: search, mode: 'insensitive' } },
      { assetId: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [assets, total] = await Promise.all([
    prisma.asset.findMany({
      where,
      skip,
      take: parseInt(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            vulnerabilities: { where: { status: { notIn: ['closed', 'wont_fix', 'false_positive', 'duplicate'] } } },
            vaptSchedules: { where: { status: { not: 'completed' } } },
          },
        },
      },
    }),
    prisma.asset.count({ where }),
  ]);

  res.json({ assets, total, page: parseInt(page), limit: parseInt(limit) });
});

// GET /api/v1/assets/:id
router.get('/:id', authenticate, async (req, res) => {
  const asset = await prisma.asset.findFirst({
    where: { OR: [{ id: req.params.id }, { assetId: req.params.id }] },
    include: {
      vulnerabilities: {
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { id: true, vulnId: true, title: true, severity: true, status: true, createdAt: true },
      },
      vaptSchedules: {
        orderBy: { nextDueDate: 'asc' },
        include: { assignedTo: { select: { id: true, name: true, email: true } } },
      },
      reports: { orderBy: { createdAt: 'desc' }, take: 10 },
    },
  });

  if (!asset) return res.status(404).json({ error: 'Asset not found' });
  res.json({ asset });
});

// POST /api/v1/assets
router.post('/', authenticate, requireMinRole('security_manager'), async (req, res) => {
  const { name, domain, assetType, owner, criticality, environment, ipAddress, techStack, complianceTags, description } = req.body;

  if (!name || !assetType || !owner || !criticality) {
    return res.status(400).json({ error: 'name, assetType, owner, and criticality are required' });
  }

  // Generate next asset ID
  const lastAsset = await prisma.asset.findFirst({ orderBy: { assetId: 'desc' } });
  let nextNum = 1;
  if (lastAsset) {
    const match = lastAsset.assetId.match(/ASSET-(\d+)/);
    if (match) nextNum = parseInt(match[1]) + 1;
  }
  const assetId = `ASSET-${String(nextNum).padStart(3, '0')}`;

  const asset = await prisma.asset.create({
    data: {
      assetId,
      name,
      domain: domain || null,
      assetType,
      owner,
      criticality,
      environment: environment || 'production',
      ipAddress: ipAddress || null,
      techStack: techStack || null,
      complianceTags: complianceTags || null,
      description: description || null,
    },
  });

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'asset.created', resource: 'asset', resourceId: asset.id,
    details: { assetId: asset.assetId, name: asset.name },
  });

  res.status(201).json({ asset });
});

// PATCH /api/v1/assets/:id
router.patch('/:id', authenticate, requireMinRole('security_manager'), async (req, res) => {
  const asset = await prisma.asset.findFirst({
    where: { OR: [{ id: req.params.id }, { assetId: req.params.id }] },
  });
  if (!asset) return res.status(404).json({ error: 'Asset not found' });

  // Only managers+ can change criticality
  if (req.body.criticality && !['admin', 'security_manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Only managers can change asset criticality' });
  }

  const allowed = ['name', 'domain', 'assetType', 'owner', 'criticality', 'environment', 'ipAddress', 'techStack', 'complianceTags', 'description'];
  const data = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) data[key] = req.body[key];
  }

  const updated = await prisma.asset.update({ where: { id: asset.id }, data });

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'asset.updated', resource: 'asset', resourceId: asset.id,
    details: { changes: Object.keys(data) },
  });

  res.json({ asset: updated });
});

// DELETE /api/v1/assets/:id
router.delete('/:id', authenticate, requireMinRole('admin'), async (req, res) => {
  const asset = await prisma.asset.findFirst({
    where: { OR: [{ id: req.params.id }, { assetId: req.params.id }] },
  });
  if (!asset) return res.status(404).json({ error: 'Asset not found' });

  await prisma.asset.delete({ where: { id: asset.id } });

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'asset.deleted', resource: 'asset', resourceId: asset.id,
    details: { assetId: asset.assetId, name: asset.name },
  });

  res.json({ message: 'Asset deleted' });
});

module.exports = router;
