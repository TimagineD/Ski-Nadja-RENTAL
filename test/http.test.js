const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { Store } = require('../lib/store.js');
const { createServer } = require('../lib/http.js');

let store, server, port;
test.before(async () => {
  store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'ski-')), { log: () => {} });
  server = createServer(store);
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  port = server.address().port;
});
test.after(() => { server.close(); store.close(); });

function request(url, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: url, method, headers: { host: `localhost:${port}`, ...headers } }, res => {
      let data = '';
      res.on('data', d => { data += d; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data }));
    });
    req.on('error', reject);
    req.end(body);
  });
}
const post = (url, body, headers = {}) =>
  request(url, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } });

test('serves the app, and nothing else from the folder', async () => {
  for (const url of ['/', '/app.js', '/shared.js', '/styles.css', '/LOGO.svg']) {
    assert.equal((await request(url)).status, 200, url);
  }
  for (const url of ['/server.js', '/package.json', '/data/ski_nadja.db', '/../package.json', '/.git/config', '/__proto__', '/%2e%2e/x']) {
    assert.equal((await request(url)).status, 404, url);
  }
});

test('other websites are refused', async () => {
  assert.equal((await request('/api/state', { headers: { host: 'evil.example' } })).status, 403);
  assert.equal((await post('/api/changes', { changes: {} }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/changes', { changes: {} }, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await request('/api/state')).headers['access-control-allow-origin'], undefined);
});

test('saves changes and reports what another window saved', async () => {
  const client = id => ({ id, firstName: id });
  const first = JSON.parse((await post('/api/changes', { baseRevision: 0, changes: { clients: { upsert: [client('c_1')], remove: [] } } })).data);
  assert.equal(first.state, undefined);
  const stale = JSON.parse((await post('/api/changes', { baseRevision: 0, changes: { clients: { upsert: [client('c_2')], remove: [] } } })).data);
  assert.deepEqual(stale.state.clients.map(c => c.id).sort(), ['c_1', 'c_2']);
  assert.equal((await post('/api/changes', {})).status, 400);
  assert.equal((await request('/api/changes', { method: 'POST', body: '{', headers: { 'content-type': 'application/json' } })).status, 400);
});
