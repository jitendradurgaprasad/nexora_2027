const { signToken, extractRollFromMnrEmail } = require('../_lib/crypto');
const { verifyGoogleAuth } = require('../_lib/googleVerify');
const { setCookie, readJsonBody, sendJson } = require('../_lib/http');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return sendJson(res, 503, {
      error: 'GOOGLE_CLIENT_ID is not configured on the server yet.',
    });
  }

  try {
    const body = await readJsonBody(req);
    const { email, name } = await verifyGoogleAuth(
      { credential: body.credential, accessToken: body.accessToken },
      clientId
    );

    const check = extractRollFromMnrEmail(email);
    if (!check.valid) {
      return sendJson(res, 403, {
        error: `Access denied for ${email}. Please choose your @mnruniversity.edu.in college email.`,
      });
    }

    const sessionToken = signToken(
      {
        role: 'student',
        email: check.email,
        rollNo: check.rollNo,
        name: name || check.rollNo.toUpperCase(),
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
        name: name || '',
        provider: 'google',
      },
    });
  } catch (err) {
    return sendJson(res, 401, { error: 'Google sign-in failed: ' + (err.message || 'Invalid token') });
  }
};
