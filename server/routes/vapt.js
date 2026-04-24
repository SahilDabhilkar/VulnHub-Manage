const express = require('express');
const prisma = require('../lib/prisma');
const { authenticate, requireMinRole } = require('../middleware/auth');
const { logAudit } = require('../lib/audit');
const { sendVaptReminder } = require('../lib/aws');

const router = express.Router();

// GET /api/v1/vapt/schedule
router.get('/schedule', authenticate, async (req, res) => {
  const { status, assigned_to, page = 1, limit = 50 } = req.query;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const where = {};
  if (status) where.status = status;
  if (assigned_to) where.assignedToId = assigned_to;

  const [schedule, total] = await Promise.all([
    prisma.vaptSchedule.findMany({
      where,
      skip,
      take: parseInt(limit),
      orderBy: { nextDueDate: 'asc' },
      include: {
        asset: { select: { id: true, assetId: true, name: true, criticality: true, owner: true } },
        assignedTo: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.vaptSchedule.count({ where }),
  ]);

  res.json({ schedule, total, page: parseInt(page), limit: parseInt(limit) });
});

// POST /api/v1/vapt/schedule
router.post('/schedule', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { assetId, assignedToId, vaptType, nextDueDate, scopeNotes } = req.body;

  if (!assetId || !assignedToId || !nextDueDate) {
    return res.status(400).json({ error: 'assetId, assignedToId, and nextDueDate are required' });
  }

  const asset = await prisma.asset.findFirst({
    where: { OR: [{ id: assetId }, { assetId: assetId }] },
  });
  if (!asset) return res.status(400).json({ error: 'Asset not found' });

  const assignee = await prisma.user.findUnique({ where: { id: assignedToId } });
  if (!assignee) return res.status(400).json({ error: 'Assigned user not found' });

  const entry = await prisma.vaptSchedule.create({
    data: {
      assetId: asset.id,
      assignedToId,
      vaptType: vaptType || 'full',
      nextDueDate: new Date(nextDueDate),
      scopeNotes: scopeNotes || null,
    },
    include: {
      asset: { select: { id: true, assetId: true, name: true, criticality: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
    },
  });

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'vapt.scheduled', resource: 'vapt_schedule', resourceId: entry.id,
    details: { assetName: asset.name, assignedTo: assignee.name, dueDate: nextDueDate },
  });

  res.status(201).json({ schedule: entry });
});

// GET /api/v1/vapt/suggest-date — Calculate suggested next VAPT due date
router.get('/suggest-date', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { assetId } = req.query;
  if (!assetId) {
    return res.status(400).json({ error: 'assetId query parameter is required' });
  }

  const asset = await prisma.asset.findFirst({
    where: { OR: [{ id: assetId }, { assetId: assetId }] },
  });
  if (!asset) return res.status(400).json({ error: 'Asset not found' });

  const intervalDays = asset.criticality === 'critical' ? 90 : 180;

  // Find the most recent completed VAPT for this asset
  const lastCompleted = await prisma.vaptSchedule.findFirst({
    where: { assetId: asset.id, status: 'completed' },
    orderBy: { completedDate: 'desc' },
  });

  let referenceDate;
  if (lastCompleted && lastCompleted.completedDate) {
    referenceDate = lastCompleted.completedDate;
  } else {
    referenceDate = new Date();
  }

  const suggestedDate = new Date(referenceDate.getTime() + intervalDays * 24 * 60 * 60 * 1000);

  res.json({
    assetId: asset.assetId,
    assetName: asset.name,
    criticality: asset.criticality,
    intervalDays,
    lastVaptDate: lastCompleted ? lastCompleted.completedDate.toISOString().split('T')[0] : null,
    suggestedDate: suggestedDate.toISOString().split('T')[0],
  });
});

// GET /api/v1/vapt/engineer-workload — Active VAPT count per eligible engineer
router.get('/engineer-workload', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const engineers = await prisma.user.findMany({
    where: {
      role: { in: ['security_engineer', 'security_manager', 'admin'] },
      active: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      assignedVapts: {
        where: { status: { in: ['scheduled', 'in_progress'] } },
        select: { id: true },
      },
    },
  });

  const workload = engineers.map((eng) => ({
    id: eng.id,
    name: eng.name,
    email: eng.email,
    role: eng.role,
    activeVaptCount: eng.assignedVapts.length,
  }));

  res.json({ engineers: workload });
});

