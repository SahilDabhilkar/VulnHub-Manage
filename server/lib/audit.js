const prisma = require('./prisma');

/**
 * Log an action to the audit trail
 */
async function logAudit({ userId, userEmail, action, resource, resourceId, details, ipAddress }) {
  try {
    await prisma.auditLog.create({
      data: { userId, userEmail, action, resource, resourceId, details, ipAddress },
    });
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
}

module.exports = { logAudit };
