const { getSession, readJsonBody, sendJson } = require('../_lib/http');
const { getVolunteers, addVolunteer, removeVolunteer } = require('../_lib/store');

module.exports = async function handler(req, res) {
  const admin = getSession(req, 'nexora_admin');
  if (!admin || admin.role !== 'admin') {
    return sendJson(res, 401, { error: 'Admin authentication required.' });
  }

  if (req.method === 'GET') {
    const volunteers = await getVolunteers();
    return sendJson(res, 200, { volunteers });
  }

  try {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: 'Please enter a valid email address for the volunteer.' });
    }

    if (req.method === 'POST') {
      const record = await addVolunteer(email, admin.username || 'admin');
      const volunteers = await getVolunteers();
      return sendJson(res, 200, { ok: true, volunteer: record, volunteers });
    }

    if (req.method === 'DELETE') {
      await removeVolunteer(email);
      const volunteers = await getVolunteers();
      return sendJson(res, 200, { ok: true, volunteers });
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Volunteer update failed.' });
  }
};
