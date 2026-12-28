const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { Store } = require('../lib/store.js');
const { diffState, takeSnapshot, normalizeState } = require('../shared.js');

const quiet = { log: () => {} };
const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ski-'));
const T = Date.now() - 3600000;

const client = (id, extra) => ({ id, firstName: 'Тест', lastName: id, phone: '', cardNumber: '', notes: '', createdAt: T, ...extra });
const rental = (id, extra) => ({
  id, rentalNumber: 1, clientId: 'c_1', clientSnapshot: { firstName: 'Тест', lastName: '1', phone: '', cardNumber: '' },
  startTime: T, expectedReturnTime: T + 1000, actualReturnTime: null, status: 'active', totalAmount: 300, isPaid: false,
  paidAt: null, paymentMethod: null, notes: '', rentalCard: '', items: [{ category: 'skis', quantity: 1, pieceNotes: ['A1'] }], ...extra
});
const state = (over = {}) => ({
  isInitialized: true, collectedCsvClientsImported: true, clients: [client('c_1')], equipment: [], rentals: [rental('r_1')],
  settings: { currency: 'MKD', prices: { skis: 300 } }, ...over
});
const backups = (store, prefix) => store.listBackups().filter(b => b.name.startsWith(prefix));

test('data survives a restart exactly', () => {
  const dir = tempDir();
  let store = new Store(dir, quiet);
  assert.equal(store.isEmpty(), true);
  store.replaceAll(state());
  store.close();
  store = new Store(dir, quiet);
  assert.deepEqual(store.getState(), { ...normalizeState(state()) });
  store.close();
});

test('two windows changing different rentals both keep their changes', () => {
  const store = new Store(tempDir(), quiet);
  store.replaceAll(state({ rentals: [rental('r_1'), rental('r_2')] }));
  const [a, b] = [store.getState(), store.getState()];
  const [sa, sb] = [takeSnapshot(a), takeSnapshot(b)];
  a.rentals.find(r => r.id === 'r_1').isPaid = true;
  b.rentals.find(r => r.id === 'r_2').notes = 'втор прозорец';
  store.applyChanges(diffState(sa, a).changes);
  store.applyChanges(diffState(sb, b).changes);
  const { rentals } = store.getState();
  assert.equal(rentals.find(r => r.id === 'r_1').isPaid, true);
  assert.equal(rentals.find(r => r.id === 'r_2').notes, 'втор прозорец');
  store.close();
});

test('a bad record rejects the whole change', () => {
  const store = new Store(tempDir(), quiet);
  store.replaceAll(state());
  const before = store.getState();
  assert.throws(() => store.applyChanges({
    clients: { upsert: [client('c_ok')], remove: ['c_1'] },
    rentals: { upsert: [rental("x');alert(1)//")], remove: [] }
  }), { status: 400 });
  assert.deepEqual(store.getState(), before);
  store.close();
});

test('wiping and restoring make a backup first', () => {
  const store = new Store(tempDir(), quiet);
  const many = Array.from({ length: 10 }, (_, i) => client('c_' + i));
  store.replaceAll(state({ clients: many }));
  store.applyChanges({ clients: { upsert: [], remove: many.map(c => c.id) } });
  assert.equal(store.getState().clients.length, 0);
  const [saved] = backups(store, 'before-delete');
  const data = JSON.parse(fs.readFileSync(path.join(store.backupDir, saved.name), 'utf8'));
  assert.equal(data.clients.length, 10);
  store.restore(data);
  assert.equal(store.getState().clients.length, 10);
  assert.equal(backups(store, 'before-restore').length, 1);
  assert.throws(() => store.restore({ clients: 'x' }), { status: 400 });
  assert.equal(store.getState().clients.length, 10);
  store.close();
});

test('a damaged database is set aside and the newest backup is loaded', () => {
  const dir = tempDir();
  let store = new Store(dir, quiet);
  store.replaceAll(state());
  store.backup('auto');
  store.close();
  fs.writeFileSync(path.join(dir, 'ski_nadja.db'), 'x'.repeat(8192));
  store = new Store(dir, quiet);
  assert.equal(store.getState().rentals[0].id, 'r_1');
  assert.match(store.notice, /оштетена/);
  assert.ok(fs.readdirSync(dir).some(f => f.includes('.damaged-')));
  store.close();
});

