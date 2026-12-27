const { getSession, clearCookie, sendJson } = require('../_lib/http');

module.exports = async function handler(req, res) {
  if (req.method === 'DELETE') {
    clearCookie(res, 'nexora_student');
    return sendJson(res, 200, { ok: true });
  }

  const student = getSession(req, 'nexora_student');
  const admin = getSession(req, 'nexora_admin');

  return sendJson(res, 200, {
    student: student && student.role === 'student'
      ? { email: student.email, rollNo: student.rollNo, name: student.name || '', provider: student.provider }
      : null,
    admin: admin && admin.role === 'admin' ? { username: admin.username } : null,
  });
};
