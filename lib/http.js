/** The local web server: serves the app's files and saves its data. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { version } = require('../package.json');

const ROOT = path.join(__dirname, '..');
const MAX_BODY = 100 * 1024 * 1024;

// Only these files can be opened from the browser. The database and backups can't.
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/shared.js': ['shared.js', 'text/javascript; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/LOGO.svg': ['LOGO.svg', 'image/svg+xml']
};

const HEADERS = {
  'Cache-Control': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  // The app may only talk to itself, so even injected code couldn't send data anywhere
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"
};

const fail = (status, message) => Object.assign(new Error(message), { status });

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size <= MAX_BODY) chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > MAX_BODY) return reject(fail(413, 'Too large'));
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (_) { reject(fail(400, 'Not valid JSON')); }
    });
    req.on('error', reject);
  });
}

function createServer(store) {
  const routes = {
    'GET /api/health': () => ({ ok: true, app: 'ski-nadja', version }),

    'GET /api/state': () => ({
      revision: store.revision,
      state: store.isEmpty() ? null : store.getState(),
      notice: store.notice
    }),

    'POST /api/changes': body => {
      const before = store.revision;
      const revision = store.applyChanges(body.changes);
      // Another window saved something in the meantime: send back the combined result
      const state = body.baseRevision === before ? undefined : store.getState();
      return { revision, state };
    },

    'POST /api/restore': body => ({ revision: store.restore(body.state) }),
    'POST /api/adopt': body => ({ result: store.adopt(body.state) })
  };

  async function handle(req, res) {
    const port = req.socket.localPort;
    const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
    // Refuse other websites that try to reach the app through the browser
    if (!hosts.includes(req.headers.host)) throw fail(403, 'Forbidden');
    const { origin } = req.headers;
    if (origin && !hosts.some(h => origin === `http://${h}`)) throw fail(403, 'Forbidden');

    const { pathname } = new URL(req.url, 'http://localhost');
    const route = routes[`${req.method} ${pathname}`];
    if (route) {
      let body;
      if (req.method === 'POST') {
        // Other sites can't send this type without permission, which they never get
        if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw fail(415, 'JSON only');
        body = await readJson(req);
        if (!body || typeof body !== 'object') throw fail(400, 'Bad request');
      }
      const payload = JSON.stringify(route(body));
      res.writeHead(200, { ...HEADERS, 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(payload);
    }

    const file = Object.hasOwn(FILES, pathname) && FILES[pathname];
    if (!file || !['GET', 'HEAD'].includes(req.method)) throw fail(404, 'Not found');
    const content = await fs.promises.readFile(path.join(ROOT, file[0]));
    res.writeHead(200, { ...HEADERS, 'Content-Type': file[1] });
    res.end(req.method === 'HEAD' ? undefined : content);
  }

  return http.createServer((req, res) => {
    handle(req, res).catch(err => {
      if (!err.status) console.error(`[${req.method} ${req.url}]`, err);
      if (res.headersSent) return res.destroy();
      res.writeHead(err.status || 500, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err.message }));
    });
  });
}

module.exports = { createServer };
