const crypto = require('crypto');
const QRCode = require('qrcode');
const {
  encryptQrPayload,
  normalizeRollNo,
  normalizeYear,
  feeForYear,
} = require('../_lib/crypto');
const { getSession, readJsonBody, sendJson } = require('../_lib/http');
const { getStudent, upsertStudent } = require('../_lib/store');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const session = getSession(req, 'nexora_student');
  if (!session || session.role !== 'student') {
    return sendJson(res, 401, {
      error: 'Please log in with your @mnruniversity.edu.in email or Continue with Google first.',
    });
  }

  try {
    const body = await readJsonBody(req);
    const requestedRoll = normalizeRollNo(body.rollNo);
    const requestedYear = normalizeYear(body.year);

    if (!requestedRoll) {
      return sendJson(res, 400, { error: 'Please enter your Roll No.' });
    }

    // Strict identity match: Roll No MUST match the prefix before @ in their MNR email
    if (requestedRoll !== normalizeRollNo(session.rollNo)) {
      return sendJson(res, 403, {
        error: `Roll No mismatch! You signed in as ${session.email} (Roll No: ${session.rollNo}). You can only download your own pass.`,
      });
    }

    const record = await getStudent(requestedRoll);
    if (!record) {
      return sendJson(res, 404, {
        error: `Roll No "${requestedRoll}" was not found in the CR/Admin Excel roster yet. Contact your respected CR's.`,
      });
    }

    if (record.feesStatus !== 'PAID') {
      return sendJson(res, 403, {
        error: `Fees status for ${record.name} (${record.rollNo}) is currently ${record.feesStatus}. Only students who paid their fees to their respected CR's can download an entry pass.`,
      });
    }

    if (normalizeYear(record.year) !== requestedYear) {
      return sendJson(res, 400, {
        error: `Year mismatch: Admin roster lists ${record.rollNo} under ${record.year}, not ${requestedYear}.`,
      });
    }

    // Assign persistent unique passId per paid student
    if (!record.passId) {
      record.passId = `NX27-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      record.updatedAt = new Date().toISOString();
      await upsertStudent(record);
    }

    const feeAmount = feeForYear(record.year);
    const encryptedPayload = encryptQrPayload({
      v: 1,
      pid: record.passId,
      r: record.rollNo,
      y: record.year,
      f: feeAmount,
      iat: Math.floor(Date.now() / 1000),
    });

    const qrDataUrl = await QRCode.toDataURL(encryptedPayload, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320,
      color: {
        dark: '#090612',
        light: '#ffffff',
      },
    });

    return sendJson(res, 200, {
      ok: true,
      warning: 'ONLY CAN BE USED ONCE',
      pass: {
        passId: record.passId,
        rollNo: record.rollNo,
        email: record.email,
        name: record.name,
        department: record.department,
        year: record.year,
        feesStatus: record.feesStatus,
        feeAmount,
        scanned: Boolean(record.scanned),
        scannedAt: record.scannedAt || null,
        encryptedToken: encryptedPayload,
        qrDataUrl,
      },
    });
  } catch (err) {
    return sendJson(res, 500, { error: err.message || 'Failed to issue entry pass.' });
  }
};
