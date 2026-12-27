const { signToken } = require('../_lib/crypto');
const { setCookie, clearCookie, getSession, readJsonBody, sendJson } = require('../_lib/http');

const DEFAULT_DEV_PASS = 'NEXORA-CR-2K27';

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
    const username = String(body.username || 'admin').trim();
    const password = String(body.password || '');

    const expectedUser = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
    const expectedPass = process.env.ADMIN_PASSWORD || DEFAULT_DEV_PASS;

    if (username.toLowerCase() !== expectedUser || password !== expectedPass) {
      return sendJson(res, 401, { error: 'Invalid CR / Admin credentials.' });
    }

    const token = signToken({ role: 'admin', username }, 12 * 3600);
    setCookie(res, 'nexora_admin', token, 12 * 3600);
    return sendJson(res, 200, {
      ok: true,
      username,
      usingDefaultAdminPass: !process.env.ADMIN_PASSWORD,
    });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Bad request' });
  }
};
