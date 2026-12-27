const { sendJson } = require('./_lib/http');
const { getStorageMode } = require('./_lib/store');

module.exports = async function handler(req, res) {
  return sendJson(res, 200, {
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    storageMode: getStorageMode(),
    emailOtpProvider: process.env.RESEND_API_KEY ? 'resend' : 'demo',
    usingDefaultAdminPass: !process.env.ADMIN_PASSWORD,
    hasCustomPassSecret: Boolean(process.env.PASS_SECRET),
  });
};
