const { OAuth2Client } = require('google-auth-library');
const { signToken } = require('../_lib/crypto');
const { setCookie, clearCookie, readJsonBody, sendJson } = require('../_lib/http');
const { isAuthorizedVolunteer } = require('../_lib/store');

module.exports = async function handler(req, res) {
  if (req.method === 'DELETE') {
    clearCookie(res, 'nexora_volunteer');
    return sendJson(res, 200, { ok: true });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return sendJson(res, 503, {
      error: 'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID in Vercel Environment Variables.',
    });
  }

  try {
    const body = await readJsonBody(req);
    const credential = String(body.credential || '');
    if (!credential) {
      return sendJson(res, 400, { error: 'Missing Google credential token.' });
    }

    const client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    const payload = ticket.getPayload();
    const email = String(payload?.email || '').trim().toLowerCase();
    if (!email || !payload?.email_verified) {
      return sendJson(res, 401, { error: 'Google email is not verified.' });
    }

    const allowed = await isAuthorizedVolunteer(email);
    if (!allowed) {
      return sendJson(res, 403, {
        error: `${email} does not have Gate Volunteer permission. Ask the Admin to grant permission in the Admin Dashboard.`,
      });
    }

    const token = signToken({ role: 'volunteer', email }, 12 * 3600);
    setCookie(res, 'nexora_volunteer', token, 12 * 3600);
    return sendJson(res, 200, { ok: true, volunteer: { email } });
  } catch (err) {
    return sendJson(res, 401, { error: 'Google sign-in failed: ' + (err.message || 'Invalid token') });
  }
};
