const crypto = require('crypto');
const { signToken } = require('../_lib/crypto');
const { setCookie, clearCookie, getSession, readJsonBody, sendJson } = require('../_lib/http');

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    const admin = getSession(req, 'nexora_admin');
    return sendJson(res, 200, {
      authenticated: Boolean(admin && admin.role === 'admin'),
      admin: admin ? { username: admin.username } : null,
    });
  }

  if (req.method === 'DELETE') {
    clearCookie(res, 'nexora_admin');
    return sendJson(res, 200, { ok: true });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');

    const expectedUser = (process.env.ADMIN_USERNAME || 'admin').trim();
    const expectedPass = process.env.ADMIN_PASSWORD || 'Nyxora@2026';

    if (!safeEqual(username.toLowerCase(), expectedUser.toLowerCase()) || !safeEqual(password, expectedPass)) {
      return sendJson(res, 401, { error: 'Access denied. Invalid admin username or password.' });
    }

    const token = signToken({ role: 'admin', username: expectedUser }, 12 * 3600);
    setCookie(res, 'nexora_admin', token, 12 * 3600);
    return sendJson(res, 200, { ok: true, username: expectedUser });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Bad request' });
  }
};
