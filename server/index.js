/**
 * Ski Nadja Rental — Local SQLite Backend (Option A)
 * --------------------------------------------------
 * Runs on http://localhost:3737
 * Serves index.html and handles all data via REST API.
 * Data is stored in ./ski_nadja.db (SQLite file — safe to copy/move/backup).
 *
 * API endpoints:
 *   GET  /api/state          → full state (clients, equipment, rentals, settings, flags)
 *   POST /api/state          → save full state atomically
 *   POST /api/backup         → save & download a JSON backup file
 *   POST /api/import         → import a JSON backup file (replaces everything)
 *   GET  /api/health         → server & DB health check
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

// ─── Config ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3737;
const HOST = process.env.HOST || '127.0.0.1';
const DB_PATH = path.join(__dirname, 'ski_nadja.db');
const BACKUP_DIR = path.join(__dirname, 'backups');
const FRONTEND_DIR = path.join(__dirname, '..');

// ─── Ensure backup directory exists ───────────────────────────────────────────
if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });

// ─── Database setup ───────────────────────────────────────────────────────────
const db = new DatabaseSync(DB_PATH);

// Enable WAL mode for crash safety and fast writes
db.exec('PRAGMA journal_mode = WAL;');

let _txDepth = 0;
function transaction(fn) {
  return (arg) => {
    const isOuter = _txDepth === 0;
    if (isOuter) db.exec('BEGIN IMMEDIATE');
    _txDepth++;
    try {
      const result = fn(arg);
      _txDepth--;
      if (isOuter) db.exec('COMMIT');
      return result;
    } catch (err) {
      _txDepth--;
      if (isOuter) {
        try { db.exec('ROLLBACK'); } catch (_) {}
      }
      throw err;
    }
  };
}

// Create tables matching index.html's exact data model
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS clients (
    id         TEXT PRIMARY KEY,
    firstName  TEXT NOT NULL DEFAULT '',
    lastName   TEXT NOT NULL DEFAULT '',
    phone      TEXT NOT NULL DEFAULT '',
    cardNumber TEXT NOT NULL DEFAULT '',
    notes      TEXT NOT NULL DEFAULT '',
    createdAt  INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS equipment (
    id               TEXT PRIMARY KEY,
    code             TEXT NOT NULL DEFAULT '',
    category         TEXT NOT NULL DEFAULT '',
    name             TEXT NOT NULL DEFAULT '',
    size             TEXT NOT NULL DEFAULT '',
    pricePerDay      REAL NOT NULL DEFAULT 0,
    status           TEXT NOT NULL DEFAULT 'available',
    enabled          INTEGER NOT NULL DEFAULT 1,
    timesRentedCount INTEGER NOT NULL DEFAULT 0,
    totalQty         INTEGER NOT NULL DEFAULT 1,
    rentedQty        INTEGER NOT NULL DEFAULT 0,
    notes            TEXT NOT NULL DEFAULT '',
    createdAt        INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS rentals (
    id                 TEXT PRIMARY KEY,
    rentalNumber       INTEGER,
    clientId           TEXT NOT NULL DEFAULT '',
    clientSnapshot     TEXT NOT NULL DEFAULT '{}',
    startTime          INTEGER NOT NULL DEFAULT 0,
    expectedReturnTime INTEGER,
    actualReturnTime   INTEGER,
    status             TEXT NOT NULL DEFAULT 'active',
    totalAmount        REAL NOT NULL DEFAULT 0,
    isPaid             INTEGER NOT NULL DEFAULT 0,
    paidAt             INTEGER,
    paymentMethod      TEXT,
    notes              TEXT NOT NULL DEFAULT '',
    rentalCard         TEXT NOT NULL DEFAULT '',
    items              TEXT NOT NULL DEFAULT '[]'
  );
`);

// Ensure new columns exist on existing databases
const eqCols = db.prepare('PRAGMA table_info(equipment)').all().map(c => c.name);
if (!eqCols.includes('totalQty')) {
  db.exec('ALTER TABLE equipment ADD COLUMN totalQty INTEGER NOT NULL DEFAULT 1');
}
if (!eqCols.includes('rentedQty')) {
  db.exec('ALTER TABLE equipment ADD COLUMN rentedQty INTEGER NOT NULL DEFAULT 0');
}
const rentalCols = db.prepare('PRAGMA table_info(rentals)').all().map(c => c.name);
if (!rentalCols.includes('rentalCard')) {
  db.exec("ALTER TABLE rentals ADD COLUMN rentalCard TEXT NOT NULL DEFAULT ''");
}

// ─── Row Mappers ──────────────────────────────────────────────────────────────

function rowToClient(row) {
  if (!row) return null;
  return {
    id: row.id,
    firstName: row.firstName || '',
    lastName: row.lastName || '',
    phone: row.phone || '',
    cardNumber: row.cardNumber || '',
    notes: row.notes || '',
    createdAt: row.createdAt || 0,
  };
}

function rowToEquipment(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code || '',
    category: row.category || '',
    name: row.name || '',
    size: row.size || '',
    pricePerDay: row.pricePerDay ?? 0,
    status: row.status || 'available',
    enabled: row.enabled === 1 || row.enabled === true,
    timesRentedCount: row.timesRentedCount || 0,
    totalQty: row.totalQty ?? 1,
    rentedQty: row.rentedQty ?? 0,
    notes: row.notes || '',
    createdAt: row.createdAt || 0,
  };
}

function rowToRental(row) {
  if (!row) return null;
  let items = [];
  let clientSnapshot = {};
  try { items = JSON.parse(row.items || '[]'); } catch (_) {}
  try { clientSnapshot = JSON.parse(row.clientSnapshot || '{}'); } catch (_) {}
  return {
    id: row.id,
    rentalNumber: row.rentalNumber ?? null,
    clientId: row.clientId || '',
    clientSnapshot,
    startTime: row.startTime || 0,
    expectedReturnTime: row.expectedReturnTime ?? null,
    actualReturnTime: row.actualReturnTime ?? null,
    status: row.status || 'active',
    totalAmount: row.totalAmount ?? 0,
    isPaid: row.isPaid === 1 || row.isPaid === true,
    paidAt: row.paidAt ?? null,
    paymentMethod: row.paymentMethod ?? null,
    notes: row.notes || '',
    rentalCard: row.rentalCard || '',
    items,
  };
}

function getKeyValueTable(table) {
  const rows = db.prepare(`SELECT key, value FROM ${table}`).all();
  const obj = {};
  for (const r of rows) {
    try { obj[r.key] = JSON.parse(r.value); } catch (_) { obj[r.key] = r.value; }
  }
  return obj;
}

function saveKeyValueTable(table, obj) {
  const upsert = db.prepare(`INSERT OR REPLACE INTO ${table} (key, value) VALUES (?, ?)`);
  const saveAll = transaction((data) => {
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) upsert.run(k, JSON.stringify(v));
    }
  });
  saveAll(obj);
}

function getFullState() {
  const meta = getKeyValueTable('meta');
  const settings = getKeyValueTable('settings');
  return {
    isInitialized: !!meta.isInitialized,
    collectedCsvClientsImported: !!meta.collectedCsvClientsImported,
    clients: db.prepare('SELECT * FROM clients').all().map(rowToClient),
    equipment: db.prepare('SELECT * FROM equipment').all().map(rowToEquipment),
    rentals: db.prepare('SELECT * FROM rentals').all().map(rowToRental),
    settings,
  };
}

// Full atomic state replacement (used by POST /api/state and POST /api/import)
const replaceState = transaction((state) => {
  // Meta flags
  db.prepare('DELETE FROM meta').run();
  saveKeyValueTable('meta', {
    isInitialized: !!state.isInitialized,
    collectedCsvClientsImported: !!state.collectedCsvClientsImported,
  });

  // Settings
  db.prepare('DELETE FROM settings').run();
  if (state.settings && typeof state.settings === 'object') {
    saveKeyValueTable('settings', state.settings);
  }

  // Clients
  db.prepare('DELETE FROM clients').run();
  const insClient = db.prepare(`
    INSERT OR REPLACE INTO clients (id, firstName, lastName, phone, cardNumber, notes, createdAt)
    VALUES (@id, @firstName, @lastName, @phone, @cardNumber, @notes, @createdAt)
  `);
  for (const c of (state.clients || [])) {
    insClient.run({
      id: c.id,
      firstName: c.firstName ?? c.first ?? '',
      lastName: c.lastName ?? c.last ?? '',
      phone: c.phone || '',
      cardNumber: c.cardNumber ?? c.card ?? '',
      notes: c.notes || '',
      createdAt: c.createdAt || Date.now(),
    });
  }

  // Equipment
  db.prepare('DELETE FROM equipment').run();
  const insEq = db.prepare(`
    INSERT OR REPLACE INTO equipment
      (id, code, category, name, size, pricePerDay, status, enabled, timesRentedCount, totalQty, rentedQty, notes, createdAt)
    VALUES
      (@id, @code, @category, @name, @size, @pricePerDay, @status, @enabled, @timesRentedCount, @totalQty, @rentedQty, @notes, @createdAt)
  `);
  for (const e of (state.equipment || [])) {
    insEq.run({
      id: e.id,
      code: e.code || '',
      category: e.category ?? e.cat ?? '',
      name: e.name || '',
      size: e.size || '',
      pricePerDay: e.pricePerDay ?? e.price ?? 0,
      status: e.status || 'available',
      enabled: e.enabled !== false ? 1 : 0,
      timesRentedCount: e.timesRentedCount ?? e.timesRented ?? 0,
      totalQty: e.totalQty ?? 1,
      rentedQty: e.rentedQty ?? (e.status === 'rented' ? 1 : 0),
      notes: e.notes ?? e.comment ?? '',
      createdAt: e.createdAt || Date.now(),
    });
  }

  // Rentals
  db.prepare('DELETE FROM rentals').run();
  const insRental = db.prepare(`
    INSERT OR REPLACE INTO rentals
      (id, rentalNumber, clientId, clientSnapshot, startTime, expectedReturnTime, actualReturnTime, status, totalAmount, isPaid, paidAt, paymentMethod, notes, rentalCard, items)
    VALUES
      (@id, @rentalNumber, @clientId, @clientSnapshot, @startTime, @expectedReturnTime, @actualReturnTime, @status, @totalAmount, @isPaid, @paidAt, @paymentMethod, @notes, @rentalCard, @items)
  `);
  for (const r of (state.rentals || [])) {
    insRental.run({
      id: r.id,
      rentalNumber: r.rentalNumber ?? r.no ?? null,
      clientId: r.clientId || '',
      clientSnapshot: JSON.stringify(r.clientSnapshot || {}),
      startTime: r.startTime ?? r.start ?? 0,
      expectedReturnTime: r.expectedReturnTime ?? r.expected ?? null,
      actualReturnTime: r.actualReturnTime ?? r.closedAt ?? null,
      status: r.status || 'active',
      totalAmount: r.totalAmount ?? r.total ?? 0,
      isPaid: (r.isPaid ?? r.paid) ? 1 : 0,
      paidAt: r.paidAt ?? null,
      paymentMethod: r.paymentMethod ?? r.payMethod ?? null,
      notes: r.notes ?? r.note ?? '',
      rentalCard: r.rentalCard || '',
      items: JSON.stringify(r.items || []),
    });
  }
});

// ─── Express App ──────────────────────────────────────────────────────────────
const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb', strict: false }));

// Serve index.html and static assets from parent directory
app.use(express.static(FRONTEND_DIR));

// ── Full state endpoints ──────────────────────────────────────────────────────

app.get('/api/state', (req, res) => {
  try {
    res.json(getFullState());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/state', (req, res) => {
  try {
    replaceState(req.body);
    res.json({ ok: true });
  } catch (e) {
    console.error('Save state error:', e);
    res.status(500).json({ error: e.message });
  }
});

// Key-based state endpoints (used by idbGet / idbSet / idbDelete in index.html)
const MAIN_DB_KEY = 'ski_rent_pro_db_v1';

app.get('/api/state/:key', (req, res) => {
  try {
    const key = req.params.key;
    if (key === MAIN_DB_KEY) {
      return res.json(getFullState());
    }
    const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key);
    if (!row) return res.json(null);
    try { return res.json(JSON.parse(row.value)); } catch (_) { return res.json(row.value); }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/state/:key', (req, res) => {
  try {
    const key = req.params.key;
    if (key === MAIN_DB_KEY) {
      replaceState(req.body);
      return res.json({ ok: true });
    }
    db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(key, JSON.stringify(req.body));
    res.json({ ok: true });
  } catch (e) {
    console.error('Save key error:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/state/:key', (req, res) => {
  try {
    const key = req.params.key;
    if (key === MAIN_DB_KEY) {
      replaceState({ isInitialized: false, collectedCsvClientsImported: false, clients: [], equipment: [], rentals: [], settings: {} });
      return res.json({ ok: true });
    }
    db.prepare('DELETE FROM meta WHERE key = ?').run(key);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Backup / Restore ──────────────────────────────────────────────────────────

app.post('/api/backup', (req, res) => {
  try {
    const state = getFullState();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `skirental-backup-${stamp}.json`;
    const filepath = path.join(BACKUP_DIR, filename);
    const payload = JSON.stringify({ ...state, exportedAt: Date.now() }, null, 2);
    fs.writeFileSync(filepath, payload);
    console.log(`[Backup] Saved → ${filepath}`);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/json');
    res.send(payload);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/import', (req, res) => {
  try {
    replaceState(req.body);
    res.json({ ok: true, message: 'Backup imported successfully' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Auto-backup every hour (saves silently to backups/ folder, keeps last 48)
function autoBackup() {
  try {
    const state = getFullState();
    if (!state.clients.length && !state.equipment.length && !state.rentals.length) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filepath = path.join(BACKUP_DIR, `auto-${stamp}.json`);
    fs.writeFileSync(filepath, JSON.stringify({ ...state, exportedAt: Date.now() }, null, 2));
    const autoFiles = fs.readdirSync(BACKUP_DIR)
      .filter(f => f.startsWith('auto-') && f.endsWith('.json'))
      .sort();
    if (autoFiles.length > 48) {
      autoFiles.slice(0, autoFiles.length - 48).forEach(f => {
        fs.unlinkSync(path.join(BACKUP_DIR, f));
      });
    }
    console.log(`[Auto-backup] ${filepath}`);
  } catch (e) {
    console.error('[Auto-backup] Failed:', e.message);
  }
}

setInterval(autoBackup, 60 * 60 * 1000);

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  const state = getFullState();
  res.json({
    ok: true,
    db: DB_PATH,
    clients: state.clients.length,
    equipment: state.equipment.length,
    rentals: state.rentals.length,
    uptime: process.uptime(),
  });
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, HOST, () => {
  console.log('');
  console.log('  ⛷️  Ski Nadja Rental — Local Server');
  console.log('  ─────────────────────────────────────');
  console.log(`  App:      http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(`  Database: ${DB_PATH}`);
  console.log(`  Backups:  ${BACKUP_DIR}`);
  console.log('');
  console.log(`  Open http://localhost:${PORT} in your browser.`);
  console.log('  Press Ctrl+C to stop.');
  console.log('');
});
