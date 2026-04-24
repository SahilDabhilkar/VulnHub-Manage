const express = require('express');
const prisma = require('../lib/prisma');
const { authenticate, requireMinRole } = require('../middleware/auth');
const { getDevRevIssue, mapDevRevStateToVulnStatus } = require('../lib/devrev');
const { logAudit } = require('../lib/audit');

const router = express.Router();

/**
 * POST /api/v1/devrev/webhook
 * Receives webhook events from DevRev when issues are updated there.
 * Must respond within 3 seconds — keep processing lightweight.
 */
router.post('/webhook', async (req, res) => {
  const event = req.body;

  // Handle DevRev verification challenge
  if (event.type === 'verify') {
    return res.json({ challenge: event.verify?.challenge });
  }

  // Always respond 200 immediately
  res.status(200).send('OK');

  // Process the event after responding
  try {
    if (event.type === 'work_updated') {
      const work = event.work_updated || event.payload?.work;
      if (!work) return;

      const devrevId = work.id;
      if (!devrevId) return;

      // Find the vuln linked to this DevRev issue
      const vuln = await prisma.vulnerability.findFirst({ where: { devrevId } });
      if (!vuln) {
        console.warn(`[DevRev Webhook] No vulnerability found for DevRev ID: ${devrevId}`);
        return;
      }

      // Map DevRev state to VulnHub status using the shared helper
      const newStatus = mapDevRevStateToVulnStatus(work.state);
      if (newStatus && newStatus !== vuln.status) {
        await prisma.vulnerability.update({
          where: { id: vuln.id },
          data: {
            status: newStatus,
            ...(newStatus === 'closed' ? { resolvedAt: new Date() } : {}),
          },
        });

        await logAudit({
          action: 'vuln.status_synced_from_devrev',
          resource: 'vulnerability',
          resourceId: vuln.id,
          details: {
            vulnId: vuln.vulnId,
            devrevId,
            from: vuln.status,
            to: newStatus,
            devrevState: work.state,
          },
        });
      }
    }
  } catch (err) {
    console.error('[DevRev Webhook] Processing error:', err.message);
  }
});

/**
 * GET /api/v1/devrev/issue/:devrevId
 */
router.get('/issue/:devrevId', authenticate, async (req, res) => {
  const issue = await getDevRevIssue(req.params.devrevId);
  if (!issue) return res.status(404).json({ error: 'DevRev issue not found' });
  res.json({ issue });
});

/**
 * GET /api/v1/devrev/status
 */
router.get('/status', authenticate, requireMinRole('admin'), async (req, res) => {
  const configured = !!process.env.DEVREV_PAT;
  let connected = false;

  if (configured) {
    try {
      const response = await fetch(`${process.env.DEVREV_API_BASE}/dev-users.self`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${process.env.DEVREV_PAT}` },
      });
      connected = response.ok;
    } catch { connected = false; }
  }

  res.json({ configured, connected, apiBase: process.env.DEVREV_API_BASE });
});

module.exports = router;
