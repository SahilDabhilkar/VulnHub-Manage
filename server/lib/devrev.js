/**
 * DevRev API Integration Layer
 * 
 * Handles bidirectional sync between VulnHub Manage and DevRev:
 * - Create DevRev Issues when vulns are filed
 * - Sync status changes both ways
 * - Pull comments from DevRev
 */

const DEVREV_BASE = process.env.DEVREV_API_BASE || 'https://api.devrev.ai';
const DEVREV_PAT = process.env.DEVREV_PAT;

const headers = {
  'Authorization': `Bearer ${DEVREV_PAT}`,
  'Content-Type': 'application/json',
};

/**
 * Create a DevRev Issue from a vulnerability
 */
async function createDevRevIssue({ title, description, severity, assetName, vulnId, assignedTeam }) {
  if (!DEVREV_PAT) {
    console.warn('DevRev PAT not configured, skipping sync');
    return null;
  }

  try {
    const priorityMap = { critical: 'p0', high: 'p1', medium: 'p2', low: 'p3' };

    const res = await fetch(`${DEVREV_BASE}/works.create`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'issue',
        title: `[${vulnId}] ${title}`,
        body: `**Asset:** ${assetName}\n**Severity:** ${severity}\n**VulnHub ID:** ${vulnId}\n\n${description}`,
        priority: priorityMap[severity] || 'p2',
        custom_fields: {
          vulnhub_id: vulnId,
          severity: severity,
          asset_name: assetName,
        },
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error('DevRev create issue failed:', err);
      return null;
    }

    const data = await res.json();
    return data.work?.id || null;
  } catch (err) {
    console.error('DevRev API error:', err.message);
    return null;
  }
}

/**
 * Map VulnHub status → DevRev state
 */
function mapVulnStatusToDevRevState(vulnStatus) {
  const map = {
    new: 'open',
    in_review: 'in_progress',
    in_progress: 'in_progress',
    pending_retest: 'in_review',

    closed: 'closed',
    wont_fix: 'closed',
  };
  return map[vulnStatus] || null;
}

/**
 * Map DevRev state → VulnHub status
 */
function mapDevRevStateToVulnStatus(devrevState) {
  const map = {
    open: 'new',
    in_progress: 'in_progress',
    in_review: 'pending_retest',
    resolved: 'closed',
    closed: 'closed',
  };
  return map[devrevState] || null;
}

/**
 * Update DevRev Issue status when vuln status changes
 */
async function updateDevRevIssueStatus(devrevId, newStatus) {
  if (!DEVREV_PAT || !devrevId) return;

  const devrevState = mapVulnStatusToDevRevState(newStatus);
  if (!devrevState) return;

  try {
    await fetch(`${DEVREV_BASE}/works.update`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: devrevId,
        state: devrevState,
      }),
    });
  } catch (err) {
    console.error('DevRev status update failed:', err.message);
  }
}

/**
 * Get DevRev Issue details
 */
async function getDevRevIssue(devrevId) {
  if (!DEVREV_PAT || !devrevId) return null;

  try {
    const res = await fetch(`${DEVREV_BASE}/works.get`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ id: devrevId }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    return data.work || null;
  } catch (err) {
    console.error('DevRev get issue failed:', err.message);
    return null;
  }
}

/**
 * Add a comment to a DevRev Issue
 */
async function addDevRevComment(devrevId, comment, userName) {
  if (!DEVREV_PAT || !devrevId) return;

  try {
    await fetch(`${DEVREV_BASE}/timeline-entries.create`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        object: devrevId,
        type: 'timeline_comment',
        body: `[VulnHub - ${userName}] ${comment}`,
      }),
    });
  } catch (err) {
    console.error('DevRev comment failed:', err.message);
  }
}

module.exports = {
  createDevRevIssue,
  updateDevRevIssueStatus,
  getDevRevIssue,
  addDevRevComment,
  mapVulnStatusToDevRevState,
  mapDevRevStateToVulnStatus,
};
