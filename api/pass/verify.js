const { decryptQrPayload, normalizeRollNo } = require('../_lib/crypto');
const { getSession, readJsonBody, sendJson } = require('../_lib/http');
const { claimPassScan } = require('../_lib/store');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const admin = getSession(req, 'nexora_admin');
  if (!admin || admin.role !== 'admin') {
    return sendJson(res, 401, {
      error: 'Gate Scanner locked! Please log in via the CR / Admin Login at the top of the page to verify passes.',
    });
  }

  try {
    const body = await readJsonBody(req);
    const qrToken = String(body.qrToken || '').trim();
    if (!qrToken) {
      return sendJson(res, 400, { error: 'No QR payload provided.' });
    }

    const decrypted = decryptQrPayload(qrToken);
    if (!decrypted || !decrypted.pid || !decrypted.r) {
      return sendJson(res, 400, {
        status: 'INVALID',
        message: 'INVALID OR TAMPERED QR CODE — ACCESS DENIED',
      });
    }

    const result = await claimPassScan(normalizeRollNo(decrypted.r), decrypted.pid);

    if (result.outcome === 'NOT_FOUND' || result.outcome === 'PASS_MISMATCH') {
      return sendJson(res, 404, {
        status: 'INVALID',
        message: 'PASS NOT RECOGNIZED IN OFFICIAL ROSTER — ACCESS DENIED',
      });
    }

    if (result.outcome === 'UNPAID') {
      return sendJson(res, 403, {
        status: 'UNPAID',
        message: 'FEES STATUS IS NOT PAID — ACCESS DENIED',
      });
    }

    if (result.outcome === 'ALREADY_SCANNED') {
      return sendJson(res, 409, {
        status: 'ALREADY_SCANNED',
        message: 'ALREADY SCANNED — ENTRY DENIED (PASS CAN ONLY BE USED ONCE)',
        scannedAt: result.scannedAt,
        student: result.student || null,
      });
    }

    return sendJson(res, 200, {
      status: 'GRANTED',
      message: 'ENTRY GRANTED — WELCOME TO NEXORA 2K27!',
      scannedAt: result.scannedAt,
      student: result.student,
    });
  } catch (err) {
    return sendJson(res, 500, { error: err.message || 'Verification failed.' });
  }
};
