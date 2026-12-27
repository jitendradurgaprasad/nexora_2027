const { normalizeRollNo } = require('../_lib/crypto');
const { getSession, readJsonBody, sendJson } = require('../_lib/http');
const { getStudent, upsertStudent } = require('../_lib/store');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const session = getSession(req, 'nexora_student');
  if (!session || session.role !== 'student') {
    return sendJson(res, 401, { error: 'Student sign-in required.' });
  }

  try {
    const body = await readJsonBody(req);
    const requestedRoll = normalizeRollNo(body.rollNo || session.rollNo);
    if (requestedRoll !== normalizeRollNo(session.rollNo)) {
      return sendJson(res, 403, { error: 'You can only request a re-download for your own Roll No.' });
    }

    const record = await getStudent(requestedRoll);
    if (!record) {
      return sendJson(res, 404, { error: 'Student record not found in roster.' });
    }
    if (!record.passDownloaded) {
      return sendJson(res, 400, { error: 'You have not downloaded your pass yet.' });
    }
    if (record.scanned) {
      return sendJson(res, 409, { error: 'Pass already scanned at the gate. Re-download cannot be requested.' });
    }

    record.redownloadStatus = 'PENDING';
    record.redownloadRequestedAt = new Date().toISOString();
    record.updatedAt = new Date().toISOString();
    await upsertStudent(record);

    return sendJson(res, 200, {
      ok: true,
      redownloadStatus: 'PENDING',
      message: 'Re-download request sent to Admin. Once Admin accepts, click Unlock Pass again.',
    });
  } catch (err) {
    return sendJson(res, 500, { error: err.message || 'Failed to submit re-download request.' });
  }
};