test('old backups are cleaned up, and backups can be copied to a second place', () => {
  const dir = tempDir();
  const extra = tempDir();
  fs.writeFileSync(path.join(dir, 'config.json'), '\uFEFF' + JSON.stringify({ extraBackupDir: extra }));
  const store = new Store(dir, quiet);
  store.replaceAll(state());
  for (let i = 0; i < 60; i++) store.writeBackupFile('auto', state(), `auto-2026-01-01_00-00-${String(i).padStart(2, '0')}.json`);
  store.backup('auto');
  assert.equal(backups(store, 'auto-').length, 48);
  assert.equal(store.backup('auto'), null, 'nothing changed, so no new backup');
  assert.equal(fs.readdirSync(path.join(extra, 'SkiNadja-Backups')).filter(f => f.startsWith('auto-')).length, 48);
  store.close();
});

test('loads data from both old servers: newest is used, the other becomes a backup', () => {
  const root = tempDir();
  fs.mkdirSync(path.join(root, 'data'));
  fs.mkdirSync(path.join(root, 'server'));
  const blob = new DatabaseSync(path.join(root, 'data', 'ski_nadja.db'));
  blob.exec('CREATE TABLE store (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  blob.prepare('INSERT INTO store VALUES (?, ?)').run('ski_rent_pro_db_v1', JSON.stringify(state({ rentals: [rental('r_old', { startTime: T - 99999999 })], clients: [] })));
  blob.close();
  const tables = new DatabaseSync(path.join(root, 'server', 'ski_nadja.db'));
  tables.exec(`
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE clients (id TEXT, firstName TEXT, lastName TEXT, phone TEXT, cardNumber TEXT, notes TEXT, createdAt INTEGER);
    CREATE TABLE equipment (id TEXT, category TEXT, pricePerDay REAL, enabled INTEGER, totalQty INTEGER, rentedQty INTEGER);
    CREATE TABLE rentals (id TEXT, clientId TEXT, clientSnapshot TEXT, startTime INTEGER, status TEXT, totalAmount REAL, isPaid INTEGER, items TEXT);
    INSERT INTO meta VALUES ('isInitialized', 'true'); INSERT INTO settings VALUES ('closingTime', '"16:30"');
    INSERT INTO equipment VALUES ('cat_skis', 'skis', 350, 0, 7, 1);`);
  tables.prepare('INSERT INTO rentals VALUES (?,?,?,?,?,?,?,?)').run('r_new', 'c_1', '{"firstName":"Ана"}', T, 'active', 350, 1, '[{"category":"skis","quantity":1}]');
  tables.close();

  const store = new Store(tempDir(), { ...quiet, legacyRoot: root });
  const s = store.getState();
  assert.deepEqual(s.rentals.map(r => [r.id, r.isPaid, r.clientSnapshot.firstName, r.items.length]), [['r_new', true, 'Ана', 1]]);
  assert.deepEqual([s.equipment[0].enabled, s.equipment[0].totalQty, s.settings.closingTime], [false, 7, '16:30']);
  assert.equal(backups(store, 'old-server').length, 1);
  store.close();
});

test('browser data: imported when newer, archived when older, sample data never wins', () => {
  const store = new Store(tempDir(), quiet);
  const sample = state({ clients: [client('c1'), client('csv_5')], rentals: [rental('r_1001')] });
  assert.equal(store.adopt(sample), 'imported', 'nothing here yet, so keep what the shop was seeing');
  assert.equal(store.adopt(state()), 'imported', 'real use wins over sample data');
  assert.equal(store.adopt(sample), 'ignored');
  assert.equal(store.adopt(state()), 'ignored', 'same data again');
  const older = state({ clients: [], rentals: [rental('r_0', { startTime: T - 5000 })] });
  assert.equal(store.adopt(older), 'archived');
  assert.equal(store.getState().rentals[0].id, 'r_1');
  assert.equal(backups(store, 'old-browser').length, 1);
  store.close();
});

test('cleaning keeps links, unknown fields and duplicate records', () => {
  const s = normalizeState(state({
    clients: [client("a'b"), client('c_2'), client('c_2', { firstName: 'Друг' }), null],
    rentals: [rental('r_1', { clientId: "a'b", totalAmount: '450', clientSnapshot: null, future: 1 })]
  }));
  assert.equal(s.clients.length, 3);
  assert.equal(new Set(s.clients.map(c => c.id)).size, 3);
  assert.equal(s.rentals[0].clientId, s.clients[0].id);
  assert.deepEqual([s.rentals[0].totalAmount, s.rentals[0].clientSnapshot.firstName, s.rentals[0].future], [450, '', 1]);
});
