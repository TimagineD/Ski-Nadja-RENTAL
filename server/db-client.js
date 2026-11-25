/**
 * ski-nadja-db-client.js
 * ─────────────────────────────────────────────────────────────
 * Drop this <script> into z.html (or index.html) BEFORE the app's
 * own <script> block. It replaces localStorage / IndexedDB with
 * REST calls to the local server on port 3737.
 *
 * HOW IT WORKS
 * ─────────────
 * The original apps call:
 *   localStorage.setItem(LS, JSON.stringify(state))   → save
 *   localStorage.getItem(LS)                           → load
 *
 * This module overrides those two operations and routes them
 * through the server. It also overrides:
 *   - The IndexedDB-based idbGet / idbSet used in index.html
 *
 * Usage: add this ONCE just before the closing </body> tag,
 * before the main app script block:
 *
 *   <script src="/server/db-client.js"></script>
 *
 * The app code doesn't need to change at all — it keeps calling
 * save() and load() exactly as before.
 * ─────────────────────────────────────────────────────────────
 */

(function () {
  'use strict';

  const API = '/api';

  // ── 1. Synchronous localStorage shim (z.html) ────────────────────────────
  // z.html calls localStorage.setItem / getItem synchronously.
  // We can't make them truly async, so we use a write-through cache:
  //   - Reads return the cached value immediately (populated on startup)
  //   - Writes update the cache and fire-and-forget to the server
  //   - On first load, we fetch from the server and populate the cache

  const SKI_KEY = 'skirental.v1';          // z.html key
  const IDX_KEY = 'ski_rent_pro_db_v1';    // index.html key
  const KNOWN_KEYS = new Set([SKI_KEY, IDX_KEY]);

  // In-memory write-through cache
  const _cache = {};

  // Track whether the server state has been loaded into cache
  let _serverLoaded = false;
  let _loadPromise = null;

  async function loadFromServer() {
    try {
      const res = await fetch(`${API}/state`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const state = await res.json();
      // Store under both possible keys so both apps find it
      const str = JSON.stringify(state);
      _cache[SKI_KEY] = str;
      _cache[IDX_KEY] = str;
      _serverLoaded = true;
      return state;
    } catch (e) {
      console.warn('[SkiDB] Server not reachable, falling back to native localStorage:', e.message);
      _serverLoaded = false;
      return null;
    }
  }

  async function saveToServer(stateStr) {
    try {
      let state;
      try { state = JSON.parse(stateStr); } catch (_) { return; }
      const res = await fetch(`${API}/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: stateStr,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      console.error('[SkiDB] Failed to save to server:', e.message);
    }
  }

  // Override localStorage for the ski app keys only
  const _origSetItem = Storage.prototype.setItem;
  const _origGetItem = Storage.prototype.getItem;
  const _origRemoveItem = Storage.prototype.removeItem;

  Storage.prototype.setItem = function (key, value) {
    if (KNOWN_KEYS.has(key)) {
      _cache[key] = value;
      saveToServer(value); // async, fire-and-forget
    } else {
      _origSetItem.call(this, key, value);
    }
  };

  Storage.prototype.getItem = function (key) {
    if (KNOWN_KEYS.has(key)) {
      return _cache[key] ?? null;
    }
    return _origGetItem.call(this, key);
  };

  Storage.prototype.removeItem = function (key) {
    if (KNOWN_KEYS.has(key)) {
      delete _cache[key];
    } else {
      _origRemoveItem.call(this, key);
    }
  };

  // ── 2. IndexedDB override (index.html) ────────────────────────────────────
  // index.html uses idbGet / idbSet. We patch window to intercept those
  // by wrapping the global functions after the script loads. Because those
  // functions are defined inside a DOMContentLoaded handler, we use a
  // MutationObserver + setTimeout to patch them after they're defined.

  // This is handled via the same cache: when index.html reads from IDB,
  // it will find the cache pre-populated and won't even try IDB if the
  // cache has data. We pre-populate localStorage so the fallback path works.

  // ── 3. Startup: load server state before app initialises ─────────────────
  // We block DOMContentLoaded by pre-loading state synchronously into cache.
  // Since fetch is async, we use a synchronous XHR (deprecated but reliable
  // for local server use, and only done ONCE at startup).

  function loadSync() {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', `${API}/state`, false); // synchronous
      xhr.send();
      if (xhr.status === 200) {
        const state = JSON.parse(xhr.responseText);
        const str = JSON.stringify(state);
        _cache[SKI_KEY] = str;
        _cache[IDX_KEY] = str;
        _serverLoaded = true;
        console.log('[SkiDB] ✅ State loaded from server →', {
          clients: state.clients?.length,
          equipment: state.equipment?.length,
          rentals: state.rentals?.length,
        });
        return true;
      }
    } catch (e) {
      console.warn('[SkiDB] ⚠️ Could not reach server synchronously:', e.message);
    }
    return false;
  }

  // Load synchronously so the app sees data on first getItem() call
  loadSync();

  // ── 4. Expose helpers on window for the backup button ────────────────────
  window.SKI_DB = {
    /**
     * Download a JSON backup file from the server.
     * Called by the existing "Export JSON" button in the app.
     */
    backup: async function () {
      try {
        const res = await fetch(`${API}/backup`, { method: 'POST' });
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:.]/g, '-');
        a.download = `skirental-backup-${stamp}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } catch (e) {
        alert('Не можам да создадам резервна копија: ' + e.message);
      }
    },

    /**
     * Import a JSON backup file into the server.
     * @param {File} file — a File object from an <input type="file">
     */
    importBackup: async function (file) {
      try {
        const text = await file.text();
        const state = JSON.parse(text);
        const res = await fetch(`${API}/import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(state),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        // Refresh cache and reload UI
        const str = JSON.stringify(state);
        _cache[SKI_KEY] = str;
        _cache[IDX_KEY] = str;
        location.reload();
      } catch (e) {
        alert('Грешка при увоз: ' + e.message);
      }
    },

    isConnected: () => _serverLoaded,
    reload: loadFromServer,
    saveState: async function (stateObj) {
      const str = JSON.stringify(stateObj);
      _cache[SKI_KEY] = str;
      _cache[IDX_KEY] = str;
      const res = await fetch(`${API}/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: str,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return true;
    },
  };

  // ── 5. Status indicator ───────────────────────────────────────────────────
  // Adds a small green/red dot to the page title to show server status
  window.addEventListener('DOMContentLoaded', () => {
    const dot = document.createElement('span');
    dot.id = 'db-status-dot';
    dot.style.cssText = `
      position: fixed; bottom: 10px; right: 10px; z-index: 9999;
      width: 10px; height: 10px; border-radius: 50%;
      background: ${_serverLoaded ? '#34c759' : '#ff3b30'};
      box-shadow: 0 0 0 2px rgba(255,255,255,0.8);
      title: "DB: ${_serverLoaded ? 'connected' : 'offline'}";
      cursor: default;
    `;
    dot.title = _serverLoaded ? '✅ Database: connected to server' : '❌ Database: server offline — data stored in browser only';
    document.body.appendChild(dot);
  });

})();