// PATCH /api/v1/vapt/:id/complete
router.patch('/:id/complete', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const entry = await prisma.vaptSchedule.findUnique({
    where: { id: req.params.id },
    include: { asset: true, assignedTo: true },
  });
  if (!entry) return res.status(404).json({ error: 'VAPT schedule entry not found' });

  if (entry.status === 'completed') {
    return res.status(400).json({ error: 'VAPT is already completed' });
  }

  const now = new Date();
  const daysToAdd = entry.asset.criticality === 'critical' ? 90 : 180;
  const suggestedNextDue = new Date(now.getTime() + daysToAdd * 24 * 60 * 60 * 1000);

  // Mark current as completed — no auto-scheduling, manager decides next
  const completed = await prisma.vaptSchedule.update({
    where: { id: entry.id },
    data: { status: 'completed', completedDate: now, lastVaptDate: now },
    include: {
      asset: { select: { id: true, assetId: true, name: true, criticality: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
    },
  });

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'vapt.completed', resource: 'vapt_schedule', resourceId: entry.id,
    details: { assetName: entry.asset.name, suggestedNextDue: suggestedNextDue.toISOString() },
  });

  res.json({
    completed,
    suggestedNextDue: suggestedNextDue.toISOString().split('T')[0],
    message: `VAPT completed. Suggested next VAPT: ${suggestedNextDue.toISOString().split('T')[0]} (+${daysToAdd} days). Schedule it manually from the VAPT Calendar.`,
  });
});

// PATCH /api/v1/vapt/:id/status
router.patch('/:id/status', authenticate, requireMinRole('security_engineer'), async (req, res) => {
  const { status } = req.body;
  const validStatuses = ['scheduled', 'in_progress', 'completed', 'overdue'];
  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({ error: `status must be one of: ${validStatuses.join(', ')}` });
  }

  const entry = await prisma.vaptSchedule.findUnique({ where: { id: req.params.id } });
  if (!entry) return res.status(404).json({ error: 'VAPT schedule entry not found' });

  // Enforce state machine transitions
  if (entry.status === 'completed') {
    return res.status(400).json({ error: 'Cannot change status of a completed VAPT' });
  }

  if (status === 'in_progress' && entry.status !== 'scheduled') {
    return res.status(400).json({ error: 'Only scheduled VAPTs can be started' });
  }

  if (status === 'completed') {
    return res.status(400).json({ error: 'Use the PATCH /:id/complete endpoint to complete a VAPT' });
  }

  // Build update data
  const data = { status };

  // Record startedAt when transitioning to in_progress
  if (status === 'in_progress') {
    data.startedAt = new Date();
  }

  const updated = await prisma.vaptSchedule.update({
    where: { id: entry.id },
    data,
    include: {
      asset: { select: { id: true, assetId: true, name: true } },
      assignedTo: { select: { id: true, name: true } },
    },
  });

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'vapt.status_changed', resource: 'vapt_schedule', resourceId: entry.id,
    details: { from: entry.status, to: status, assetName: updated.asset?.name },
  });

  res.json({ schedule: updated });
});

// POST /api/v1/vapt/check-overdue — cron endpoint (called by EventBridge)
router.post('/check-overdue', authenticate, requireMinRole('admin'), async (req, res) => {
  const now = new Date();

  // Mark overdue entries
  const overdue = await prisma.vaptSchedule.updateMany({
    where: {
      status: { in: ['scheduled', 'in_progress'] },
      nextDueDate: { lt: now },
    },
    data: { status: 'overdue' },
  });

  // Find entries due in 30 days for reminders
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const upcoming = await prisma.vaptSchedule.findMany({
    where: {
      status: 'scheduled',
      nextDueDate: { lte: thirtyDaysFromNow, gt: now },
    },
    include: {
      asset: { select: { name: true } },
      assignedTo: { select: { name: true, email: true } },
    },
  });

  // Send reminders
  for (const entry of upcoming) {
    const daysUntilDue = Math.ceil((entry.nextDueDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
    if (daysUntilDue === 30 || daysUntilDue === 7) {
      await sendVaptReminder({
        engineerEmail: entry.assignedTo.email,
        engineerName: entry.assignedTo.name,
        assetName: entry.asset.name,
        dueDate: entry.nextDueDate.toISOString().split('T')[0],
        daysUntilDue,
      });
    }
  }

  res.json({ markedOverdue: overdue.count, remindersChecked: upcoming.length });
});

module.exports = router;
