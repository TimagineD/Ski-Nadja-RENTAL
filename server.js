/**
 * Ski Nadja Rental — Local Server
 * ─────────────────────────────────
 * Express + better-sqlite3 backend.
 * Stores the entire app state as a JSON blob in SQLite (safe on disk).
 * Auto-backups to /backups/ on every save.
 *
 * Usage:  node server.js
 * Then open:  http://localhost:3000
 */

const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// ── Config ────────────────────────────────────────────────────────────────────
const PORT = 3000;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const BACKUP_DIR = path.join(ROOT, 'backups');
const DB_PATH = path.join(DATA_DIR, 'ski_nadja.db');

// ── Ensure directories exist ──────────────────────────────────────────────────
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

// ── SQLite setup ──────────────────────────────────────────────────────────────
const db = new Database(DB_PATH);

// WAL mode = much safer on power outages; also faster writes
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');

// Single table: key → JSON value (mirrors the IndexedDB object store)
db.exec(`
  CREATE TABLE IF NOT EXISTS store (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000)
  );
  CREATE TABLE IF NOT EXISTS backup_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    file       TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000)
  );
`);

// Prepared statements
const stmtGet = db.prepare('SELECT value FROM store WHERE key = ?');
const stmtSet = db.prepare(`
  INSERT INTO store (key, value, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
`);
const stmtDelete = db.prepare('DELETE FROM store WHERE key = ?');

// ── Backup helper ─────────────────────────────────────────────────────────────
function writeBackup(key, value) {
  try {
    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `backup-${key}-${stamp}.json`;
    const filepath = path.join(BACKUP_DIR, filename);

    fs.writeFileSync(filepath, JSON.stringify(JSON.parse(value), null, 2), 'utf8');

    // Log it
    db.prepare('INSERT INTO backup_log (file) VALUES (?)').run(filename);

    // Keep only last 30 backups per key to avoid filling disk
    const all = fs.readdirSync(BACKUP_DIR)
      .filter(f => f.startsWith(`backup-${key}-`) && f.endsWith('.json'))
      .sort();
    if (all.length > 30) {
      all.slice(0, all.length - 30).forEach(f => {
        try { fs.unlinkSync(path.join(BACKUP_DIR, f)); } catch (_) {}
      });
    }
  } catch (err) {
    console.error('[backup] Failed to write backup:', err.message);
  }
}

// ── Express app ───────────────────────────────────────────────────────────────
const app = express();
app.use(express.json({ limit: '50mb' }));

// Serve the app files statically from project root
app.use(express.static(ROOT, {
  index: 'index.html',
  // Don't cache HTML, CSS, or JS files so changes are picked up immediately
  setHeaders(res, filePath) {
    if (/\.(html|css|js)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));

// ── API: GET /api/state/:key ──────────────────────────────────────────────────
app.get('/api/state/:key', (req, res) => {
  try {
    const row = stmtGet.get(req.params.key);
    if (!row) return res.json(null);
    res.json(JSON.parse(row.value));
  } catch (err) {
    console.error('[GET /api/state]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── API: PUT /api/state/:key ──────────────────────────────────────────────────
app.put('/api/state/:key', (req, res) => {
  try {
    const value = JSON.stringify(req.body);
    stmtSet.run(req.params.key, value, Date.now());
    writeBackup(req.params.key, value);
    res.json({ ok: true });
  } catch (err) {
    console.error('[PUT /api/state]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── API: DELETE /api/state/:key ───────────────────────────────────────────────
app.delete('/api/state/:key', (req, res) => {
  try {
    stmtDelete.run(req.params.key);
    res.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/state]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── API: GET /api/backups ─────────────────────────────────────────────────────
app.get('/api/backups', (req, res) => {
  try {
    const files = fs.readdirSync(BACKUP_DIR)
      .filter(f => f.endsWith('.json'))
      .sort()
      .reverse()
      .slice(0, 50)
      .map(f => ({
        name: f,
        size: fs.statSync(path.join(BACKUP_DIR, f)).size,
        path: `/backups/${f}`
      }));
    res.json(files);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve backup files for download
app.use('/backups', express.static(BACKUP_DIR));

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  ⛷️  Ski Nadja Rental — Server started');
  console.log('  ─────────────────────────────────────');
  console.log(`  🌐  Open in browser:  http://localhost:${PORT}`);
  console.log(`  💾  Database file:    ${DB_PATH}`);
  console.log(`  📦  Backups folder:   ${BACKUP_DIR}`);
  console.log('');
  console.log('  Keep this window open while using the app.');
  console.log('  Press Ctrl+C to stop the server.\n');
});
