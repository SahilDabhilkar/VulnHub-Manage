const express = require('express');
const prisma = require('../lib/prisma');
const { authenticate, requireMinRole } = require('../middleware/auth');
const { logAudit } = require('../lib/audit');

const router = express.Router();

// GET /api/v1/users/search — Lightweight user search for assignment dropdowns (developer+)
router.get('/search', authenticate, requireMinRole('developer'), async (req, res) => {
  const { q = '' } = req.query;
  const users = await prisma.user.findMany({
    where: { active: true, OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] },
    select: { id: true, name: true, email: true, role: true, team: true, avatar: true },
    take: 10,
    orderBy: { name: 'asc' },
  });
  res.json({ users });
});

// GET /api/v1/users
router.get('/', authenticate, requireMinRole('security_manager'), async (req, res) => {
  const { role, team, search, active } = req.query;
  const where = {};
  if (role) where.role = role;
  if (team) where.team = { contains: team, mode: 'insensitive' };
  if (active !== undefined) where.active = active === 'true';
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
    ];
  }

  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    select: { id: true, email: true, name: true, role: true, team: true, active: true, avatar: true, createdAt: true },
  });

  res.json({ users, total: users.length });
});

// PATCH /api/v1/users/:id/role
router.patch('/:id/role', authenticate, requireMinRole('admin'), async (req, res) => {
  const { role } = req.body;
  const validRoles = ['admin', 'security_manager', 'security_engineer', 'developer', 'readonly'];
  if (!role || !validRoles.includes(role)) {
    return res.status(400).json({ error: `role must be one of: ${validRoles.join(', ')}` });
  }

  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.id === req.user.id) return res.status(400).json({ error: 'Cannot change your own role' });

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { role },
    select: { id: true, email: true, name: true, role: true, team: true, active: true },
  });

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'user.role_changed', resource: 'user', resourceId: user.id,
    details: { from: user.role, to: role, targetEmail: user.email },
  });

  res.json({ user: updated });
});

// PATCH /api/v1/users/:id/team
router.patch('/:id/team', authenticate, requireMinRole('admin'), async (req, res) => {
  const { team } = req.body;
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) return res.status(404).json({ error: 'User not found' });

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { team: team || null },
    select: { id: true, email: true, name: true, role: true, team: true, active: true },
  });

  res.json({ user: updated });
});

// PATCH /api/v1/users/:id/deactivate
router.patch('/:id/deactivate', authenticate, requireMinRole('admin'), async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.id === req.user.id) return res.status(400).json({ error: 'Cannot deactivate yourself' });

  await prisma.user.update({ where: { id: user.id }, data: { active: false } });

  await logAudit({
    userId: req.user.id, userEmail: req.user.email,
    action: 'user.deactivated', resource: 'user', resourceId: user.id,
    details: { targetEmail: user.email },
  });

  res.json({ message: 'User deactivated' });
});

// PATCH /api/v1/users/:id/activate
router.patch('/:id/activate', authenticate, requireMinRole('admin'), async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) return res.status(404).json({ error: 'User not found' });

  await prisma.user.update({ where: { id: user.id }, data: { active: true } });
  res.json({ message: 'User activated' });
});

// DELETE /api/v1/users/:id — Permanently delete a user
router.delete('/:id', authenticate, requireMinRole('admin'), async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.id === req.user.id) return res.status(400).json({ error: 'Cannot delete yourself' });

  try {
    // Delete related records first (or reassign them)
    await prisma.vulnComment.deleteMany({ where: { userId: user.id } });
    await prisma.vaptSchedule.deleteMany({ where: { assignedToId: user.id } });
    await prisma.apiKey.deleteMany({ where: { userId: user.id } });

    // For vulnerabilities and reports, set reporter to null or reassign
    await prisma.vulnerability.updateMany({ where: { reporterId: user.id }, data: { reporterId: req.user.id } });
    await prisma.report.updateMany({ where: { generatedById: user.id }, data: { generatedById: req.user.id } });

    await prisma.user.delete({ where: { id: user.id } });

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      action: 'user.deleted',
      resource: 'user',
      resourceId: user.id,
      details: { deletedEmail: user.email, deletedName: user.name },
      ipAddress: req.ip,
    });

    res.json({ message: 'User permanently deleted' });
  } catch (err) {
    console.error('Delete user error:', err.message);
    res.status(500).json({ error: 'Failed to delete user. They may have linked records.' });
  }
});

module.exports = router;
