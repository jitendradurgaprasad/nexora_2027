const crypto = require('crypto');

const DEV_FALLBACK_SECRET = 'nexora-2k27-mnr-soet-dev-only-key-change-in-vercel';

function getSecretKey() {
  const raw = process.env.PASS_SECRET || process.env.SESSION_SECRET || DEV_FALLBACK_SECRET;
  return crypto.createHash('sha256').update(raw).digest();
}

function getSessionSecret() {
  return process.env.SESSION_SECRET || process.env.PASS_SECRET || DEV_FALLBACK_SECRET;
}

function encryptQrPayload(payloadObj) {
  const key = getSecretKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payloadObj), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    'NX1',
    iv.toString('base64url'),
    encrypted.toString('base64url'),
    tag.toString('base64url'),
  ].join('.');
}

function decryptQrPayload(token) {
  if (typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 4 || parts[0] !== 'NX1') return null;
  try {
    const key = getSecretKey();
    const iv = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');
    const tag = Buffer.from(parts[3], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
  } catch {
    return null;
  }
}

function signToken(payload, ttlSeconds = 86400) {
  const data = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function normalizeRollNo(val) {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

function extractRollFromMnrEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  const match = clean.match(/^([a-z0-9._-]+)@mnruniversity\.edu\.in$/);
  if (!match) return { valid: false, email: clean, rollNo: '' };
  return { valid: true, email: clean, rollNo: match[1] };
}

// Strictly numbers only: 1, 2, or 3 (no letters allowed)
function parseStrictNumericYear(raw) {
  const str = String(raw ?? '').trim();
  if (!/^[123]$/.test(str)) return null;
  return Number(str);
}

function formatYearLabel(yearNum) {
  if (Number(yearNum) === 2) return '2nd Year';
  if (Number(yearNum) === 3) return '3rd Year';
  return '1st Year';
}

function feeForYear(yearNum) {
  const n = Number(yearNum);
  if (n === 2) return 1000;
  return 800;
}

module.exports = {
  encryptQrPayload,
  decryptQrPayload,
  signToken,
  verifyToken,
  normalizeRollNo,
  extractRollFromMnrEmail,
  parseStrictNumericYear,
  formatYearLabel,
  feeForYear,
};
