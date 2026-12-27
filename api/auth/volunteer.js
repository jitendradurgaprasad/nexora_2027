const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const { signToken, verifyToken } = require('../_lib/crypto');
const { setCookie, clearCookie, readJsonBody, sendJson } = require('../_lib/http');
const { isAuthorizedVolunteer } = require('../_lib/store');

async function sendVolunteerOtpEmail(toEmail, otp) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;
  const from = process.env.EMAIL_FROM || 'NEXORA 2K27 <onboarding@resend.dev>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [toEmail],
      subject: 'NEXORA 2K27 — Volunteer Gate Scanner Login Code',
      html: `<div style="font-family:sans-serif;padding:20px;background:#0b0712;color:#fff;border-radius:12px;">
        <h2 style="color:#22d3ee;">NEXORA 2K27 — GATE VOLUNTEER ACCESS</h2>
        <p>Your verification code for the Volunteer QR Scanner page is:</p>
        <p style="font-size:32px;font-weight:bold;letter-spacing:6px;color:#ffb800;">${otp}</p>
      </div>`,
    }),
  });
  if (!res.ok) throw new Error('Failed to send volunteer verification email.');
  return true;
}

module.exports = async function handler(req, res) {
  if (req.method === 'DELETE') {
    clearCookie(res, 'nexora_volunteer');
    return sendJson(res, 200, { ok: true });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const action = body.action || 'request-otp';

    if (action === 'google') {
      const clientId = process.env.GOOGLE_CLIENT_ID;
      if (!clientId) {
        return sendJson(res, 503, { error: 'GOOGLE_CLIENT_ID is not configured yet.' });
      }
      const client = new OAuth2Client(clientId);
      const ticket = await client.verifyIdToken({
        idToken: String(body.credential || ''),
        audience: clientId,
      });
      const payload = ticket.getPayload();
      const email = String(payload?.email || '').trim().toLowerCase();
      if (!email || !payload?.email_verified) {
        return sendJson(res, 401, { error: 'Google email not verified.' });
      }
      const allowed = await isAuthorizedVolunteer(email);
      if (!allowed) {
        return sendJson(res, 403, {
          error: `${email} does not have Gate Volunteer permission. Ask the Admin to grant access in the Admin Dashboard.`,
        });
      }
      const token = signToken({ role: 'volunteer', email }, 12 * 3600);
      setCookie(res, 'nexora_volunteer', token, 12 * 3600);
      return sendJson(res, 200, { ok: true, volunteer: { email } });
    }

    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: 'Enter a valid email address.' });
    }

    const allowed = await isAuthorizedVolunteer(email);
    if (!allowed) {
      return sendJson(res, 403, {
        error: `${email} is not authorized by Admin for Gate QR scanning.`,
      });
    }

    if (action === 'request-otp') {
      const otp = String(crypto.randomInt(100000, 999999));
      const codeHash = crypto.createHash('sha256').update(`vol:${email}:${otp}`).digest('hex');
      const challengeToken = signToken({ role: 'vol-otp', email, codeHash }, 600);

      if (process.env.RESEND_API_KEY) {
        await sendVolunteerOtpEmail(email, otp);
        return sendJson(res, 200, {
          ok: true,
          challengeToken,
          delivery: 'email',
          message: `Verification code sent to ${email}.`,
        });
      }

      if (process.env.ALLOW_DEMO_OTP === 'false') {
        return sendJson(res, 503, { error: 'Email OTP disabled; use Continue with Google.' });
      }

      return sendJson(res, 200, {
        ok: true,
        challengeToken,
        delivery: 'demo',
        demoOtp: otp,
        message: `Authorized volunteer confirmed! Preview code: ${otp}`,
      });
    }

    if (action === 'verify-otp') {
      const otp = String(body.otp || '').trim();
      const challenge = verifyToken(String(body.challengeToken || ''));
      if (!challenge || challenge.role !== 'vol-otp' || challenge.email !== email) {
        return sendJson(res, 401, { error: 'Verification code expired or invalid.' });
      }
      const suppliedHash = crypto.createHash('sha256').update(`vol:${email}:${otp}`).digest('hex');
      if (suppliedHash !== challenge.codeHash) {
        return sendJson(res, 401, { error: 'Incorrect verification code.' });
      }

      const token = signToken({ role: 'volunteer', email }, 12 * 3600);
      setCookie(res, 'nexora_volunteer', token, 12 * 3600);
      return sendJson(res, 200, { ok: true, volunteer: { email } });
    }

    return sendJson(res, 400, { error: 'Unknown action.' });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Volunteer auth failed.' });
  }
};
