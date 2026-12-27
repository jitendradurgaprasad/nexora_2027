const { OAuth2Client } = require('google-auth-library');
const { signToken, extractRollFromMnrEmail } = require('../_lib/crypto');
const { setCookie, readJsonBody, sendJson } = require('../_lib/http');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return sendJson(res, 503, {
      error: 'GOOGLE_CLIENT_ID is not configured on the server yet. Add it in Vercel Environment Variables or use University Email OTP login.',
    });
  }

  try {
    const body = await readJsonBody(req);
    const credential = String(body.credential || '');
    if (!credential) {
      return sendJson(res, 400, { error: 'Missing Google ID token.' });
    }

    const client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    const payload = ticket.getPayload();

    if (!payload || !payload.email || !payload.email_verified) {
      return sendJson(res, 401, { error: 'Google account email is not verified.' });
    }

    const check = extractRollFromMnrEmail(payload.email);
    if (!check.valid) {
      return sendJson(res, 403, {
        error: `Access denied for ${payload.email}. Only @mnruniversity.edu.in college emails are allowed.`,
      });
    }

    const sessionToken = signToken(
      {
        role: 'student',
        email: check.email,
        rollNo: check.rollNo,
        name: payload.name || check.rollNo.toUpperCase(),
        provider: 'google',
      },
      24 * 3600
    );
    setCookie(res, 'nexora_student', sessionToken, 24 * 3600);

    return sendJson(res, 200, {
      ok: true,
      student: {
        email: check.email,
        rollNo: check.rollNo,
        name: payload.name || '',
        provider: 'google',
      },
    });
  } catch (err) {
    return sendJson(res, 401, { error: 'Google sign-in verification failed: ' + (err.message || 'Invalid token') });
  }
};
