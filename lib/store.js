/**
 * Database and backups. One SQLite file, one row per client, equipment type and rental.
 * Uses the SQLite that is built into Node, so there is nothing to install or compile.
 */
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { COLLECTIONS, FLAGS, SAFE_ID, normalizeState, isValidState, lastActivity } = require('../shared.js');

const DB_FILE = 'ski_nadja.db';
const HOUR = 60 * 60 * 1000;
const KEEP = { auto: 48, daily: 90, before: 40, old: 20 };
// Deleting more records than this in one go is treated as a wipe and backed up first
const BULK_DELETE = 5;

const pad = (n, len = 2) => String(n).padStart(len, '0');
function stamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_` +
    `${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}-${pad(d.getMilliseconds(), 3)}`;
}

class Store {
  constructor(dataDir, { legacyRoot = null, log = console.log } = {}) {
    this.dataDir = dataDir;
    this.dbPath = path.join(dataDir, DB_FILE);
    this.backupDir = path.join(dataDir, 'backups');
    this.log = log;
    this.notice = null;
    fs.mkdirSync(this.backupDir, { recursive: true });

    const recovered = this.openOrRecover();
    if (!recovered && this.isEmpty() && legacyRoot) this.importOldServers(legacyRoot);
    this.backup('auto');
  }

  // ── Opening ───────────────────────────────────────────────────────────────

  open() {
    const db = new DatabaseSync(this.dbPath);
    try {
      db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 3000;');
      const check = db.prepare('PRAGMA quick_check').get();
      if (Object.values(check)[0] !== 'ok') {
        throw Object.assign(new Error('Database check failed'), { errcode: 11 });
      }
      db.exec(`
        CREATE TABLE IF NOT EXISTS records (
          kind       TEXT NOT NULL,
          id         TEXT NOT NULL,
          json       TEXT NOT NULL,
          updated_at INTEGER NOT NULL,
          PRIMARY KEY (kind, id)
        );
        CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      `);
    } catch (err) {
      db.close();
      throw err;
    }
    this.db = db;
    this.sql = {
      all: db.prepare('SELECT kind, json FROM records'),
      put: db.prepare(`INSERT INTO records (kind, id, json, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT (kind, id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at`),
      del: db.prepare('DELETE FROM records WHERE kind = ? AND id = ?'),
      count: db.prepare('SELECT COUNT(*) AS n FROM records'),
      getMeta: db.prepare('SELECT value FROM meta WHERE key = ?'),
      setMeta: db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)')
    };
  }

  /** Opens the database. A damaged file is set aside and the newest good backup is loaded. */
  openOrRecover() {
    try {
      this.open();
      return false;
    } catch (err) {
      // 11 = SQLITE_CORRUPT, 26 = SQLITE_NOTADB. Anything else (locked, no access, full disk)
      // says nothing about the data, so it must never lead to a restore.
      if (![11, 26].includes((err.errcode ?? 0) & 0xff)) throw err;
      this.log(`[database] Damaged (${err.message}). Loading the newest backup.`);
    }
    const suffix = `.damaged-${stamp()}`;
    for (const ext of ['', '-wal', '-shm']) {
      if (fs.existsSync(this.dbPath + ext)) fs.renameSync(this.dbPath + ext, this.dbPath + suffix + ext);
    }
    this.open();
    for (const file of this.listBackups()) {
      if (file.name.startsWith('old-')) continue;
      try {
        this.replaceAll(JSON.parse(fs.readFileSync(path.join(this.backupDir, file.name), 'utf8')));
        this.notice = 'Базата беше оштетена. Вчитана е последната резервна копија: ' + file.name;
        return true;
      } catch (_) { /* try the next older one */ }
    }
    this.notice = 'Базата беше оштетена и нема резервна копија. Вратете податоци од бекап (JSON).';
    return true;
  }

  close() { this.db.close(); }

  // ── Reading and writing ───────────────────────────────────────────────────

  meta(key, fallback = null) {
    const row = this.sql.getMeta.get(key);
    return row ? JSON.parse(row.value) : fallback;
  }

  setMeta(key, value) { this.sql.setMeta.run(key, JSON.stringify(value)); }

  get revision() { return this.meta('revision', 0); }

  isEmpty() { return this.revision === 0; }

  getState() {
    const state = { clients: [], equipment: [], rentals: [] };
    for (const row of this.sql.all.all()) {
      if (state[row.kind]) state[row.kind].push(JSON.parse(row.json));
    }
    state.settings = this.meta('settings', {});
    const flags = this.meta('flags', {});
    for (const flag of FLAGS) state[flag] = Boolean(flags[flag]);
    return state;
  }

  transaction(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  bumpRevision() {
    const next = this.revision + 1;
    this.setMeta('revision', next);
    return next;
  }

  /** Saves only the records that changed. Other windows' records stay untouched. */
  applyChanges(changes) {
    if (!changes || typeof changes !== 'object') throw badRequest('Missing changes');
    let removed = 0;
    for (const kind of COLLECTIONS) {
      const part = changes[kind];
      if (!part) continue;
      if (!Array.isArray(part.upsert) || !Array.isArray(part.remove)) throw badRequest(`Bad ${kind}`);
      for (const rec of part.upsert) {
        if (!rec || typeof rec !== 'object' || !SAFE_ID.test(rec.id)) throw badRequest(`Bad record in ${kind}`);
      }
      removed += part.remove.length;
    }
    if (removed > BULK_DELETE) this.backup('before-delete');

    const now = Date.now();
    return this.transaction(() => {
      for (const kind of COLLECTIONS) {
        const part = changes[kind];
        if (!part) continue;
        for (const id of part.remove) this.sql.del.run(kind, String(id));
        for (const rec of part.upsert) this.sql.put.run(kind, rec.id, JSON.stringify(rec), now);
      }
      if (changes.settings) this.setMeta('settings', changes.settings);
      if (changes.flags) this.setMeta('flags', changes.flags);
      return this.bumpRevision();
    });
  }

  /** Replaces everything, in one step that either fully happens or doesn't happen at all. */
  replaceAll(rawState) {
    const state = normalizeState(rawState);
    const now = Date.now();
    return this.transaction(() => {
      this.db.exec('DELETE FROM records');
      for (const kind of COLLECTIONS) {
        for (const rec of state[kind]) this.sql.put.run(kind, rec.id, JSON.stringify(rec), now);
      }
      this.setMeta('settings', state.settings);
      this.setMeta('flags', Object.fromEntries(FLAGS.map(f => [f, state[f]])));
      return this.bumpRevision();
    });
  }

  /** "Врати од бекап" in Settings. The current data is backed up first. */
  restore(state) {
    if (!isValidState(state)) throw badRequest('Невалиден формат на бекап датотеката!');
    this.backup('before-restore');
    return this.replaceAll({ ...state, isInitialized: true });
  }

  // ── Bringing over data from older versions ────────────────────────────────

  /**
   * Takes data that the old version kept inside the browser. The copy with the most
   * recent real use becomes the live one, and the other one is kept as a backup file.
   */
  adopt(state) {
    if (!isValidState(state)) return 'ignored';
    const theirs = lastActivity(state);
    const current = this.getState();
    if (this.isEmpty() || theirs > lastActivity(current)) {
      if (!this.isEmpty()) this.writeBackupFile('old-server', current);
      this.replaceAll({ ...state, isInitialized: true });
      this.backup('auto');
      return 'imported';
    }
    if (!theirs || theirs === lastActivity(current)) return 'ignored';
    this.writeBackupFile('old-browser', state);
    return 'archived';
  }

  /** First start: looks for the databases of the two old servers in the app folder. */
  importOldServers(root) {
    const found = [
      ['data', readOldBlobDatabase],
      ['server', readOldTableDatabase]
    ].map(([dir, read]) => {
      const file = path.join(root, dir, DB_FILE);
      if (!fs.existsSync(file) || path.resolve(file) === path.resolve(this.dbPath)) return null;
      try {
        const state = read(file);
        return isValidState(state) ? { file, state, used: lastActivity(state) } : null;
      } catch (err) {
        this.log(`[import] Could not read ${file}: ${err.message}`);
        this.notice = `Старата база не може да се прочита: ${file}`;
        return null;
      }
    }).filter(Boolean).sort((a, b) => b.used - a.used);

    if (!found.length) return;
    this.replaceAll(found[0].state);
    this.log(`[import] Old data loaded from ${found[0].file}`);
    for (const other of found.slice(1)) {
      if (other.used) this.writeBackupFile('old-server', other.state);
    }
  }

  // ── Backups ───────────────────────────────────────────────────────────────

  listBackups() {
    return fs.readdirSync(this.backupDir)
      .filter(name => name.endsWith('.json'))
      .map(name => ({ name, time: fs.statSync(path.join(this.backupDir, name)).mtimeMs }))
      .sort((a, b) => b.time - a.time);
  }

  /** Writes to a temporary name first, so a power cut can't leave half a backup. */
  writeBackupFile(label, state, name = `${label}-${stamp()}.json`) {
    const target = path.join(this.backupDir, name);
    const temp = target + '.tmp';
    const fd = fs.openSync(temp, 'w');
    try {
      fs.writeSync(fd, JSON.stringify({ ...state, exportedAt: Date.now() }));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, target);
    this.copyElsewhere(target, name);
    return name;
  }

  /** Optional second place for backups (USB stick, OneDrive folder), set in config.json. */
  copyElsewhere(file, name) {
    try {
      const configFile = path.join(this.dataDir, 'config.json');
      if (!fs.existsSync(configFile)) return;
      // Notepad may save the file with an invisible mark at the start
      const { extraBackupDir } = JSON.parse(fs.readFileSync(configFile, 'utf8').replace(/^\uFEFF/, ''));
      if (!extraBackupDir) return;
      const dir = path.join(extraBackupDir, 'SkiNadja-Backups');
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(file, path.join(dir, name));
      this.prune(dir);
    } catch (err) {
      this.log(`[backup] Second copy failed: ${err.message}`);
    }
  }

  prune(dir) {
    const names = fs.readdirSync(dir).filter(n => n.endsWith('.json')).sort();
    for (const [group, keep] of Object.entries(KEEP)) {
      // Labels differ within a group (before-delete, before-restore), so sort by the date part
      const files = names.filter(n => n.startsWith(group + '-'))
        .sort((a, b) => datePart(a).localeCompare(datePart(b)));
      for (const name of files.slice(0, Math.max(0, files.length - keep))) fs.unlinkSync(path.join(dir, name));
    }
  }

  /** Saves a backup. The regular one runs only when something changed since the last. */
  backup(label) {
    const revision = this.revision;
    if (!revision) return null;
    if (label === 'auto' && this.meta('backedUpRevision') === revision) return null;
    try {
      const state = this.getState();
      const name = this.writeBackupFile(label, state);
      this.writeBackupFile('daily', state, `daily-${stamp().slice(0, 10)}.json`);
      this.setMeta('backedUpRevision', revision);
      this.prune(this.backupDir);
      return name;
    } catch (err) {
      this.log(`[backup] Failed: ${err.message}`);
      this.notice = 'Автоматската резервна копија не успеа: ' + err.message;
      // Never go on to delete or replace data that could not be backed up
      if (label !== 'auto') throw err;
      return null;
    }
  }

  startAutoBackup() {
    const timer = setInterval(() => this.backup('auto'), HOUR);
    timer.unref();
    return timer;
  }
}

const datePart = name => (name.match(/\d{4}-\d{2}-\d{2}.*/) || [''])[0];

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

/** Opens an old database without changing it. */
function withOldDatabase(file, fn) {
  const db = new DatabaseSync(file, { readOnly: true });
  try { return fn(db); } finally { db.close(); }
}

/** Old server.js (port 3000): the whole state as one JSON text. */
function readOldBlobDatabase(file) {
  return withOldDatabase(file, db => {
    const row = db.prepare('SELECT value FROM store WHERE key = ?').get('ski_rent_pro_db_v1');
    return row ? JSON.parse(row.value) : null;
  });
}

/** Old server/index.js (port 3737): one table per kind of record. */
function readOldTableDatabase(file) {
  return withOldDatabase(file, db => {
    const pairs = table => Object.fromEntries(
      db.prepare(`SELECT key, value FROM ${table}`).all().map(r => {
        try { return [r.key, JSON.parse(r.value)]; } catch (_) { return [r.key, r.value]; }
      }));
    const meta = pairs('meta');
    return {
      isInitialized: Boolean(meta.isInitialized),
      collectedCsvClientsImported: Boolean(meta.collectedCsvClientsImported),
      settings: pairs('settings'),
      clients: db.prepare('SELECT * FROM clients').all(),
      equipment: db.prepare('SELECT * FROM equipment').all().map(e => ({ ...e, enabled: e.enabled === 1 })),
      rentals: db.prepare('SELECT * FROM rentals').all().map(r => ({
        ...r,
        isPaid: r.isPaid === 1,
        items: JSON.parse(r.items || '[]'),
        clientSnapshot: JSON.parse(r.clientSnapshot || '{}')
      }))
    };
  });
}

module.exports = { Store };
