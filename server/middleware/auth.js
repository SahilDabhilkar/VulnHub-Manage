/**
 * Re-export from apiAuth for backward compatibility.
 * All routes should use the unified auth from ./apiAuth.js
 */
const { authenticate, requireMinRole, requireRole, ROLE_LEVELS } = require('./apiAuth');
const JWT_SECRET = process.env.JWT_SECRET;

module.exports = { authenticate, requireMinRole, requireRole, ROLE_LEVELS, JWT_SECRET };
