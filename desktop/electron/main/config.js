const fs = require('fs');
const path = require('path');

const PRODUCTION_API_BASE_URL = 'https://adhdplaneroriginal-h9b2.vercel.app';

function normalizeApiBaseUrl(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function loadConfig() {
  const candidates = [
    path.join(process.env.APPDATA || '', 'adhd-planner-desktop', 'config.json'),
    path.join(__dirname, '../../config.json')
  ];
  let fileCfg = {};
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        fileCfg = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        break;
      }
    } catch {
      // Ignore malformed local config and fall through to the next candidate.
    }
  }
  return {
    apiBaseUrl: normalizeApiBaseUrl(
      process.env.API_BASE_URL || fileCfg.apiBaseUrl || PRODUCTION_API_BASE_URL
    ),
    googleClientId: process.env.GOOGLE_CLIENT_ID || fileCfg.googleClientId || ''
  };
}

module.exports = { loadConfig, getApiBaseUrl: () => loadConfig().apiBaseUrl };
