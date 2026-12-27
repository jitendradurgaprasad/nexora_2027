const crypto = require('crypto');
const { signToken, verifyToken, extractRollFromMnrEmail } = require('../_lib/crypto');
const { setCookie, readJsonBody, sendJson } = require('../_lib/http');

async function sendResendEmail(toEmail, otp) {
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
      subject: 'NEXORA 2K27 — Your MNR University Verification Code',
      html: `<div style="font-family:sans-serif;padding:20px;background:#0b0712;color:#fff;border-radius:12px;">
        <h2 style="color:#ffb800;">NEXORA 2K27 — MNR UNIVERSITY</h2>
        <p>Your one-time verification code to access your Freshers Entry Pass is:</p>
        <p style="font-size:32px;font-weight:bold;letter-spacing:6px;color:#22d3ee;">${otp}</p>
        <p style="color:#aaa;font-size:12px;">Valid for 10 minutes. Pass can only be used once at the gate.</p>
      </div>`,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Email send failed: ${errText}`);
  }
  return true;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const action = body.action || 'request-otp';
    const check = extractRollFromMnrEmail(body.email);

    if (!check.valid) {
      return sendJson(res, 400, {
        error: 'Please enter a valid MNR University email (example: 26rbaim0001@mnruniversity.edu.in).',
      });
    }

    if (action === 'request-otp') {
      const otp = String(crypto.randomInt(100000, 999999));
      const codeHash = crypto.createHash('sha256').update(`${check.email}:${otp}`).digest('hex');
      const challengeToken = signToken({ email: check.email, rollNo: check.rollNo, codeHash }, 600);

      if (process.env.RESEND_API_KEY) {
        await sendResendEmail(check.email, otp);
        return sendJson(res, 200, {
          ok: true,
          challengeToken,
          delivery: 'email',
          message: `Verification code sent to ${check.email}.`,
        });
      }

      if (process.env.ALLOW_DEMO_OTP === 'false') {
        return sendJson(res, 503, {
          error: 'Email OTP delivery is disabled until RESEND_API_KEY is configured. Use Continue with Google.',
        });
      }

      // Preview / Demo OTP mode when no SMTP/Resend key is set yet
      return sendJson(res, 200, {
        ok: true,
        challengeToken,
        delivery: 'demo',
        demoOtp: otp,
        message: `Preview mode (no RESEND_API_KEY set): use OTP ${otp} for ${check.email}.`,
      });
    }

    if (action === 'verify-otp') {
      const otp = String(body.otp || '').trim();
      const challenge = verifyToken(String(body.challengeToken || ''));
      if (!challenge || challenge.email !== check.email) {
        return sendJson(res, 401, { error: 'OTP challenge expired or invalid. Request a new code.' });
      }
      const suppliedHash = crypto.createHash('sha256').update(`${check.email}:${otp}`).digest('hex');
      if (suppliedHash !== challenge.codeHash) {
        return sendJson(res, 401, { error: 'Incorrect verification code.' });
      }

      const sessionToken = signToken(
        {
          role: 'student',
          email: check.email,
          rollNo: check.rollNo,
          provider: 'email-otp',
        },
        24 * 3600
      );
      setCookie(res, 'nexora_student', sessionToken, 24 * 3600);

      return sendJson(res, 200, {
        ok: true,
        student: {
          email: check.email,
          rollNo: check.rollNo,
          provider: 'email-otp',
        },
      });
    }

    return sendJson(res, 400, { error: 'Unknown action' });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Verification failed' });
  }
};
