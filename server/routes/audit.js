const express = require('express');
const prisma = require('../lib/prisma');
const { authenticate, requireMinRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/v1/audit-logs
router.get('/', authenticate, requireMinRole('admin'), async (req, res) => {
  const { action, resource, userEmail, startDate, endDate, page = 1, limit = 100 } = req.query;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const where = {};
  if (action) where.action = { contains: action };
  if (resource) where.resource = resource;
  if (userEmail) where.userEmail = { contains: userEmail, mode: 'insensitive' };
  
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      where.createdAt.lte = end;
    }
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      skip,
      take: parseInt(limit),
      orderBy: { createdAt: 'desc' },
    }),
    prisma.auditLog.count({ where }),
  ]);

  res.json({ logs, total, page: parseInt(page), limit: parseInt(limit) });
});

module.exports = router;
