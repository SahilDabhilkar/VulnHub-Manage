const express = require('express');
const fs = require('fs');
const path = require('path');
const { authenticate, requireMinRole } = require('../middleware/auth');

const router = express.Router();
const settingsPath = path.join(__dirname, '..', 'data', 'settings.json');

// Helper to get settings
function getSettings() {
  try {
    if (fs.existsSync(settingsPath)) {
      const data = fs.readFileSync(settingsPath, 'utf8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.error('Error reading settings:', err);
  }
  // Default fallback
  return { companyName: 'VulnHub', reportSubtitle: 'Internal VAPT Report 2026-27', logoUrl: '' };
}

// GET /api/v1/settings/branding
router.get('/branding', authenticate, (req, res) => {
  res.json(getSettings());
});

// PATCH /api/v1/settings/branding
router.patch('/branding', authenticate, requireMinRole('security_manager'), (req, res) => {
  const currentSettings = getSettings();
  const { companyName, reportSubtitle, logoUrl } = req.body;
  
  if (companyName !== undefined) currentSettings.companyName = companyName;
  if (reportSubtitle !== undefined) currentSettings.reportSubtitle = reportSubtitle;
  if (logoUrl !== undefined) currentSettings.logoUrl = logoUrl;

  try {
    fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
    fs.writeFileSync(settingsPath, JSON.stringify(currentSettings, null, 2));
    res.json(currentSettings);
  } catch (err) {
    console.error('Error saving settings:', err);
    res.status(500).json({ error: 'Failed to save settings' });
  }
});

// Multer config for logo uploads
const multer = require('multer');
const uploadsDir = path.join(__dirname, '..', 'uploads', 'branding');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, `logo-${Date.now()}${path.extname(file.originalname)}`),
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (req, file, cb) => {
  const allowed = ['.png', '.jpg', '.jpeg', '.svg', '.webp'];
  cb(null, allowed.includes(path.extname(file.originalname).toLowerCase()));
}});

// PATCH /api/v1/settings/branding/logo
router.patch('/branding/logo', authenticate, requireMinRole('security_manager'), upload.single('logo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No logo file provided' });

  const currentSettings = getSettings();
  const logoUrl = `/uploads/branding/${req.file.filename}`;
  currentSettings.logoUrl = logoUrl;

  try {
    fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
    fs.writeFileSync(settingsPath, JSON.stringify(currentSettings, null, 2));
    res.json({ logoUrl });
  } catch (err) {
    console.error('Error saving settings:', err);
    res.status(500).json({ error: 'Failed to save logo setting' });
  }
});

module.exports = { router, getSettings };
