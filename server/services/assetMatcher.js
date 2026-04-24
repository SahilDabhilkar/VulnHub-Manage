const prisma = require('../lib/prisma');

/**
 * Extract the hostname from an HTTP or HTTPS URL.
 * Handles ports, paths, query strings, and fragments.
 *
 * @param {string} url - Full URL (e.g. "https://pay.company.com:8443/login?q=1")
 * @returns {string|null} Hostname or null if extraction fails
 */
function extractDomain(url) {
  if (!url || typeof url !== 'string') return null;

  try {
    // Ensure the URL has a protocol so the URL constructor can parse it
    let normalized = url.trim();
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    }
    const parsed = new URL(normalized);
    return parsed.hostname.toLowerCase() || null;
  } catch {
    return null;
  }
}

/**
 * Search the Asset Library for an asset whose domain matches the given hostname.
 * Case-insensitive comparison.
 *
 * @param {string} domain - Hostname to match (e.g. "pay.company.com")
 * @returns {Promise<Object|null>} Matched asset or null
 */
async function matchAssetByDomain(domain) {
  if (!domain || typeof domain !== 'string') return null;

  const asset = await prisma.asset.findFirst({
    where: {
      domain: { equals: domain.toLowerCase(), mode: 'insensitive' },
    },
    select: {
      id: true,
      assetId: true,
      name: true,
      domain: true,
      criticality: true,
      owner: true,
      assetType: true,
    },
  });

  return asset || null;
}

module.exports = { extractDomain, matchAssetByDomain };
