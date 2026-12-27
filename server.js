const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 3000);
const ROOT = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const API_ROUTES = {
  '/api/config': './api/config.js',
  '/api/admin/login': './api/admin/login.js',
  '/api/admin/roster': './api/admin/roster.js',
  '/api/admin/volunteers': './api/admin/volunteers.js',
  '/api/auth/google': './api/auth/google.js',
  '/api/auth/volunteer': './api/auth/volunteer.js',
  '/api/auth/session': './api/auth/session.js',
  '/api/pass/issue': './api/pass/issue.js',
  '/api/pass/request-redownload': './api/pass/request-redownload.js',
  '/api/pass/verify': './api/pass/verify.js',
};

const server = http.createServer(async (req, res) => {
  let urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/volunteer') urlPath = '/volunteer.html';
  if (urlPath === '/privacy') urlPath = '/privacy.html';
  if (urlPath === '/terms') urlPath = '/terms.html';

  if (API_ROUTES[urlPath]) {
    try {
      const handler = require(API_ROUTES[urlPath]);
      await handler(req, res);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message || 'Server error' }));
    }
    return;
  }

  let filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(ROOT)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.statusCode = 404;
    res.end('Not found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`NEXORA 2K27 server listening on http://localhost:${PORT}`);
});
