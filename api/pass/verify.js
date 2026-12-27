const { decryptQrPayload, normalizeRollNo, formatYearLabel } = require('../_lib/crypto');
const { getSession, readJsonBody, sendJson } = require('../_lib/http');
const { claimPassScan, isAuthorizedVolunteer } = require('../_lib/store');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const admin = getSession(req, 'nexora_admin');
  const volunteer = getSession(req, 'nexora_volunteer');
  const isAdmin = Boolean(admin && admin.role === 'admin');
  let isVolunteer = false;

  if (!isAdmin && volunteer && volunteer.role === 'volunteer') {
    isVolunteer = await isAuthorizedVolunteer(volunteer.email);
  }

  if (!isAdmin && !isVolunteer) {
    return sendJson(res, 401, {
      error: 'Gate Scanner locked! Sign in as Admin or an authorized Gate Volunteer to scan QR passes.',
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

    const scannerId = isAdmin ? `admin:${admin.username}` : `volunteer:${volunteer.email}`;
    const result = await claimPassScan(normalizeRollNo(decrypted.r), decrypted.pid, scannerId);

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

    // Minimal payload for volunteers (no roster/email exposure)
    const minimalStudent = result.student
      ? {
          name: result.student.name,
          year: formatYearLabel(result.student.year),
          department: result.student.department,
          feesStatus: result.student.feesStatus,
          feeAmount: result.student.feeAmount,
          ...(isAdmin ? { rollNo: result.student.rollNo } : {}),
        }
      : null;

    if (result.outcome === 'ALREADY_SCANNED') {
      return sendJson(res, 409, {
        status: 'ALREADY_SCANNED',
        message: 'ALREADY SCANNED — ENTRY DENIED (PASS CAN ONLY BE USED ONCE)',
        scannedAt: result.scannedAt,
        student: minimalStudent,
      });
    }

    return sendJson(res, 200, {
      status: 'GRANTED',
      message: 'ENTRY GRANTED — WELCOME TO NEXORA 2K27!',
      scannedAt: result.scannedAt,
      student: minimalStudent,
    });
  } catch (err) {
    return sendJson(res, 500, { error: err.message || 'Verification failed.' });
  }
};
