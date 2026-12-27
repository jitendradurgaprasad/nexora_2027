const { sendJson } = require('./_lib/http');
const { getStorageMode } = require('./_lib/store');

module.exports = async function handler(req, res) {
  return sendJson(res, 200, {
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    storageMode: getStorageMode(),
    hasCustomPassSecret: Boolean(process.env.PASS_SECRET),
  });
};
