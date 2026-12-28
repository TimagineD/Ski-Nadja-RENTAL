/* =====================================================================
   AURA TOAST NOTIFICATIONS (Success Green / Error Red)
   ===================================================================== */
function showToast(message, type = 'success', duration = 3500) {
  try {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      container.setAttribute('aria-atomic', 'true');
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type === 'error' ? 'error' : 'success'}`;

    const iconSvg = type === 'error'
      ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`
      : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

    toast.innerHTML = `
      <div class="toast-icon">${iconSvg}</div>
      <div class="toast-message">${escapeHtml(message)}</div>
      <button type="button" class="toast-close" aria-label="Затвори">&times;</button>
    `;

    const dismiss = () => {
      if (toast.classList.contains('toast-hiding')) return;
      toast.classList.add('toast-hiding');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 260);
    };

    const closeBtn = toast.querySelector('.toast-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dismiss();
      });
    }
    toast.addEventListener('click', dismiss);

    container.appendChild(toast);

    if (duration > 0) {
      setTimeout(dismiss, duration);
    }
  } catch (err) {
    console.error('showToast error:', err);
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Global Error Listeners to show red toast for application errors (ignoring external browser extension noise)
function isExternalExtensionError(msg, filename, errObj) {
  const m = String(msg || '');
  const f = String(filename || '');
  const s = String(errObj && errObj.stack ? errObj.stack : '');
  if (f && /^(safari-extension|safari-web-extension|chrome-extension|moz-extension|webkit-masked-url):/i.test(f)) return true;
  if (/^(safari-extension|safari-web-extension|chrome-extension|moz-extension|webkit-masked-url):/i.test(s)) return true;
  if ((m === 'Script error.' || m === 'Script error') && !f) return true;
  if (m.includes('window.ethereum')) return true;
  return false;
}

window.addEventListener('error', (event) => {
  const msg = event.message || 'Неочекувана грешка во апликацијата';
  if (isExternalExtensionError(msg, event.filename, event.error)) {
    console.warn('Ignored external extension error:', msg, event.filename || '');
    return;
  }
  showToast('Грешка: ' + msg, 'error');
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const msg = reason ? (reason.message || String(reason)) : 'Необработена грешка';
  if (isExternalExtensionError(msg, '', reason)) {
    console.warn('Ignored external extension rejection:', msg);
    return;
  }
  showToast('Грешка: ' + msg, 'error');
});

const DEFAULT_PRICES = {
  skis: 300, board: 300, sled: 200, poles: 100, boots: 200,
  helmet: 150, goggles: 100, gloves: 100, set: 500, suit: 300
};

// Редослед на категории на опрема (САНКА, СКИИ, СЕТ, СТАПОВИ, КОНДУРИ, КАЦИГА, НАОЧАРИ, РАКАВИЦИ, БОРД, ОДЕЛО)
// Овој објект го контролира редоследот на опремата во сите форми, табели и филтри
const CATEGORIES = {
  sled: { name: 'Санка', icon: '🛷', unitType: 'piece' },
  skis: { name: 'Скии', icon: '⛷️', unitType: 'pair' },
  set: { name: 'Сет', icon: '🎿', unitType: 'set' },
  poles: { name: 'Стапови', icon: '🦯', unitType: 'pair' },
  boots: { name: 'Кондури', icon: '⛸️', unitType: 'pair' },
  helmet: { name: 'Кацига', icon: '🪖', unitType: 'piece' },
  goggles: { name: 'Наочари', icon: '🥽', unitType: 'piece' },
  gloves: { name: 'Ракавици', icon: '🧤', unitType: 'pair' },
  board: { name: 'Борд', icon: '🏂', unitType: 'piece' },
  suit: { name: 'Одело', icon: '🧥', unitType: 'piece' }
};

// Помошна функција: ги враќа сите непразни коментари/картички внесени за поединечните парчиња од ставката
function getItemPieceNotes(item) {
  if (!item || !Array.isArray(item.pieceNotes)) return [];
  return item.pieceNotes
    .map(n => (typeof n === 'string' ? n.trim() : ''))
    .filter(Boolean);
}

// Помошна функција: генерира HTML за одделни компактни тагови (🏷️ картичка/коментар) за секое парче опрема;
// кога isReturned е true, таговите се означуваат со класата returned за пречкртан (strikethrough) приказ
function renderPieceNoteTagsHtml(notes, isReturned = false) {
  if (!Array.isArray(notes) || notes.length === 0) return '';
  const returnedClass = isReturned ? ' returned' : '';
  return notes
    .map(n => (typeof n === 'string' ? n.trim() : ''))
    .filter(Boolean)
    .map(note => `<span class="gear-piece-note-tag${returnedClass}">🏷️ ${escapeHtml(note)}</span>`)
    .join('');
}

// Еден заеднички форматер: многу побрзо од toLocaleDateString за секој ред посебно
const DATE_FORMAT = new Intl.DateTimeFormat('mk-MK');
function formatDate(date) {
  const d = new Date(date);
  return isNaN(d.getTime()) ? '-' : DATE_FORMAT.format(d);
}

// Враќа локален клуч за датум (YYYY-MM-DD) за дневно групирање на изнајмувањата
function getLocalDateKey(ts) {
  const d = new Date(ts || Date.now());
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Пресметува следен дневен реден број (1, 2, 3...) за денот на изнајмување; секој нов ден започнува од 1 (001)
function getNextDailyRentalNumber(startTime) {
  const targetDay = getLocalDateKey(startTime);
  const sameDay = (db.rentals || []).filter(r => getLocalDateKey(r.startTime) === targetDay);
  const dailyNums = sameDay
    .map(r => r.rentalNumber)
    .filter(n => typeof n === 'number' && n >= 1 && n < 1000);
  const maxDaily = dailyNums.length > 0 ? Math.max(...dailyNums) : sameDay.length;
  return maxDaily + 1;
}

// Го форматира редниот број како 3-цифрен код без знакот # (001, 002...)
function formatRentalCode(rental) {
  if (!rental) return '000';
  const raw = rental.rentalNumber;
  if (typeof raw === 'number' && raw >= 1 && raw < 1000) {
    return String(raw).padStart(3, '0');
  }
  const dayKey = getLocalDateKey(rental.startTime);
  const sameDaySorted = (db.rentals || [])
    .filter(r => getLocalDateKey(r.startTime) === dayKey)
    .sort((a, b) => (a.startTime || 0) - (b.startTime || 0));
  const idx = sameDaySorted.findIndex(r => r.id === rental.id);
  const seq = idx >= 0 ? idx + 1 : 1;
  return String(seq).padStart(3, '0');
}

function formatQtyText(catKey, qty) {
  const n = Math.max(0, parseInt(qty, 10) || 0);
  const unitType = CATEGORIES[catKey]?.unitType || 'piece';
  if (unitType === 'pair') return `${n} ${n === 1 ? 'пар' : 'пара'}`;
  if (unitType === 'set') return `${n} ${n === 1 ? 'сет' : 'сета'}`;
  return `${n} ${n === 1 ? 'парче' : 'парчиња'}`;
}

function formatRentalItemLabel(item, qtyOverride) {
  const cat = CATEGORIES[item.category];
  const qty = qtyOverride !== undefined ? qtyOverride : (item.quantity || 1);
  if (cat) {
    return `${qty}x - ${cat.name.toUpperCase()}`;
  }
  return `${qty}x - ${item.code || item.category || 'Опрема'}`;
}

function getCategoryPrice(catKey) {
  const eq = (db.equipment || []).find(e => e.category === catKey);
  if (eq && typeof eq.pricePerDay === 'number') return eq.pricePerDay;
  return (db.settings && db.settings.prices && db.settings.prices[catKey]) ?? DEFAULT_PRICES[catKey] ?? 300;
}

let db = {
  isInitialized: false,
  clients: [],
  equipment: [],
  rentals: [],
  settings: {
    currency: 'MKD',
    closingTime: '17:00',
    prices: { ...DEFAULT_PRICES }
  }
};

let newRentalState = { clientId: null, selectedQuantities: {} };
let activeEquipCategoryFilter = 'all';
let currentRentalsTab = 'active';
let currentPaymentsTab = 'list';

const DB_NAME = 'SkiRentDB';
const DB_VERSION = 1;
const STORE_NAME = 'app_data';
const STORAGE_KEY = 'ski_rent_pro_db_v1';
const LS_FALLBACK_KEY = `${STORAGE_KEY}_browser_fallback`;

// ── Storage layer: Node.js/SQLite when available, IndexedDB/localStorage fallback for static hosting ──
let _storageModePromise = null;

function updateDemoModeBadge(mode) {
  const badge = document.getElementById('demo-mode-badge');
  if (badge) {
    badge.style.display = mode === 'browser' ? 'inline-flex' : 'none';
  }
}

// Кога апликацијата работи на овој компјутер, податоците секогаш се во базата на серверот.
// Прелистувачот се користи само на статичен хостинг (демо), никогаш како тивка замена за базата.
async function resolveStorageMode() {
  if (_storageModePromise) return _storageModePromise;

  _storageModePromise = (async () => {
    const { protocol, hostname } = window.location;
    let mode = 'browser';
    if (/^(localhost|127\.0\.0\.1)$/.test(hostname)) {
      mode = 'server';
    } else if (protocol !== 'file:' && !/\.github\.io$/i.test(hostname)) {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (res.ok && (await res.json()).app === 'ski-nadja') mode = 'server';
      } catch (_) { /* статичен хостинг */ }
    }
    updateDemoModeBadge(mode);
    return mode;
  })();

  return _storageModePromise;
}

function openLocalIdb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(STORE_NAME)) {
        idb.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

// Враќа null само кога навистина нема податоци. Ако читањето не успее, фрла грешка,
// за апликацијата да не почне од почеток и да ги презапише вистинските податоци.
async function localBrowserGet(key) {
  let readError = null;
  if (typeof indexedDB !== 'undefined') {
    try {
      const idb = await openLocalIdb();
      const value = await new Promise((resolve, reject) => {
        const req = idb.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => reject(req.error);
      });
      if (value) return value;
    } catch (e) {
      readError = e;
    }
  }
  const raw = localStorage.getItem(`${LS_FALLBACK_KEY}:${key}`);
  if (raw) return JSON.parse(raw);
  if (readError) throw readError;
  return null;
}

async function localBrowserSet(key, value) {
  try {
    const idb = await openLocalIdb();
    await new Promise((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch (_) {
    try {
      localStorage.setItem(`${LS_FALLBACK_KEY}:${key}`, JSON.stringify(value));
      return true;
    } catch (e) {
      showToast('Грешка при зачувување во прелистувачот: ' + (e.message || e), 'error');
      return false;
    }
  }
}

// ── Local server (SQLite) ──
let savedSnapshot = SkiShared.takeSnapshot({}); // последно зачуваната верзија на секој запис
let savedRevision = 0;
let saveQueue = Promise.resolve();
let savesInProgress = 0;
let hasUnsavedChanges = false;
let saveRetryTimer = null;
// Им кажува на другите отворени прозорци дека има нови податоци
const syncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ski-nadja') : null;

async function callServer(path, body) {
  const res = await fetch(path, body === undefined ? { cache: 'no-store' } : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function showStatusBanner(message) {
  let banner = document.getElementById('storage-banner');
  if (!message) {
    if (banner) banner.remove();
    return;
  }
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'storage-banner';
    banner.className = 'storage-banner';
    banner.setAttribute('role', 'alert');
    document.body.appendChild(banner);
  }
  banner.textContent = message;
}

// Извршува работи една по една, за две зачувувања никогаш да не се помешаат
function enqueue(task) {
  savesInProgress++;
  const run = saveQueue.then(task).finally(() => { savesInProgress--; });
  saveQueue = run.catch(() => { });
  return run;
}

// Ги презема податоците од базата, но ги задржува измените што сè уште не се зачувани
function applyServerState(state) {
  const pending = SkiShared.diffState(savedSnapshot, db);
  savedSnapshot = SkiShared.takeSnapshot(state);
  db = state;
  if (!pending) return;
  for (const name of SkiShared.COLLECTIONS) {
    const part = pending.changes[name];
    if (!part) continue;
    const replaced = new Set([...part.remove, ...part.upsert.map(rec => rec.id)]);
    db[name] = [...part.upsert, ...db[name].filter(rec => !replaced.has(rec.id))];
  }
  if (pending.changes.settings) db.settings = pending.changes.settings;
  Object.assign(db, pending.changes.flags);
}

async function sendChanges() {
  const diff = SkiShared.diffState(savedSnapshot, db);
  if (!diff) {
    hasUnsavedChanges = false;
    showStatusBanner(null);
    return true;
  }
  try {
    const result = await callServer('/api/changes', { baseRevision: savedRevision, changes: diff.changes });
    savedSnapshot = diff.snapshot;
    savedRevision = result.revision;
    hasUnsavedChanges = false;
    showStatusBanner(null);
    if (result.state) {
      applyServerState(result.state);
      syncRentedCounts();
      renderCurrentView();
    }
    if (syncChannel) syncChannel.postMessage('changed');
    return true;
  } catch (e) {
    console.error('[save]', e);
    hasUnsavedChanges = true;
    showStatusBanner('⚠️ Последните промени НЕ се зачувани. Не ја затворајте страницата. Проверете дали е отворен прозорецот „Ski Nadja Rental“ (START). Се обидувам повторно...');
    clearTimeout(saveRetryTimer);
    saveRetryTimer = setTimeout(() => enqueue(sendChanges), 3000);
    return false;
  }
}

// Ги презема промените направени во друг прозорец
async function refreshFromServer() {
  if (!(await sendChanges())) return;
  try {
    const { revision, state } = await callServer('/api/state');
    if (revision === savedRevision || !state) return;
    savedRevision = revision;
    applyServerState(state);
    syncRentedCounts();
    renderCurrentView();
  } catch (e) {
    console.warn('[refresh]', e);
  }
}

function watchOtherWindows() {
  if (syncChannel) syncChannel.onmessage = () => enqueue(refreshFromServer);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) enqueue(refreshFromServer);
  });
}

window.addEventListener('beforeunload', (event) => {
  if (hasUnsavedChanges || savesInProgress > 0) event.preventDefault();
});

// Старата верзија ги чуваше податоците во прелистувачот. Ги пренесува еднаш во базата.
// Оригиналот останува во прелистувачот, ништо не се брише.
const BROWSER_DATA_MOVED_KEY = 'ski_nadja_browser_data_moved';

async function moveOldBrowserData() {
  if (localStorage.getItem(BROWSER_DATA_MOVED_KEY)) return;
  const found = [];
  try {
    found.push(await localBrowserGet(STORAGE_KEY));
  } catch (e) {
    console.warn('[old browser data]', e); // ќе се обиде пак при следното отворање
    return;
  }
  for (const key of [`${LS_FALLBACK_KEY}:${STORAGE_KEY}`, STORAGE_KEY]) {
    try { found.push(JSON.parse(localStorage.getItem(key))); } catch (_) { }
  }
  for (const state of found) {
    if (!state) continue;
    const { result } = await callServer('/api/adopt', { state });
    if (result === 'imported') showToast('Вашите податоци се пренесени во новата база.', 'success', 10000);
    if (result === 'archived') showToast('Во прелистувачот имаше постари податоци. Зачувани се како резервна копија.', 'success', 10000);
  }
  localStorage.setItem(BROWSER_DATA_MOVED_KEY, new Date().toISOString());
}

let liveCounterInterval = null;

async function initApp() {
  await loadFromStorage();
  prepareData();
  await saveToStorage();

  await setupTheme();
  setupCategoryChips();
  setupSettingsPrices();
  renderDashboard();
  if (!liveCounterInterval) {
    liveCounterInterval = setInterval(updateLiveCounters, 1000);
  }
  if (await resolveStorageMode() === 'server') watchOtherWindows();
}

// Ги дополнува податоците што недостасуваат (прв старт, стара верзија или вратен бекап)
function prepareData() {
  if (!db.isInitialized && db.equipment.length === 0 && db.clients.length === 0 && db.rentals.length === 0) {
    seedInitialStock();
  }

  // Ensure currency is set to Macedonian Denar (MKD) and all category prices exist
  if (!db.settings) db.settings = {};
  if (!db.settings.prices) db.settings.prices = {};
  for (const [k, defPrice] of Object.entries(DEFAULT_PRICES)) {
    if (db.settings.prices[k] === undefined || db.settings.prices[k] === null) {
      db.settings.prices[k] = defPrice;
    }
  }
  if (!db.settings.closingTime) {
    db.settings.closingTime = '17:00';
  }
  if (db.settings.currency !== 'MKD') {
    db.settings.currency = 'MKD';
    if (db.settings.prices.skis === 1.0 || db.settings.prices.skis === 1) {
      db.settings.prices = { ...DEFAULT_PRICES };
    }
  }

  // Migrate legacy coded equipment items into plain per-category piece counts
  if (Array.isArray(db.equipment) && db.equipment.some(e => e.code || e.totalQty === undefined)) {
    const grouped = {};
    for (const e of db.equipment) {
      if (!e.category || !CATEGORIES[e.category]) continue;
      if (!grouped[e.category]) {
        grouped[e.category] = {
          id: 'cat_' + e.category,
          category: e.category,
          totalQty: 0,
          rentedQty: 0,
          pricePerDay: (e.pricePerDay && e.pricePerDay !== 1) ? e.pricePerDay : (db.settings.prices[e.category] || DEFAULT_PRICES[e.category] || 300),
          enabled: false,
          timesRentedCount: 0,
          notes: ''
        };
      }
      const g = grouped[e.category];
      const q = e.totalQty ?? 1;
      g.totalQty += q;
      g.rentedQty += e.rentedQty ?? (e.status === 'rented' ? q : 0);
      g.timesRentedCount += (e.timesRentedCount || 0);
      if (e.enabled !== false) g.enabled = true;
    }
    for (const [key, defPrice] of Object.entries(DEFAULT_PRICES)) {
      if (!grouped[key]) {
        grouped[key] = {
          id: 'cat_' + key,
          category: key,
          totalQty: 10,
          rentedQty: 0,
          pricePerDay: db.settings.prices[key] ?? defPrice,
          enabled: true,
          timesRentedCount: 0,
          notes: ''
        };
      }
    }
    db.equipment = Object.values(grouped);
  } else if (Array.isArray(db.equipment) && db.equipment.length > 0) {
    // Ensure newly added categories (e.g. set, suit) exist in equipment inventory
    for (const [key, defPrice] of Object.entries(DEFAULT_PRICES)) {
      if (!db.equipment.some(e => e.category === key)) {
        db.equipment.push({
          id: 'cat_' + key,
          category: key,
          totalQty: 10,
          rentedQty: 0,
          pricePerDay: db.settings.prices[key] ?? defPrice,
          enabled: true,
          timesRentedCount: 0,
          notes: ''
        });
      }
    }
  }

  // Цената од ОПРЕМА е онаа што се наплаќа, па истата треба да се гледа и во Поставки
  for (const e of db.equipment) {
    if (CATEGORIES[e.category] && typeof e.pricePerDay === 'number') db.settings.prices[e.category] = e.pricePerDay;
  }
  syncRentedCounts();
}

// Бројот на изнајмени парчиња секогаш се пресметува од активните изнајмувања, за да не може да се разликува
function syncRentedCounts() {
  const out = {};
  for (const r of db.rentals) {
    if (r.status === 'completed') continue;
    for (const item of r.items || []) {
      const left = item.returned ? 0 : Math.max(0, (item.quantity || 1) - (item.returnedQuantity || 0));
      out[item.category] = (out[item.category] || 0) + left;
    }
  }
  for (const e of db.equipment) {
    e.rentedQty = out[e.category] || 0;
    delete out[e.category];
  }
}

async function saveToStorage(notifySuccess = false, successMsg = '') {
  const ok = await enqueue(async () => {
    if (await resolveStorageMode() === 'browser') {
      return localBrowserSet(STORAGE_KEY, JSON.parse(JSON.stringify(db)));
    }
    return sendChanges();
  });
  if (ok && notifySuccess && successMsg) showToast(successMsg, 'success');
  return ok;
}

// Ги вчитува податоците. Ако базата не е достапна, чека: апликацијата никогаш не продолжува
// со празни податоци, за да не ги презапише вистинските.
async function loadFromStorage() {
  const isBrowserMode = await resolveStorageMode() === 'browser';
  // Го моли прелистувачот да не ги брише податоците кога му снемува простор
  if (isBrowserMode && navigator.storage?.persist) navigator.storage.persist().catch(() => { });
  for (; ;) {
    try {
      if (isBrowserMode) {
        const data = await localBrowserGet(STORAGE_KEY);
        if (data) useState(SkiShared.normalizeState({ clients: [], equipment: [], rentals: [], ...data }));
        showStatusBanner(null);
        return;
      }
      await moveOldBrowserData();
      const { revision, state, notice } = await callServer('/api/state');
      savedRevision = revision;
      if (state) {
        savedSnapshot = SkiShared.takeSnapshot(state);
        useState(state);
      }
      showStatusBanner(null);
      if (notice) showToast(notice, 'error', 0);
      return;
    } catch (e) {
      console.error('[load]', e);
      showStatusBanner('⚠️ Апликацијата не може да ги вчита податоците. '
        + (isBrowserMode ? '' : 'Проверете дали е отворен прозорецот „Ski Nadja Rental“ (START). ')
        + 'Се обидувам повторно...');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
}

function useState(state) {
  db = {
    ...state,
    settings: { ...db.settings, ...state.settings, prices: { ...DEFAULT_PRICES, ...(state.settings || {}).prices } }
  };
}

function getCurrencySymbol() {
  return db.settings.currency === 'MKD' ? ' ден.' : ' €';
}

const VIEW_RENDERERS = {
  dashboard: () => renderDashboard(),
  rentals: () => renderRentalsTable(),
  equipment: () => renderEquipmentTable(),
  clients: () => renderClientsTable(),
  payments: () => (currentPaymentsTab === 'list' ? renderPaymentsTable() : generateReport()),
  settings: () => setupSettingsPrices()
};

function isViewVisible(viewName) {
  const el = document.getElementById('view-' + viewName);
  return Boolean(el) && el.style.display !== 'none';
}

function renderCurrentView() {
  // Не ја освежува страницата додека некој пишува во неа
  const typing = document.activeElement && document.activeElement.closest('#view-settings input');
  const current = Object.keys(VIEW_RENDERERS).find(isViewVisible);
  if (current && !typing) VIEW_RENDERERS[current]();
}

function navigateTo(viewName) {
  document.querySelectorAll('.page-view').forEach(el => el.style.display = 'none');
  document.querySelectorAll('.bottom-nav-btn').forEach(btn => btn.classList.remove('active'));
  document.querySelectorAll('.desktop-nav-btn').forEach(btn => btn.classList.remove('active'));

  const target = document.getElementById('view-' + viewName);
  if (target) target.style.display = 'block';

  const mobBtn = document.getElementById('mob-nav-' + viewName);
  if (mobBtn) mobBtn.classList.add('active');

  const deskBtn = document.getElementById('desk-nav-' + viewName);
  if (deskBtn) deskBtn.classList.add('active');

  if (VIEW_RENDERERS[viewName]) VIEW_RENDERERS[viewName]();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function setupTheme() {
  document.body.setAttribute('data-theme', 'light');
}

function seedInitialStock() {
  db.isInitialized = true;
  const defaultQtyMap = {
    skis: 25, board: 12, sled: 10, poles: 25, boots: 30,
    helmet: 20, goggles: 15, gloves: 15, set: 15, suit: 12
  };
  db.equipment = Object.keys(CATEGORIES).map(key => ({
    id: 'cat_' + key,
    category: key,
    totalQty: defaultQtyMap[key] || 10,
    rentedQty: 0,
    pricePerDay: DEFAULT_PRICES[key] || 300,
    status: 'available',
    enabled: true,
    timesRentedCount: 0,
    notes: ''
  }));
}

function formatDuration(ms) {
  if (ms < 0) ms = 0;
  const totalMinutes = Math.floor(ms / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `${days}д ${remHours}ч`;
  }
  return `${hours}ч ${minutes < 10 ? '0' : ''}${minutes}м`;
}

function calculateDaysBetween(startDate, endDate) {
  const d1 = new Date(startDate);
  const d2 = new Date(endDate);
  d1.setHours(0, 0, 0, 0);
  d2.setHours(0, 0, 0, 0);
  const diffTime = d2 - d1;
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays + 1);
}

// Ажурирање на живите бројачи (секоја секунда) за поминатото време на картичките и во табелата ИЗНАЈМУВАЊА
function updateLiveCounters() {
  const now = Date.now();
  // Ажурирај го тајмерот на мобилните/Табла картички (.rental-timer)
  document.querySelectorAll('.rental-timer[data-start]').forEach(el => {
    const start = parseInt(el.getAttribute('data-start'));
    const span = el.querySelector('.timer-text');
    if (span) span.textContent = formatDuration(now - start);
  });
  // Ажурирај го третиот ред (поминато време) во десктоп табелата колона ИЗНАЈМЕНО
  document.querySelectorAll('.rentals-start-elapsed[data-start]').forEach(el => {
    const start = parseInt(el.getAttribute('data-start'));
    el.textContent = formatDuration(now - start);
  });
}

function buildCategoryChipsHtml(activeKey, onClickExpr, isButtonType = false, includeAll = true, qtyMap = null) {
  const typeAttr = isButtonType ? 'type="button" ' : '';
  let html = includeAll
    ? `<button ${typeAttr}class="chip ${activeKey === 'all' ? 'active' : ''}" onclick="${onClickExpr('all')}"><span class="chip-label">Сите</span></button>`
    : '';
  for (const [key, cat] of Object.entries(CATEGORIES)) {
    const qty = qtyMap ? (qtyMap[key] || 0) : 0;
    const qtySuffix = qty > 0 ? ` (${qty})` : '';
    html += `<button ${typeAttr}class="chip ${activeKey === key ? 'active' : ''}" onclick="${onClickExpr(key)}"><span class="chip-emoji">${cat.icon}</span><span class="chip-label">${cat.name}${qtySuffix}</span></button>`;
  }
  return html;
}

function setupCategoryChips() {
  const row = document.getElementById('equip-category-chips');
  if (!row) return;
  row.innerHTML = buildCategoryChipsHtml(
    activeEquipCategoryFilter,
    (key) => `filterEquipByCategory('${key}')`
  );
}

function filterEquipByCategory(catKey) {
  activeEquipCategoryFilter = catKey;
  setupCategoryChips();
  renderEquipmentTable();
}

// Гради HTML картичка за едно изнајмување (се користи во КОНТРОЛНА ТАБЛА и мобилната верзија на ИЗНАЈМУВАЊА)
function buildRentalCardHtml(r, now, cardClass = 'rental-card') {
  const isCompleted = r.status === 'completed';
  const isOverdue = !isCompleted && now > r.expectedReturnTime;
  const expDate = r.expectedReturnTime ? new Date(r.expectedReturnTime) : null;
  const expFormatted = expDate ? `${expDate.getHours().toString().padStart(2, '0')}:${expDate.getMinutes().toString().padStart(2, '0')}` : '';
  // Форматирање само на датумот за очекувано враќање (без час) за приказ во rental-timer десно
  const expDateOnlyStr = expDate ? formatDate(expDate) : '';
  const durationMs = isCompleted ? ((r.actualReturnTime || now) - r.startTime) : (now - r.startTime);
  const returnedDateStr = r.actualReturnTime
    ? `${formatDate(r.actualReturnTime)} ${new Date(r.actualReturnTime).getHours().toString().padStart(2, '0')}:${new Date(r.actualReturnTime).getMinutes().toString().padStart(2, '0')}`
    : '';
  // Проверува дали изнајмувањето има нови картички/коментари по парче (за да се сочува legacy r.rentalCard само кај стари записи)
  const hasPerPieceNotes = (r.items || []).some(item => getItemPieceNotes(item).length > 0);
  const phoneText = r.clientSnapshot?.phone ? `📞 ${escapeHtml(r.clientSnapshot.phone)}` : '';
  const memberCardText = r.clientSnapshot?.cardNumber ? `${phoneText ? ' | ' : ''}💳 ${escapeHtml(r.clientSnapshot.cardNumber)}` : '';

  return `
    <div class="${cardClass} ${isOverdue ? 'overdue' : ''}">
      <div>
        <div class="data-card-header">
          <div>
            <strong style="font-size:1rem; color:var(--primary); cursor:pointer;" onclick="openClientDetailsModal('${r.clientId}')">${escapeHtml(r.clientSnapshot.firstName)} ${escapeHtml(r.clientSnapshot.lastName)}</strong>
            ${(phoneText || memberCardText) ? `<div style="font-size:0.8rem; color:var(--text-muted);">${phoneText}${memberCardText}</div>` : ''}
          </div>
          <div style="display:flex; align-items:center; gap:0.35rem; flex-shrink:0;">
            ${(!hasPerPieceNotes && r.rentalCard) ? `<span class="badge badge-primary">🏷️ ${escapeHtml(r.rentalCard)}</span>` : ''}
            <span class="badge badge-gray">${escapeHtml(formatRentalCode(r))}</span>
          </div>
        </div>

        <!-- Ред со тајмер: лево поминато време (⏱), десно (right-aligned) датум на очекувано враќање без час -->
        <div class="rental-timer" ${isCompleted ? '' : `data-start="${r.startTime}"`}>
          <span style="display:inline-flex; align-items:center; gap:6px;">
            <span>⏱</span>
            <span class="timer-text">${formatDuration(durationMs)}</span>
          </span>
          ${expDateOnlyStr ? `<span class="rental-expected-date" title="Очекувано враќање">📅 ${escapeHtml(expDateOnlyStr)}</span>` : ''}
        </div>

${false ? `<div style="font-size: 0.8rem; color: ${isOverdue ? 'var(--danger)' : 'var(--text-muted)'}; margin-bottom: 0.4rem; font-weight: ${isOverdue ? '700' : '500'};">
  ${isCompleted ? `✅ Вратено: ${returnedDateStr}` : (isOverdue ? `⚠️ РОКОТ Е ПОМИНАТ: ${expFormatted}` : `📅 Рок: ${expFormatted}`)}
</div>` : ''}

        <!-- Листа на изнајмена опрема: секое изнајмено парче се прикажува во посебен ред без 1x/2x префикс,
             со соодветниот таг за картичка/коментар веднаш до него (пречкртано за вратените парчиња) -->
        <div class="rental-items-list">
          ${(r.items || []).map(item => {
    const totalQty = item.quantity || 1;
    const returnedQty = Math.min(totalQty, Math.max(0, item.returned ? totalQty : (item.returnedQuantity || 0)));
    const cat = CATEGORIES[item.category];
    const catLabel = cat ? cat.name.toUpperCase() : (item.code || item.category || 'Опрема');
    const rawPieceNotes = Array.isArray(item.pieceNotes) ? item.pieceNotes : [];
    const pieceRows = [];

    for (let pieceIdx = 0; pieceIdx < totalQty; pieceIdx++) {
      const isPieceReturned = item.returned || pieceIdx < returnedQty;
      const note = typeof rawPieceNotes[pieceIdx] === 'string' ? rawPieceNotes[pieceIdx].trim() : '';
      const noteHtml = note ? `<span class="gear-piece-note-tag${isPieceReturned ? ' returned' : ''}">🏷️ ${escapeHtml(note)}</span>` : '';
      const badgeHtml = isPieceReturned
        ? '<span class="badge badge-success">Вратено</span>'
        : '<span class="badge badge-danger">Изнајмено</span>';

      pieceRows.push(`
              <div class="rental-item-row ${isPieceReturned ? 'item-returned' : ''}">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; min-width:0;">
                  <span style="display:inline-flex; align-items:center; gap:6px;"><span class="chip-emoji">${cat?.icon || '🎿'}</span><span class="rental-item-label"><strong>${escapeHtml(catLabel)}</strong></span></span>
                  ${noteHtml}
                </div>
                ${badgeHtml}
              </div>
            `);
    }
    return pieceRows.join('');
  }).join('')}
        </div>

        ${r.notes ? `
          <div style="margin-top: var(--space-2);">
            <div style="font-size: 0.82rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; color: var(--color-text); ">Забелешка:</div>
            <div style="font-size: 0.82rem; font-weight: 700; color: var(--color-red); ">
              ${escapeHtml(r.notes)}
            </div>
          </div>
        ` : ''}
      </div>

      <div class="rental-card-footer">
        <div style="display: none;">
          <div class="payment-status">
            ДОЛГ: ${!r.isPaid ? r.totalAmount.toFixed(1) : 0}${getCurrencySymbol()}
          </div>
        </div>

        <div style="display:flex; gap: 0.35rem; margin-left: auto; flex-wrap: wrap;">
          ${!isCompleted ? `
            <button class="btn btn-secondary btn-sm" onclick="openEditRentalModal('${r.id}')" title="Измени изнајмување">
              ✏️
            </button>

            <button class="btn btn-success btn-sm" onclick="openReturnModal('${r.id}')">
              <span>📥</span> Врати
            </button>
            
          ` : ''}
          ${!r.isPaid ? `
            <button class="btn btn-primary btn-sm" onclick="quickMarkPaid('${r.id}')">
              <span>💳</span> Наплати
            </button>
          ` : ''}
          
        </div>
      </div>
    </div>
  `;
}

// ==========================================
// TRANSLITERATED SEARCH (Cyrillic <-> Latin)
// ==========================================
const CYR_LAT_MAP = {
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd',
  'ѓ': 'gj', 'е': 'e', 'ж': 'zh', 'з': 'z', 'ѕ': 'dz',
  'и': 'i', 'ј': 'j', 'к': 'k', 'л': 'l', 'љ': 'lj',
  'м': 'm', 'н': 'n', 'њ': 'nj', 'о': 'o', 'п': 'p',
  'р': 'r', 'с': 's', 'т': 't', 'ќ': 'kj', 'у': 'u',
  'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'ch', 'џ': 'dz',
  'ш': 'sh',
  'ђ': 'dj', 'ћ': 'c', 'й': 'j', 'ю': 'ju', 'я': 'ja',
  'ё': 'e', 'щ': 'sht', 'ъ': 'a', 'ь': '', 'ы': 'i', 'э': 'e',
  'š': 'sh', 'č': 'ch', 'ć': 'c', 'ž': 'zh', 'đ': 'dj'
};

function translitToLatin(str) {
  const lower = String(str || '').normalize('NFC').toLowerCase();
  let out = '';
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    out += CYR_LAT_MAP[ch] !== undefined ? CYR_LAT_MAP[ch] : ch;
  }
  return out.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function getTranslitForms(str) {
  const strict = translitToLatin(str);
  const relaxed = strict
    .replace(/dzh/g, 'dz')
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/zh/g, 'z')
    .replace(/gj/g, 'g')
    .replace(/kj/g, 'k')
    .replace(/q/g, 'k')
    .replace(/w/g, 'v')
    .replace(/x/g, 'ks')
    .replace(/y/g, 'j');
  const alt = strict
    .replace(/dzh/g, 'dj')
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/zh/g, 'z')
    .replace(/kj/g, 'c')
    .replace(/gj/g, 'dj')
    .replace(/dz/g, 'dj')
    .replace(/y/g, 'j');
  return [strict, relaxed, alt];
}

function matchesTranslitSearch(haystack, query) {
  const q = String(query || '').trim();
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  const hayForms = getTranslitForms(haystack);
  return tokens.every(tok => {
    const tokForms = getTranslitForms(tok);
    return tokForms.some(tf => hayForms.some(hf => hf.includes(tf)));
  });
}

// DASHBOARD RENDERING
function renderDashboard() {
  const query = (document.getElementById('dash-search')?.value || '').trim();
  const statusFilter = document.getElementById('dash-status-filter')?.value || 'all';
  const now = Date.now();

  const activeRentals = (db.rentals || []).filter(r => r.status === 'active' || r.status === 'partially_returned');

  let itemsOutCount = 0;
  let overdueCount = 0;
  activeRentals.forEach(r => {
    const activeItems = (r.items || []).reduce((s, i) => s + (i.returned ? 0 : Math.max(0, (i.quantity || 1) - (i.returnedQuantity || 0))), 0);
    itemsOutCount += activeItems;
    if (now > r.expectedReturnTime) overdueCount++;
  });

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayRevenue = (db.rentals || [])
    .filter(r => r.isPaid && r.paidAt && r.paidAt >= todayStart.getTime())
    .reduce((sum, r) => sum + (r.totalAmount || 0), 0);

  //      <!-- Quick Top Metrics -->
  // document.getElementById('dash-active-count').textContent = activeRentals.length;
  // document.getElementById('dash-items-out').textContent = itemsOutCount;
  // document.getElementById('dash-overdue-count').textContent = overdueCount;


  const revEl = document.getElementById('dash-today-rev');
  if (revEl) revEl.textContent = todayRevenue.toFixed(1) + getCurrencySymbol();

  let filtered = activeRentals.filter(r => {
    const isOverdue = now > r.expectedReturnTime;
    if (statusFilter === 'overdue' && !isOverdue) return false;
    if (statusFilter === 'unpaid' && r.isPaid) return false;

    if (query) {
      const clientText = `${r.clientSnapshot?.firstName || ''} ${r.clientSnapshot?.lastName || ''} ${r.clientSnapshot?.phone || ''} ${r.clientSnapshot?.cardNumber || ''} ${r.rentalCard || ''}`;
      // Вклучува пребарување и по внесените картички/коментари за секое парче опрема (pieceNotes)
      const itemsText = (r.items || []).map(i => `${CATEGORIES[i.category]?.name || ''} ${i.code || ''} ${i.name || ''} ${i.size || ''} ${getItemPieceNotes(i).join(' ')}`).join(' ');
      return matchesTranslitSearch(`${clientText} ${itemsText}`, query);
    }
    return true;
  });

  filtered.sort((a, b) => {
    const aOver = now > a.expectedReturnTime;
    const bOver = now > b.expectedReturnTime;
    if (aOver && !bOver) return -1;
    if (!aOver && bOver) return 1;
    return a.startTime - b.startTime;
  });

  const container = document.getElementById('dash-rentals-container');
  if (!container) return;

  if (filtered.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 2rem 1rem; color: var(--text-muted);">
        <div style="font-size: 2.2rem; margin-bottom: 0.35rem;">⛷️</div>
        <p style="font-weight: 600;">Нема активни изнајмувања.</p>
        <p style="font-size: 0.8rem; margin-top: 0.2rem;">Притиснете на копчето ➕ за ново изнајмување.</p>
      </div>
    `;
  } else {
    container.innerHTML = filtered.map(r => buildRentalCardHtml(r, now, 'rental-card')).join('');
  }

  const stockContainer = document.getElementById('dash-category-stock');
  if (stockContainer) {
    let stockHtml = '';
    for (const [key, cat] of Object.entries(CATEGORIES)) {
      const catItems = (db.equipment || []).filter(e => e.category === key && e.enabled);
      const totalInCat = catItems.reduce((s, e) => s + (e.totalQty ?? 1), 0);
      const rentedInCat = catItems.reduce((s, e) => s + (e.rentedQty ?? (e.status === 'rented' ? 1 : 0)), 0);
      const availableInCat = Math.max(0, totalInCat - rentedInCat);
      const pct = totalInCat > 0 ? Math.round((availableInCat / totalInCat) * 100) : 0;

      stockHtml += `
        <div style="background-color: var(--bg); border: 1px solid var(--surface-border); border-radius: var(--radius-sm); padding: 0.6rem;">
          <div style="display:flex; justify-content:space-between; font-weight:600; font-size: 0.85rem;">
            <span>${cat.icon} ${cat.name}</span>
            <span style="color: ${availableInCat === 0 ? 'var(--danger)' : 'var(--success)'};">${availableInCat}/${totalInCat}</span>
          </div>
          <div style="width:100%; height: 5px; background-color: var(--surface-border); border-radius: 3px; margin-top: 0.35rem; overflow: hidden;">
            <div style="width: ${pct}%; height: 100%; background-color: ${availableInCat === 0 ? 'var(--danger)' : 'var(--primary)'};"></div>
          </div>
        </div>
      `;
    }
    stockContainer.innerHTML = stockHtml;
  }
}

// ==========================================
// RENTALS & HISTORY VIEW (Cards on Phone)
// ==========================================
function switchRentalsTab(tab) {
  currentRentalsTab = tab;
  document.getElementById('tab-rentals-active').classList.toggle('active', tab === 'active');
  document.getElementById('tab-rentals-history').classList.toggle('active', tab === 'history');
  document.getElementById('tab-rentals-all').classList.toggle('active', tab === 'all');
  renderRentalsTable();
}

function renderRentalsTable() {
  if (!isViewVisible('rentals')) return; // се исцртува кога ќе се отвори
  const query = (document.getElementById('rentals-search')?.value || '').trim();
  const payFilter = document.getElementById('rentals-pay-filter')?.value || 'all';

  let list = (db.rentals || []).filter(r => {
    if (currentRentalsTab === 'active' && r.status === 'completed') return false;
    if (currentRentalsTab === 'history' && (r.status === 'active' || r.status === 'partially_returned')) return false;
    if (payFilter === 'paid' && !r.isPaid) return false;
    if (payFilter === 'unpaid' && r.isPaid) return false;

    if (query) {
      const clientText = `${r.clientSnapshot?.firstName || ''} ${r.clientSnapshot?.lastName || ''} ${r.clientSnapshot?.phone || ''} ${r.clientSnapshot?.cardNumber || ''} ${r.rentalCard || ''}`;
      // Вклучува пребарување и по картички/коментари за поединечни парчиња (pieceNotes), дневен број (001) и општа забелешка
      const itemsText = (r.items || []).map(i => `${CATEGORIES[i.category]?.name || ''} ${i.code || ''} ${i.name || ''} ${i.size || ''} ${getItemPieceNotes(i).join(' ')}`).join(' ');
      return matchesTranslitSearch(`${clientText} ${formatRentalCode(r)} ${itemsText} ${r.notes || ''}`, query);
    }
    return true;
  });

  list.sort((a, b) => b.startTime - a.startTime);

  const mobContainer = document.getElementById('rentals-mobile-list');
  const deskTbody = document.getElementById('rentals-table-body');

  if (list.length === 0) {
    if (mobContainer) mobContainer.innerHTML = `<div style="text-align:center; padding:1.5rem; color:var(--text-muted);">Нема изнајмувања.</div>`;
    if (deskTbody) deskTbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2rem; color:var(--text-muted);">Нема изнајмувања.</td></tr>`;
    return;
  }

  if (mobContainer) {
    const now = Date.now();
    mobContainer.innerHTML = list.map(r => buildRentalCardHtml(r, now, 'data-card')).join('');
  }

  // Генерирање на 7-колонската десктоп табела во ИЗНАЈМУВАЊА:
  // 1. Клиент & Телефон | 2. Изнајмена опрема (+ тагови за картичка десно) | 3. Забелешка | 4. Изнајмено (датум/час/траење) | 5. Враќање (датум) | 6. Платено | 7. Акции
  if (deskTbody) {
    const now = Date.now();
    deskTbody.innerHTML = list.map(r => {
      const isCompleted = r.status === 'completed';
      const isOverdue = !isCompleted && r.expectedReturnTime && now > r.expectedReturnTime;
      const start = new Date(r.startTime);
      const startDateOnly = formatDate(start);
      const startTimeOnly = `${start.getHours().toString().padStart(2, '0')}:${start.getMinutes().toString().padStart(2, '0')}`;
      const durationStr = r.actualReturnTime ? formatDuration(r.actualReturnTime - r.startTime) : formatDuration(now - r.startTime);
      const expectedDateStr = r.expectedReturnTime ? formatDate(r.expectedReturnTime) : '-';
      const hasPerPieceNotes = (r.items || []).some(i => getItemPieceNotes(i).length > 0);

      // Гради посебен ред (rentals-gear-row) за СЕКОЕ изнајмено парче опрема (без 1x/2x префикс),
      // со соодветниот таг за картичка/коментар веднаш десно од беџот (пречкртан кога парчето е вратено)
      const itemsBadgeStr = (r.items || []).map((i, itemIdx) => {
        const cat = CATEGORIES[i.category];
        const icon = cat?.icon || '🎿';
        const catLabel = cat ? cat.name.toUpperCase() : (i.code || i.category || 'Опрема');
        const totalQty = i.quantity || 1;
        const returnedQty = Math.min(totalQty, Math.max(0, i.returned ? totalQty : (i.returnedQuantity || 0)));
        const rawPieceNotes = Array.isArray(i.pieceNotes) ? i.pieceNotes : [];
        const pieceRows = [];

        for (let pieceIdx = 0; pieceIdx < totalQty; pieceIdx++) {
          const isPieceReturned = i.returned || pieceIdx < returnedQty;
          const note = typeof rawPieceNotes[pieceIdx] === 'string' ? rawPieceNotes[pieceIdx].trim() : '';
          const legacyNote = (!note && !hasPerPieceNotes && itemIdx === 0 && pieceIdx === 0 && r.rentalCard) ? r.rentalCard : '';
          const finalNote = note || legacyNote;
          const notesHtml = finalNote ? renderPieceNoteTagsHtml([finalNote], isPieceReturned) : '';

          pieceRows.push(`
            <div class="rentals-gear-row">
              <span class="badge ${isPieceReturned ? 'rental-table-item-returned' : 'rental-table-item-rented'}">
                ${icon} <span class="rental-item-label">${escapeHtml(catLabel)}</span>
              </span>
              ${notesHtml ? `<span class="rentals-piece-notes-inline">${notesHtml}</span>` : ''}
            </div>
          `);
        }
        return pieceRows.join('');
      }).join('');

      return `
        <tr>
          <td><strong>${escapeHtml(formatRentalCode(r))}</strong></td>
          <td>
            <strong style="color:var(--primary); cursor:pointer;" onclick="openClientDetailsModal('${r.clientId}')">${escapeHtml(r.clientSnapshot.firstName)} ${escapeHtml(r.clientSnapshot.lastName)}</strong>
            ${r.clientSnapshot.phone ? `<br><span style="color:var(--text-muted); font-size:0.8rem;">${escapeHtml(r.clientSnapshot.phone)}</span>` : ''}
          </td>
          <td class="rentals-col-gear"><div class="rentals-gear-badges">${itemsBadgeStr}</div></td>
          <td class="rentals-col-notes">${r.notes ? `<span style="font-size:0.82rem; font-style: italic; font-weight:700; ">${escapeHtml(r.notes)}</span>` : '<span style="color:var(--text-muted);">-</span>'}</td>
          <td>
            <!-- Колона ИЗНАЈМЕНО во 3 реда: датум, час на изнајмување, и поминато време -->
            <div class="rentals-start-cell">
              <span class="rentals-start-date">${escapeHtml(startDateOnly)}</span>
              
              <span class="rentals-start-time">${escapeHtml(startTimeOnly)}</span>
              <br /> <span></span>
              <span class="rentals-start-elapsed" ${isCompleted ? '' : `data-start="${r.startTime}"`}>${escapeHtml(durationStr)}</span>
            </div>
          </td>
          <td>
            <!-- Колона ВРАЌАЊЕ: го прикажува само датумот за очекувано враќање (без час) -->
            <span style="font-weight:${isOverdue ? '700' : '600'}; color:${isOverdue ? 'var(--color-red)' : 'var(--color-text)'};">${escapeHtml(expectedDateStr)}</span>
          </td>
          <td><span class="badge ${r.isPaid ? 'badge-success' : 'badge-warning'}">${r.isPaid ? 'Платено' : 'Ненаплатено'}</span></td>
          <td>
            <div class="rentals-actions-stack">
              ${(r.status === 'active' || r.status === 'partially_returned') ? `<button class="btn btn-secondary btn-sm" onclick="openEditRentalModal('${r.id}')">✏️ Измени</button><button class="btn btn-success btn-sm" onclick="openReturnModal('${r.id}')">Врати</button>` : ''}
              ${!r.isPaid ? `<button class="btn btn-primary btn-sm" onclick="quickMarkPaid('${r.id}')">Наплати</button>` : ''}
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }
}

// ==========================================
// EQUIPMENT VIEW (Plain Piece Counts per Category)
// ==========================================
function renderEquipmentTable() {
  if (!isViewVisible('equipment')) return;
  const query = (document.getElementById('equip-search')?.value || '').trim();
  const statusFilter = document.getElementById('equip-status-filter')?.value || 'all';

  const catOrder = Object.keys(CATEGORIES);

  let list = (db.equipment || []).filter(e => {
    const total = e.totalQty ?? 1;
    const rented = e.rentedQty ?? 0;
    const avail = Math.max(0, total - rented);

    if (activeEquipCategoryFilter !== 'all' && e.category !== activeEquipCategoryFilter) return false;
    if (statusFilter === 'available' && (!e.enabled || avail <= 0)) return false;
    if (statusFilter === 'rented' && rented <= 0) return false;
    if (statusFilter === 'disabled' && e.enabled) return false;

    if (query) {
      const catName = CATEGORIES[e.category]?.name || '';
      return matchesTranslitSearch(`${catName} ${e.notes || ''}`, query);
    }
    return true;
  });

  list.sort((a, b) => catOrder.indexOf(a.category) - catOrder.indexOf(b.category));

  const mobContainer = document.getElementById('equip-mobile-list');
  const deskTbody = document.getElementById('equip-table-body');

  if (list.length === 0) {
    if (mobContainer) mobContainer.innerHTML = `<div style="text-align:center; padding:1.5rem; color:var(--text-muted);">Нема опрема.</div>`;
    if (deskTbody) deskTbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:2rem; color:var(--text-muted);">Нема опрема.</td></tr>`;
    return;
  }

  if (mobContainer) {
    mobContainer.innerHTML = list.map(e => {
      const cat = CATEGORIES[e.category] || { name: e.category, icon: '🎿' };
      const total = e.totalQty ?? 1;
      const rented = e.rentedQty ?? 0;
      const avail = Math.max(0, total - rented);

      let badge = `<span class="badge badge-success">🟢 ${avail}/${total} слободни</span>`;
      if (!e.enabled) badge = '<span class="badge badge-gray">⚪ Исклучено</span>';
      else if (avail === 0) badge = `<span class="badge badge-danger">🔴 0/${total} слободни</span>`;

      return `
        <div class="data-card">
          <div class="data-card-header">
            <div>
              <strong style="font-size:1.05rem; display:inline-flex; align-items:center; gap:6px;"><span class="chip-emoji">${cat.icon}</span><span>${escapeHtml(cat.name)}</span></strong>
              ${e.notes ? `<div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.15rem;">${escapeHtml(e.notes)}</div>` : ''}
            </div>
            ${badge}
          </div>

          <div class="data-card-row">
            <span style="color:var(--text-muted);">Вкупно / Изнајмени:</span>
            <strong>${total} / ${rented}</strong>
          </div>

          <div class="data-card-row">
            <span style="color:var(--text-muted);">Цена по ден:</span>
            <strong>${(e.pricePerDay || 0).toFixed(1)}${getCurrencySymbol()}</strong>
          </div>

          <div class="data-card-actions">
            <label style="display:flex; align-items:center; gap:0.35rem; font-size:0.8rem; margin-right:auto;">
              <input type="checkbox" ${e.enabled ? 'checked' : ''} onchange="toggleEquipmentEnabled('${e.id}', this.checked)"> Активно
            </label>
            <button class="btn btn-secondary btn-sm" onclick="editEquipmentItem('${e.id}')">✏️ Уреди</button>
            <button class="btn btn-danger btn-sm" onclick="deleteEquipmentItem('${e.id}')">❌</button>
          </div>
        </div>
      `;
    }).join('');
  }

  if (deskTbody) {
    deskTbody.innerHTML = list.map(e => {
      const cat = CATEGORIES[e.category] || { name: e.category, icon: '🎿' };
      const total = e.totalQty ?? 1;
      const rented = e.rentedQty ?? 0;
      const avail = Math.max(0, total - rented);
      const statusBadge = !e.enabled
        ? '<span class="badge badge-gray">⚪ Исклучено</span>'
        : (avail === 0 ? '<span class="badge badge-danger">🔴 Нема залиха</span>' : '<span class="badge badge-success">🟢 Достапно</span>');

      return `
        <tr>
          <td>${statusBadge}</td>
          <td><span style="display:inline-flex; align-items:center; gap:6px;"><span class="chip-emoji">${cat.icon}</span> <strong>${escapeHtml(cat.name)}</strong></span></td>
          <td><strong>${total}</strong></td>
          <td>${rented}</td>
          <td><strong>${avail}</strong></td>
          <td>${(e.pricePerDay || 0).toFixed(1)}${getCurrencySymbol()}</td>
          <td>${e.timesRentedCount || 0}</td>
          <td><input type="checkbox" ${e.enabled ? 'checked' : ''} onchange="toggleEquipmentEnabled('${e.id}', this.checked)"></td>
          <td><span style="font-size:0.8rem; color:var(--text-muted);">${escapeHtml(e.notes || '-')}</span></td>
          <td>
            <div style="display:flex; gap:0.3rem;">
              <button class="btn btn-secondary btn-sm" onclick="editEquipmentItem('${e.id}')">✏️</button>
              <button class="btn btn-danger btn-sm" onclick="deleteEquipmentItem('${e.id}')">❌</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }
}

function toggleEquipmentEnabled(id, enabled) {
  const item = db.equipment.find(e => e.id === id);
  if (item) {
    item.enabled = enabled;
    saveToStorage();
    renderEquipmentTable();
    renderDashboard();
    const catName = CATEGORIES[item.category]?.name || item.category;
    showToast(`Опремата "${catName}" е ${enabled ? 'овозможена' : 'оневозможена'}!`, 'success');
  }
}

function deleteEquipmentItem(id) {
  const item = db.equipment.find(e => e.id === id);
  if (!item) return;

  if ((item.rentedQty || 0) > 0) {
    showToast('Не може да се избрише опрема која во моментов има изнајмени парчиња!', 'error');
    return;
  }

  const catName = CATEGORIES[item.category]?.name || item.category;
  if (confirm(`Дали сакате да ја избришете опремата "${catName}"?`)) {
    db.equipment = db.equipment.filter(e => e.id !== id);
    saveToStorage();
    renderEquipmentTable();
    renderDashboard();
    showToast(`Опремата "${catName}" е успешно избришана!`, 'success');
  }
}

function openNewEquipmentModal() {
  document.getElementById('equip-modal-title').innerHTML = '<span>🎿</span> Нова опрема';
  document.getElementById('eq-edit-id').value = '';
  document.getElementById('eq-category').value = 'skis';
  document.getElementById('eq-qty').value = 10;
  document.getElementById('eq-price').value = getCategoryPrice('skis');
  document.getElementById('eq-notes').value = '';
  document.getElementById('eq-enabled').value = 'true';
  openModal('modal-equipment');
}

function editEquipmentItem(id) {
  const item = db.equipment.find(e => e.id === id);
  if (!item) return;

  document.getElementById('equip-modal-title').innerHTML = '<span>✏️</span> Уреди опрема';
  document.getElementById('eq-edit-id').value = item.id;
  document.getElementById('eq-category').value = item.category;
  document.getElementById('eq-qty').value = item.totalQty ?? 1;
  document.getElementById('eq-price').value = item.pricePerDay;
  document.getElementById('eq-notes').value = item.notes || '';
  document.getElementById('eq-enabled').value = item.enabled ? 'true' : 'false';
  openModal('modal-equipment');
}

function saveEquipmentItem() {
  const editId = document.getElementById('eq-edit-id').value;
  const category = document.getElementById('eq-category').value;
  const totalQty = Math.max(0, parseInt(document.getElementById('eq-qty').value, 10) || 0);
  const price = parseFloat(document.getElementById('eq-price').value);
  const notes = document.getElementById('eq-notes').value.trim();
  const enabled = document.getElementById('eq-enabled').value === 'true';

  const finalPrice = (!isNaN(price) && price >= 0) ? price : (DEFAULT_PRICES[category] || 300);
  const catName = CATEGORIES[category]?.name || category;

  if (editId) {
    const item = db.equipment.find(e => e.id === editId);
    if (item) {
      item.category = category;
      item.totalQty = totalQty;
      item.pricePerDay = finalPrice;
      item.notes = notes;
      item.enabled = enabled;
    }
    showToast(`Опремата "${catName}" е успешно ажурирана!`, 'success');
  } else {
    const existing = db.equipment.find(e => e.category === category);
    if (existing) {
      existing.totalQty = (existing.totalQty || 0) + totalQty;
      existing.pricePerDay = finalPrice;
      if (notes) existing.notes = notes;
      existing.enabled = enabled;
      showToast(`Додадени +${totalQty} парчиња во "${catName}" (Вкупно: ${existing.totalQty})!`, 'success');
    } else {
      db.equipment.push({
        id: 'cat_' + category,
        category,
        totalQty,
        rentedQty: 0,
        pricePerDay: finalPrice,
        status: 'available',
        enabled,
        timesRentedCount: 0,
        notes
      });
      showToast(`Опремата "${catName}" (${totalQty}) е успешно додадена!`, 'success');
    }
  }

  db.settings.prices[category] = finalPrice;
  syncRentedCounts();
  saveToStorage();
  closeModal('modal-equipment');
  renderEquipmentTable();
  renderDashboard();
}

function openBulkPriceModal() {
  openModal('modal-bulk-price');
}

function confirmBulkPriceUpdate() {
  const cat = document.getElementById('bp-category').value;
  const newPrice = parseFloat(document.getElementById('bp-new-price').value);

  if (isNaN(newPrice) || newPrice < 0) {
    showToast('Внесете валидна цена!', 'error');
    return;
  }

  db.equipment.forEach(e => {
    if (cat === 'all' || e.category === cat) e.pricePerDay = newPrice;
  });
  if (db.settings && db.settings.prices) {
    for (const k of Object.keys(CATEGORIES)) {
      if (cat === 'all' || k === cat) db.settings.prices[k] = newPrice;
    }
  }

  saveToStorage();
  closeModal('modal-bulk-price');
  renderEquipmentTable();
  showToast('Цените на опремата се успешно ажурирани!', 'success');
}

// ==========================================
// CLIENTS VIEW (Cards on Phone & Desktop Table with Pagination)
// ==========================================
let currentClientsPage = 1;
const CLIENTS_PER_PAGE = 100;
let lastClientsSearchQuery = '';

function goToClientsPage(page) {
  currentClientsPage = page;
  renderClientsTable();
  const card = document.querySelector('#view-clients .card');
  if (card) {
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function renderClientsTable() {
  if (!isViewVisible('clients')) return;
  const query = (document.getElementById('clients-search')?.value || '').trim();

  // Reset to page 1 if search query changed
  if (query.toLowerCase() !== lastClientsSearchQuery) {
    currentClientsPage = 1;
    lastClientsSearchQuery = query.toLowerCase();
  }

  let list = (db.clients || []).filter(c => {
    if (query) {
      return matchesTranslitSearch(`${c.firstName || ''} ${c.lastName || ''} ${c.phone || ''} ${c.cardNumber || ''} ${c.notes || ''}`, query);
    }
    return true;
  });

  list.sort((a, b) => (a.firstName + a.lastName).localeCompare(b.firstName + b.lastName, 'mk-MK'));

  const mobContainer = document.getElementById('clients-mobile-list');
  const deskTbody = document.getElementById('clients-table-body');
  const paginationEl = document.getElementById('clients-pagination');

  if (list.length === 0) {
    if (mobContainer) mobContainer.innerHTML = `<div style="text-align:center; padding:1.5rem; color:var(--text-muted);">Нема клиенти.</div>`;
    if (deskTbody) deskTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:2rem; color:var(--text-muted);">Нема клиенти.</td></tr>`;
    if (paginationEl) {
      paginationEl.style.display = 'none';
      paginationEl.innerHTML = '';
    }
    return;
  }

  const totalPages = Math.max(1, Math.ceil(list.length / CLIENTS_PER_PAGE));
  if (currentClientsPage > totalPages) currentClientsPage = totalPages;
  if (currentClientsPage < 1) currentClientsPage = 1;

  const startIndex = (currentClientsPage - 1) * CLIENTS_PER_PAGE;
  const endIndex = Math.min(startIndex + CLIENTS_PER_PAGE, list.length);
  const pagedList = list.slice(startIndex, endIndex);

  if (mobContainer) {
    mobContainer.innerHTML = pagedList.map(c => {
      const clientRentals = (db.rentals || []).filter(r => r.clientId === c.id);
      const activeRental = clientRentals.find(r => r.status === 'active' || r.status === 'partially_returned');

      return `
        <div class="data-card">
          <div class="data-card-header">
            <div>
              <strong style="font-size:1.05rem; color:var(--primary); cursor:pointer;" onclick="openClientDetailsModal('${c.id}')">
                ${escapeHtml(c.firstName)} ${escapeHtml(c.lastName)}
              </strong>
              <div style="font-size:0.85rem; color:var(--text); margin-top:0.15rem;">📞 ${escapeHtml(c.phone)}</div>
            </div>
            ${c.cardNumber ? `<span class="badge badge-primary">💳 ${escapeHtml(c.cardNumber)}</span>` : ''}
          </div>

          <div class="data-card-row">
            <span style="color:var(--text-muted);">Вкупно изнајмувања:</span>
            <span class="badge badge-gray">${clientRentals.length}</span>
          </div>

          ${activeRental ? `
            <div class="data-card-row" style="background:var(--primary-light); padding:0.4rem; border-radius:var(--radius-sm);">
              <span style="font-size:0.8rem; color:var(--primary); font-weight:700;">🔴 Има активна опрема</span>
              <button class="btn btn-success btn-sm" style="min-height:30px; padding:0.2rem 0.5rem;" onclick="openReturnModal('${activeRental.id}')">Врати</button>
            </div>
          ` : ''}

          <div class="data-card-actions">
            <button class="btn btn-secondary btn-sm" onclick="openClientDetailsModal('${c.id}')">📜 Историја</button>
            <button class="btn btn-secondary btn-sm" onclick="editClientItem('${c.id}')">✏️</button>
            <button class="btn btn-danger btn-sm" onclick="deleteClientItem('${c.id}')">🗑️</button>
          </div>
        </div>
      `;
    }).join('');
  }

  if (deskTbody) {
    deskTbody.innerHTML = pagedList.map(c => {
      const clientRentals = (db.rentals || []).filter(r => r.clientId === c.id);
      const activeRental = clientRentals.find(r => r.status === 'active' || r.status === 'partially_returned');
      let activeHtml = activeRental ? `<span class="badge badge-danger" style="cursor:pointer;" onclick="openReturnModal('${activeRental.id}')">🔴 Врати</span>` : '<span style="color:var(--text-muted);">-</span>';

      return `
        <tr>
          <td><strong style="cursor:pointer; color:var(--primary);" onclick="openClientDetailsModal('${c.id}')">${escapeHtml(c.firstName)} ${escapeHtml(c.lastName)}</strong></td>
          <td><strong>${escapeHtml(c.phone)}</strong></td>
          <td>${escapeHtml(c.cardNumber || '-')}</td>
          <td><span class="badge badge-gray">${clientRentals.length}</span></td>
          <td>${activeHtml}</td>
          <td><span style="font-size:0.8rem; color:var(--text-muted);">${escapeHtml(c.notes || '-')}</span></td>
          <td>
            <div style="display:flex; gap:0.3rem;">
              <button class="btn btn-secondary btn-sm" onclick="openClientDetailsModal('${c.id}')">📜</button>
              <button class="btn btn-secondary btn-sm" onclick="editClientItem('${c.id}')">✏️</button>
              <button class="btn btn-danger btn-sm" onclick="deleteClientItem('${c.id}')">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  // Render Pagination Bar
  if (paginationEl) {
    paginationEl.style.display = 'flex';
    const showingFrom = startIndex + 1;
    const showingTo = endIndex;

    if (totalPages <= 1) {
      paginationEl.innerHTML = `
        <div class="pagination-info">Прикажани <strong>${list.length}</strong> клиенти</div>
        <div></div>
      `;
    } else {
      paginationEl.innerHTML = `
        <div class="pagination-info">Прикажани <strong>${showingFrom}–${showingTo}</strong> од <strong>${list.length}</strong> клиенти (100 по страна)</div>
        <div class="pagination-controls">
          <button class="pagination-btn" onclick="goToClientsPage(1)" ${currentClientsPage === 1 ? 'disabled' : ''} title="Прва страна">«</button>
          <button class="pagination-btn" onclick="goToClientsPage(${currentClientsPage - 1})" ${currentClientsPage === 1 ? 'disabled' : ''} title="Претходна страна">‹ Претходна</button>
          <span class="pagination-current">Страна ${currentClientsPage} од ${totalPages}</span>
          <button class="pagination-btn" onclick="goToClientsPage(${currentClientsPage + 1})" ${currentClientsPage === totalPages ? 'disabled' : ''} title="Следна страна">Следна ›</button>
          <button class="pagination-btn" onclick="goToClientsPage(${totalPages})" ${currentClientsPage === totalPages ? 'disabled' : ''} title="Последна страна">»</button>
        </div>
      `;
    }
  }
}

function openNewClientModal() {
  document.getElementById('client-modal-title').innerHTML = '<span>👤</span> Нов клиент';
  document.getElementById('cl-edit-id').value = '';
  document.getElementById('cl-fname').value = '';
  document.getElementById('cl-lname').value = '';
  document.getElementById('cl-phone').value = '';
  document.getElementById('cl-card').value = '';
  document.getElementById('cl-notes').value = '';
  openModal('modal-client');
}

function editClientItem(id) {
  const client = db.clients.find(c => c.id === id);
  if (!client) return;

  document.getElementById('client-modal-title').innerHTML = '<span>✏️</span> Уреди клиент';
  document.getElementById('cl-edit-id').value = client.id;
  document.getElementById('cl-fname').value = client.firstName;
  document.getElementById('cl-lname').value = client.lastName;
  document.getElementById('cl-phone').value = client.phone;
  document.getElementById('cl-card').value = client.cardNumber || '';
  document.getElementById('cl-notes').value = client.notes || '';
  openModal('modal-client');
}

// Зачувување на нов или изменет клиент преку модалот за клиенти (телефонот е опционален)
function saveClientItem() {
  const editId = document.getElementById('cl-edit-id').value;
  const firstName = document.getElementById('cl-fname').value.trim();
  const lastName = document.getElementById('cl-lname').value.trim();
  const phone = document.getElementById('cl-phone').value.trim();
  const cardNumber = document.getElementById('cl-card').value.trim();
  const notes = document.getElementById('cl-notes').value.trim();

  if (!firstName) {
    showToast('Внесете Име за клиентот!', 'error');
    return;
  }

  const payload = { firstName, lastName, phone, cardNumber, notes };

  if (editId) {
    const client = db.clients.find(c => c.id === editId);
    Object.assign(client, payload);
    showToast(`Податоците за ${firstName} ${lastName} се успешно ажурирани!`, 'success');
  } else {
    payload.id = 'c_' + Date.now();
    payload.createdAt = Date.now();
    db.clients.push(payload);
    showToast(`Клиентот ${firstName} ${lastName} е успешно додаден!`, 'success');
  }

  saveToStorage();
  closeModal('modal-client');
  renderClientsTable();
}

function deleteClientItem(id) {
  const client = db.clients.find(c => c.id === id);
  if (!client) return;

  const hasActive = (db.rentals || []).some(r => r.clientId === id && (r.status === 'active' || r.status === 'partially_returned'));
  if (hasActive) {
    showToast('Клиентот има активно изнајмена опрема и не може да се избрише!', 'error');
    return;
  }

  if (confirm(`Дали сакате да го избришете клиентот ${client.firstName}?`)) {
    db.clients = db.clients.filter(c => c.id !== id);
    saveToStorage();
    renderClientsTable();
    showToast(`Клиентот ${client.firstName} е успешно избришан!`, 'success');
  }
}

function openClientDetailsModal(clientId) {
  const client = db.clients.find(c => c.id === clientId);
  if (!client) return;

  document.getElementById('cd-modal-title').textContent = `${client.firstName} ${client.lastName}`;
  const phoneEl = document.getElementById('cd-modal-phone');
  if (phoneEl) {
    phoneEl.innerHTML = client.phone
      ? `<a href="tel:${escapeHtml(client.phone)}" style="color: inherit; text-decoration: none;">📞 ${escapeHtml(client.phone)}</a>`
      : '';
  }

  const activeRentals = (db.rentals || []).filter(r => r.clientId === clientId && (r.status === 'active' || r.status === 'partially_returned'));
  const activeContainer = document.getElementById('cd-active-rentals');

  if (activeRentals.length === 0) {
    activeContainer.innerHTML = '<p style="color:var(--text-muted); font-size:0.85rem; padding:0.25rem 0;">Нема активна опрема.</p>';
  } else {
    activeContainer.innerHTML = activeRentals.map(rental => {
      const items = rental.items || [];
      return `
        <div style="background-color: var(--bg); border: 1px solid var(--surface-border); border-radius: var(--radius-md); padding: 0.75rem; margin-bottom: 0.75rem;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 0.5rem; padding-bottom: 0.4rem; border-bottom: 1px solid var(--surface-border); flex-wrap:wrap; gap:0.4rem;">
            <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.35rem;">
              <strong style="color:var(--primary); font-size:0.92rem;">Изнајмување ${escapeHtml(formatRentalCode(rental))}</strong>
              ${rental.rentalCard ? `<span class="badge badge-primary">🏷️ ${escapeHtml(rental.rentalCard)}</span>` : ''}
              <span style="font-size:0.8rem; color:var(--text-muted);">(${formatDuration(Date.now() - rental.startTime)})</span>
            </div>
            <div style="display:flex; gap:0.35rem; flex-wrap:wrap;">
              <button class="btn btn-secondary btn-sm" onclick="closeModal('modal-client-details'); openEditRentalModal('${rental.id}');" title="Измени изнајмување">
                ✏️
              </button>
              <button class="btn btn-success btn-sm" onclick="closeModal('modal-client-details'); openReturnModal('${rental.id}');">
                Врати опрема
              </button>
            </div>
          </div>
          <div style="display: flex; flex-direction: column; gap: 0.4rem;">
            ${items.map((item, idx) => {
        const label = formatRentalItemLabel(item);
        const icon = CATEGORIES[item.category]?.icon || '🎿';
        if (item.returned) {
          return `
                  <div style="background-color: var(--surface); border: 1px solid var(--surface-border); border-radius: var(--radius-sm); padding: 0.5rem 0.65rem; opacity: 0.6; display:flex; justify-content:space-between; align-items:center; font-size:0.85rem;">
                    <div style="display:flex; align-items:center; gap: 0.5rem;">
                      <span style="font-weight:700; color:var(--text-muted); min-width:1.3rem;">${idx + 1}.</span>
                      <span><s>${icon} ${escapeHtml(label)}</s></span>
                    </div>
                    <span class="badge badge-success">Вратено</span>
                  </div>
                `;
        }
        return `
                <div style="background-color: var(--surface); border: 1px solid var(--surface-border); border-radius: var(--radius-sm); padding: 0.5rem 0.65rem; display:flex; align-items:center; justify-content:space-between; font-size:0.85rem;">
                  <div style="display:flex; align-items:center; gap: 0.5rem;">
                    <span style="font-weight:700; color:var(--text-muted); min-width:1.3rem;">${idx + 1}.</span>
                    <span>${icon} <strong>${escapeHtml(label)}</strong></span>
                  </div>
                  <span class="badge badge-danger">Активно</span>
                </div>
              `;
      }).join('')}
          </div>
          ${rental.notes ? `
            <div style="margin-top: 0.5rem; padding-top: 0.4rem; border-top: 1px solid var(--surface-border); font-size: 0.82rem; font-weight: 700; color: var(--color-red);">
              Забелешка: ${escapeHtml(rental.notes)}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  const historyList = (db.rentals || []).filter(r => r.clientId === clientId);
  historyList.sort((a, b) => b.startTime - a.startTime);
  const mobHistory = document.getElementById('cd-history-mobile');

  if (historyList.length === 0) {
    mobHistory.innerHTML = '<p style="color:var(--text-muted); font-size:0.8rem;">Нема претходни изнајмувања.</p>';
  } else {
    mobHistory.innerHTML = historyList.map(r => `
      <div style="background:var(--bg); padding:0.5rem; border-radius:var(--radius-sm); font-size:0.8rem; display:flex; justify-content:space-between; gap:0.5rem;">
        <div>
          <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.35rem;">
            <strong>${formatDate(r.startTime)}</strong>
            ${r.rentalCard ? `<span class="badge badge-primary">🏷️ ${escapeHtml(r.rentalCard)}</span>` : ''}
          </div>
          <div style="color:var(--text-muted);">${(r.items || []).map(i => escapeHtml(formatRentalItemLabel(i))).join(', ')}</div>
          ${r.notes ? `<div style="margin-top:0.2rem; font-size:0.78rem; font-weight:700; color:var(--color-red);">Забелешка: ${escapeHtml(r.notes)}</div>` : ''}
        </div>
        <div style="text-align:right;">
          <strong>${r.totalAmount.toFixed(1)}${getCurrencySymbol()}</strong>
          <div><span class="badge ${r.isPaid ? 'badge-success' : 'badge-warning'}">${r.isPaid ? 'Платено' : 'Долг'}</span></div>
        </div>
      </div>
    `).join('');
  }

  openModal('modal-client-details');
}

// ==========================================
// NEW RENTAL MODAL FLOW
// ==========================================
// Отворање на модалот за НОВО изнајмување: ги ресетира состојбите, тајмингот и поединечните полиња за картички/коментари
function openNewRentalModal() {
  newRentalState = {
    editingRentalId: null,
    clientId: null,
    selectedQuantities: {},
    pieceNotesByCategory: {},
    lockedCategories: null,
    minQuantities: {}
  };

  const titleEl = document.getElementById('nr-modal-title');
  if (titleEl) titleEl.innerHTML = '<span>➕</span> Ново изнајмување';
  const pickerRow = document.getElementById('nr-client-picker-row');
  if (pickerRow) pickerRow.style.display = 'flex';
  const changeClientBtn = document.getElementById('nr-change-client-btn');
  if (changeClientBtn) changeClientBtn.style.display = '';

  document.getElementById('nr-client-search').value = '';
  document.getElementById('nr-client-dropdown').style.display = 'none';
  document.getElementById('nr-selected-client-box').style.display = 'none';
  document.getElementById('nr-inline-client-form').style.display = 'none';

  const now = new Date();
  document.getElementById('nr-start-time').value = toDatetimeLocal(now);

  const closing = new Date(now);
  const [ch, cm] = (db.settings.closingTime || '17:00').split(':');
  closing.setHours(parseInt(ch), parseInt(cm), 0, 0);
  // Очекуваниот датум на враќање секогаш започнува од истиот ден кога е изнајмено
  document.getElementById('nr-expected-time').value = toDatetimeLocal(closing);

  renderRentalGearRows();
  calculateRentalPrice();

  // Ново изнајмување стандардно е платено во готовина
  document.getElementById('nr-pay-status').value = 'paid';
  document.getElementById('nr-pay-method').value = 'cash';
  togglePaymentMethodSelect();
  document.getElementById('nr-notes').value = '';
  document.getElementById('nr-currency-label').textContent = getCurrencySymbol();

  const addChipsWrap = document.getElementById('nr-edit-add-chips-wrap');
  if (addChipsWrap) addChipsWrap.style.display = 'none';
  const priceHelper = document.getElementById('nr-edit-price-helper');
  if (priceHelper) priceHelper.style.display = 'none';
  const totalInput = document.getElementById('nr-total-amount');
  if (totalInput) totalInput.classList.remove('nr-price-needs-check');

  openModal('modal-new-rental');
}

// Отворање на модалот во режим за ИЗМЕНА на активно или делумно вратено изнајмување:
// Секое парче се прикажува во посебен ред (вратените како пречкртани, активните со можност за Врати/картичка),
// а преку чиповите (+ 🛷, + ⛷️...) може да се додаде било кој тип на опрема
function openEditRentalModal(rentalId) {
  const rental = db.rentals.find(r => r.id === rentalId);
  if (!rental || (rental.status !== 'active' && rental.status !== 'partially_returned')) return;

  const editPiecesByCategory = {};
  const lockedCategories = [];

  (rental.items || []).forEach(item => {
    const catKey = item.category;
    if (!catKey || !CATEGORIES[catKey]) return;
    if (!lockedCategories.includes(catKey)) lockedCategories.push(catKey);
    const totalQty = item.quantity || 1;
    const returnedQty = item.returned ? totalQty : (item.returnedQuantity || 0);
    if (!editPiecesByCategory[catKey]) editPiecesByCategory[catKey] = [];

    const existingNotes = Array.isArray(item.pieceNotes) ? item.pieceNotes : [];
    for (let i = 0; i < totalQty; i++) {
      const isReturned = i < returnedQty;
      editPiecesByCategory[catKey].push({
        note: typeof existingNotes[i] === 'string' ? existingNotes[i] : '',
        returned: isReturned,
        isAlreadyReturned: isReturned,
        isNew: false
      });
    }
  });

  newRentalState = {
    editingRentalId: rental.id,
    clientId: rental.clientId,
    selectedQuantities: {},
    pieceNotesByCategory: {},
    editPiecesByCategory,
    lockedCategories: [...lockedCategories],
    originalCategories: [...lockedCategories],
    originalTotalAmount: Number(rental.totalAmount || 0),
    manualPriceEdited: false,
    minQuantities: {}
  };

  const titleEl = document.getElementById('nr-modal-title');
  if (titleEl) titleEl.innerHTML = `<span>✏️</span> Измени изнајмување ${escapeHtml(formatRentalCode(rental))}`;

  const pickerRow = document.getElementById('nr-client-picker-row');
  if (pickerRow) pickerRow.style.display = 'none';
  const changeClientBtn = document.getElementById('nr-change-client-btn');
  if (changeClientBtn) changeClientBtn.style.display = 'none';

  document.getElementById('nr-client-search').value = '';
  document.getElementById('nr-client-dropdown').style.display = 'none';
  document.getElementById('nr-inline-client-form').style.display = 'none';

  const client = db.clients.find(c => c.id === rental.clientId) || rental.clientSnapshot || {};
  document.getElementById('nr-sel-name').textContent = `${client.firstName || ''} ${client.lastName || ''}`.trim();
  const phonePart = client.phone ? `📞 ${client.phone}` : '';
  const cardPart = client.cardNumber ? `${phonePart ? ' | ' : ''}💳 ${client.cardNumber}` : '';
  document.getElementById('nr-sel-details').textContent = `${phonePart}${cardPart}`;
  document.getElementById('nr-selected-client-box').style.display = 'flex';

  document.getElementById('nr-start-time').value = toDatetimeLocal(rental.startTime || Date.now());
  document.getElementById('nr-expected-time').value = toDatetimeLocal(rental.expectedReturnTime || Date.now());

  renderRentalGearRows();
  renderEditAddChips();

  const totalInput = document.getElementById('nr-total-amount');
  if (totalInput) {
    totalInput.value = Number(rental.totalAmount || 0).toFixed(1);
    totalInput.classList.remove('nr-price-needs-check');
  }
  const priceHelper = document.getElementById('nr-edit-price-helper');
  if (priceHelper) priceHelper.style.display = 'none';

  document.getElementById('nr-pay-status').value = rental.isPaid ? 'paid' : 'unpaid';
  document.getElementById('nr-pay-method-group').style.display = rental.isPaid ? 'block' : 'none';
  document.getElementById('nr-pay-method').value = rental.paymentMethod || 'cash';
  document.getElementById('nr-notes').value = rental.notes || '';
  document.getElementById('nr-currency-label').textContent = getCurrencySymbol();

  openModal('modal-new-rental');
}

// Ги исцртува брзите чипови (+ и емоџи со ALL CAPS tooltip) над секцијата 3. Време и наплата
// за додавање на било кој тип опрема при измена на изнајмување
function renderEditAddChips() {
  const wrap = document.getElementById('nr-edit-add-chips-wrap');
  const container = document.getElementById('nr-edit-add-chips');
  if (!wrap || !container) return;

  wrap.style.display = 'block';
  container.innerHTML = Object.entries(CATEGORIES).map(([catKey, cat]) => `
    <button type="button"
      class="nr-edit-add-chip"
      onclick="addEditRentalPiece('${catKey}')"
      title="${escapeHtml(cat.name.toUpperCase())}">
      <span>+</span><span class="nr-edit-add-chip-emoji">${cat.icon}</span>
    </button>
  `).join('');
}

// Означува дека операторот рачно ја изменил цената во #nr-total-amount за да не се препише автоматски
function onManualRentalPriceInput() {
  if (newRentalState.editingRentalId) {
    newRentalState.manualPriceEdited = true;
  }
}

// Применува избрана цена од помошните пилови (Стара цена / Нова сума) во #nr-total-amount
function applyEditRentalPrice(amount) {
  const totalInput = document.getElementById('nr-total-amount');
  if (totalInput) {
    totalInput.value = Number(amount || 0).toFixed(1);
    totalInput.classList.remove('nr-price-needs-check');
  }
  newRentalState.manualPriceEdited = true;
}

// Пресметува и прикажува помошна лента за цената при Измени изнајмување кога се додава или враќа опрема:
// При додавање на нова опрема ја додава цената, а при замена (враќање + додавање) ја пресметува нето разликата
function updateEditPriceHelper() {
  if (!newRentalState.editingRentalId) return;
  const totalInput = document.getElementById('nr-total-amount');
  const helper = document.getElementById('nr-edit-price-helper');
  if (!totalInput || !helper) return;

  const startVal = document.getElementById('nr-start-time')?.value;
  const expVal = document.getElementById('nr-expected-time')?.value;
  const days = (startVal && expVal) ? calculateDaysBetween(startVal, expVal) : 1;

  let addedValue = 0;
  let returnedValue = 0;
  let addedCount = 0;
  let newlyReturnedCount = 0;

  for (const [catKey, pieces] of Object.entries(newRentalState.editPiecesByCategory || {})) {
    const unitPrice = getCategoryPrice(catKey) * days;
    (pieces || []).forEach(p => {
      if (p.isNew && !p.returned) {
        addedValue += unitPrice;
        addedCount++;
      } else if (p.returned && !p.isAlreadyReturned) {
        returnedValue += unitPrice;
        newlyReturnedCount++;
      }
    });
  }

  const orig = Number(newRentalState.originalTotalAmount || 0);
  const hasChanges = addedCount > 0 || newlyReturnedCount > 0;

  if (!hasChanges) {
    totalInput.classList.remove('nr-price-needs-check');
    helper.style.display = 'none';
    helper.innerHTML = '';
    if (!newRentalState.manualPriceEdited) {
      totalInput.value = orig.toFixed(1);
    }
    return;
  }

  const netSuggested = Math.max(0, orig + addedValue - returnedValue);
  const addedOnlyTotal = Math.max(0, orig + addedValue);
  const sym = getCurrencySymbol();

  if (!newRentalState.manualPriceEdited) {
    totalInput.value = netSuggested.toFixed(1);
  }
  totalInput.classList.add('nr-price-needs-check');
  helper.style.display = 'flex';
  helper.innerHTML = `
    <span>Промена на опрема:</span>
    <button type="button" class="nr-edit-price-pill" onclick="applyEditRentalPrice(${orig})">Стара: ${orig.toFixed(1)}${sym}</button>
    <button type="button" class="nr-edit-price-pill" onclick="applyEditRentalPrice(${netSuggested})">Нова: ${netSuggested.toFixed(1)}${sym}</button>
    ${(newlyReturnedCount > 0 && addedCount > 0 && addedOnlyTotal !== netSuggested)
      ? `<button type="button" class="nr-edit-price-pill" onclick="applyEditRentalPrice(${addedOnlyTotal})">+Додадена: ${addedOnlyTotal.toFixed(1)}${sym}</button>`
      : ''
    }
  `;
}

// Додава ново парче опрема од било која категорија во модалот Измени изнајмување
function addEditRentalPiece(catKey) {
  if (!newRentalState.editPiecesByCategory || !CATEGORIES[catKey]) return;
  if (!Array.isArray(newRentalState.lockedCategories)) newRentalState.lockedCategories = [];
  if (!newRentalState.lockedCategories.includes(catKey)) {
    newRentalState.lockedCategories.push(catKey);
  }
  if (!Array.isArray(newRentalState.editPiecesByCategory[catKey])) {
    newRentalState.editPiecesByCategory[catKey] = [];
  }
  newRentalState.editPiecesByCategory[catKey].push({
    note: '',
    returned: false,
    isAlreadyReturned: false,
    isNew: true
  });
  renderRentalGearRows();
  updateEditPriceHelper();
}

// Го отстранува новододаденото (незачувано) парче во модалот Измени изнајмување
function removeEditRentalNewPiece(catKey, pieceIdx) {
  const list = newRentalState.editPiecesByCategory?.[catKey];
  if (!Array.isArray(list) || !list[pieceIdx]?.isNew) return;
  list.splice(pieceIdx, 1);
  if (list.length === 0 && !(newRentalState.originalCategories || []).includes(catKey)) {
    delete newRentalState.editPiecesByCategory[catKey];
    newRentalState.lockedCategories = (newRentalState.lockedCategories || []).filter(k => k !== catKey);
  }
  renderRentalGearRows();
  updateEditPriceHelper();
}

// Означува или откажува враќање на поединечно парче во модалот Измени изнајмување (за замена на опрема)
function toggleEditRentalPieceReturned(catKey, pieceIdx) {
  const piece = newRentalState.editPiecesByCategory?.[catKey]?.[pieceIdx];
  if (!piece || piece.isAlreadyReturned) return;
  piece.returned = !piece.returned;
  renderRentalGearRows();
  updateEditPriceHelper();
}

// Ажурира картичка/коментар за поединечно парче во модалот Измени изнајмување
function setEditRentalPieceNote(catKey, pieceIdx, value) {
  const piece = newRentalState.editPiecesByCategory?.[catKey]?.[pieceIdx];
  if (piece) piece.note = value;
}

// Генерира HTML за редовите на поединечни парчиња во модалот Измени изнајмување
function renderEditGearRows() {
  const container = document.getElementById('nr-gear-rows');
  if (!container) return;

  const allowedKeys = Array.isArray(newRentalState.lockedCategories)
    ? newRentalState.lockedCategories
    : [];

  container.innerHTML = allowedKeys.map(catKey => {
    const cat = CATEGORIES[catKey];
    if (!cat) return '';
    const pieces = newRentalState.editPiecesByCategory?.[catKey] || [];
    const activeCount = pieces.filter(p => !p.returned).length;
    const price = getCategoryPrice(catKey);

    const piecesHtml = pieces.map((piece, pieceIdx) => {
      if (piece.returned) {
        return `
          <div class="nr-edit-piece-row is-returned">
            <span class="nr-edit-piece-returned">
              <span>${cat.icon}</span>
              <s>${escapeHtml(cat.name.toUpperCase())}</s>
              ${piece.note.trim() ? `<span class="gear-piece-note-tag returned">🏷️ ${escapeHtml(piece.note.trim())}</span>` : ''}
            </span>
            <div style="display:flex; align-items:center; gap:0.35rem; flex-shrink:0;">
              <span class="badge badge-success">Вратено</span>
              ${!piece.isAlreadyReturned ? `<button type="button" class="btn btn-secondary btn-sm" style="padding:2px 8px; min-height:28px;" onclick="toggleEditRentalPieceReturned('${catKey}', ${pieceIdx})" title="Откажи враќање">↩️</button>` : ''}
            </div>
          </div>
        `;
      }

      return `
        <div class="nr-edit-piece-row">
          <span class="nr-piece-note-index">${cat.icon} #${pieceIdx + 1}</span>
          <input type="text"
            class="nr-piece-note-input"
            value="${escapeHtml(piece.note)}"
            placeholder="Картичка / коментар..."
            oninput="setEditRentalPieceNote('${catKey}', ${pieceIdx}, this.value)">
          ${piece.isNew
            ? `<button type="button" class="btn btn-danger btn-sm" style="padding:4px 10px; min-height:32px;" onclick="removeEditRentalNewPiece('${catKey}', ${pieceIdx})" title="Отстрани">✕</button>`
            : `<button type="button" class="btn btn-success btn-sm" style="padding:4px 10px; min-height:32px;" onclick="toggleEditRentalPieceReturned('${catKey}', ${pieceIdx})">📥 Врати</button>`
          }
        </div>
      `;
    }).join('');

    return `
      <div class="nr-gear-group">
        <div class="nr-gear-row ${activeCount > 0 ? 'active' : ''}" id="nr-gear-row-${catKey}">
          <div style="display:flex; align-items:center; gap:8px; min-width:0;">
            <span class="chip-emoji">${cat.icon}</span>
            <div style="min-width:0;">
              <div style="font-weight:700; font-size:0.95rem; text-transform:uppercase;">${escapeHtml(cat.name)}</div>
              <div style="font-size:0.78rem; color:var(--color-text-secondary);">${price.toFixed(0)}${getCurrencySymbol()} / ден • Активни: <strong>${activeCount}</strong></div>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="addEditRentalPiece('${catKey}')">+ Додади</button>
        </div>
        <div class="nr-edit-pieces-list">${piecesHtml}</div>
      </div>
    `;
  }).join('');
}

// Генерира HTML за поединечните мали инпут полиња (картичка/коментар) под редот на дадена категорија
// Пример: ако се избрани 3 скии, се прикажуваат 3 полиња (#1, #2, #3) веднаш под редот за СКИИ
function buildGearPieceInputsHtml(catKey, qty) {
  if (!qty || qty <= 0) return '';
  if (!newRentalState.pieceNotesByCategory) newRentalState.pieceNotesByCategory = {};
  if (!Array.isArray(newRentalState.pieceNotesByCategory[catKey])) {
    newRentalState.pieceNotesByCategory[catKey] = [];
  }
  const notesArr = newRentalState.pieceNotesByCategory[catKey];
  while (notesArr.length < qty) notesArr.push('');

  let html = '';
  for (let idx = 0; idx < qty; idx++) {
    const val = notesArr[idx] || '';
    html += `
      <div class="nr-piece-note-wrap">
        <span class="nr-piece-note-index">#${idx + 1}</span>
        <input type="text"
          class="nr-piece-note-input"
          id="nr-piece-note-${catKey}-${idx}"
          value="${escapeHtml(val)}"
          placeholder="Картичка"
          oninput="setRentalPieceNote('${catKey}', ${idx}, this.value)">
      </div>
    `;
  }
  return html;
}

// Ажурира вредност на коментар/картичка за конкретно парче опрема во состојбата на модалот
function setRentalPieceNote(catKey, pieceIdx, value) {
  if (!newRentalState.pieceNotesByCategory) newRentalState.pieceNotesByCategory = {};
  if (!Array.isArray(newRentalState.pieceNotesByCategory[catKey])) {
    newRentalState.pieceNotesByCategory[catKey] = [];
  }
  newRentalState.pieceNotesByCategory[catKey][pieceIdx] = value;
}

// Ги исцртува сите редови за избор на опрема (#nr-gear-rows) по редоследот од CATEGORIES,
// заедно со динамичките инпут полиња под секој ред за внесените количини
function renderRentalGearRows() {
  if (newRentalState.editingRentalId) {
    renderEditGearRows();
    return;
  }
  const container = document.getElementById('nr-gear-rows');
  if (!container) return;

  const isEdit = Boolean(newRentalState.editingRentalId);
  const allowedKeys = Array.isArray(newRentalState.lockedCategories)
    ? newRentalState.lockedCategories
    : null;

  const entries = Object.entries(CATEGORIES).filter(([catKey]) => !allowedKeys || allowedKeys.includes(catKey));

  container.innerHTML = entries.map(([catKey, cat]) => {
    const qty = newRentalState.selectedQuantities[catKey] || 0;
    const minQty = isEdit ? (newRentalState.minQuantities?.[catKey] || 0) : 0;
    const price = getCategoryPrice(catKey);
    const returnedHint = isEdit && minQty > 0
      ? ` <span style="color:var(--success); font-weight:600;">(Вратено: ${minQty})</span>`
      : (isEdit && qty === 0 ? ` <span style="color:var(--success); font-weight:600;">(Ќе се означи вратено)</span>` : '');
    const piecesHtml = buildGearPieceInputsHtml(catKey, qty);

    return `
      <div class="nr-gear-group">
        <div class="nr-gear-row ${qty > 0 ? 'active' : ''}" id="nr-gear-row-${catKey}">
          <div style="display:flex; align-items:center; gap:8px; min-width:0;">
            <span class="chip-emoji">${cat.icon}</span>
            <div style="min-width:0;">
              <div style="font-weight:700; font-size:0.95rem; text-transform:uppercase;">${escapeHtml(cat.name)}</div>
              <div id="nr-gear-sub-${catKey}" style="font-size:0.78rem; color:var(--color-text-secondary);">${price.toFixed(0)}${getCurrencySymbol()} / ден${returnedHint}</div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:0.5rem; flex-shrink:0;">
            <button type="button" class="btn btn-secondary" style="min-width:44px; min-height:44px; font-size:1.35rem; font-weight:700; padding:0;" onclick="changeRentalCategoryQty('${catKey}', -1)">−</button>
            <input type="number" id="nr-qty-${catKey}" min="${minQty}" value="${qty}" inputmode="numeric" onchange="setRentalCategoryQty('${catKey}', this.value)" style="width:64px; text-align:center; font-size:1.2rem; font-weight:800; padding:0.35rem;">
            <button type="button" class="btn btn-primary" style="min-width:44px; min-height:44px; font-size:1.35rem; font-weight:700; padding:0;" onclick="changeRentalCategoryQty('${catKey}', 1)">+</button>
          </div>
        </div>
        <div class="nr-gear-pieces-list" id="nr-gear-pieces-${catKey}" style="display:${qty > 0 ? 'grid' : 'none'};">${piecesHtml}</div>
      </div>
    `;
  }).join('');
}

function changeRentalCategoryQty(catKey, delta) {
  const current = newRentalState.selectedQuantities[catKey] || 0;
  setRentalCategoryQty(catKey, current + delta);
}

// Ја менува количината за категорија, ги зачувува претходно внесените коментари/картички и ги ажурира полињата под редот
function setRentalCategoryQty(catKey, rawVal) {
  const isEdit = Boolean(newRentalState.editingRentalId);
  const minQty = isEdit ? (newRentalState.minQuantities?.[catKey] || 0) : 0;
  let parsed = Math.max(0, parseInt(rawVal, 10) || 0);
  if (isEdit && minQty > 0 && parsed > 0 && parsed < minQty) {
    parsed = minQty;
    showToast(`Веќе има ${minQty} вратени парчиња од оваа опрема.`, 'error');
  } else if (isEdit && minQty > 0 && parsed === 0) {
    parsed = minQty;
  }

  if (parsed === 0 && !isEdit) {
    delete newRentalState.selectedQuantities[catKey];
  } else {
    newRentalState.selectedQuantities[catKey] = parsed;
  }

  const input = document.getElementById(`nr-qty-${catKey}`);
  if (input) input.value = parsed;
  const row = document.getElementById(`nr-gear-row-${catKey}`);
  if (row) row.classList.toggle('active', parsed > 0);

  // Динамичко ажурирање на полињата за картичка/коментар под редот без губење на веќе внесениот текст
  const piecesContainer = document.getElementById(`nr-gear-pieces-${catKey}`);
  if (piecesContainer) {
    piecesContainer.innerHTML = buildGearPieceInputsHtml(catKey, parsed);
    piecesContainer.style.display = parsed > 0 ? 'grid' : 'none';
  }

  if (isEdit) {
    const subEl = document.getElementById(`nr-gear-sub-${catKey}`);
    if (subEl) {
      const price = getCategoryPrice(catKey);
      const hint = minQty > 0
        ? ` <span style="color:var(--success); font-weight:600;">(Вратено: ${minQty})</span>`
        : (parsed === 0 ? ` <span style="color:var(--success); font-weight:600;">(Ќе се означи вратено)</span>` : '');
      subEl.innerHTML = `${price.toFixed(0)}${getCurrencySymbol()} / ден${hint}`;
    }
  }
  calculateRentalPrice();
}

function searchRentalClients() {
  const query = document.getElementById('nr-client-search').value.trim();
  const dropdown = document.getElementById('nr-client-dropdown');

  if (!query) {
    dropdown.style.display = 'none';
    return;
  }

  const matches = (db.clients || []).filter(c =>
    matchesTranslitSearch(`${c.firstName || ''} ${c.lastName || ''} ${c.phone || ''} ${c.cardNumber || ''}`, query)
  );

  if (matches.length === 0) {
    dropdown.innerHTML = `
      <div style="padding: 0.5rem; font-size: 0.8rem; color: var(--text-muted); display:flex; justify-content:space-between; align-items:center;">
        <span>Нема клиент.</span>
        <button type="button" class="btn btn-primary btn-sm" onclick="toggleInlineNewClient(true)">+ Нов</button>
      </div>
    `;
  } else {
    dropdown.innerHTML = matches.map(c => `
      <div style="padding: 0.5rem; cursor:pointer; border-bottom: 1px solid var(--surface-border); display:flex; justify-content:space-between; align-items:center;"
           onclick="selectRentalClient('${c.id}')">
        <div>
          <strong>${escapeHtml(c.firstName)} ${escapeHtml(c.lastName)}</strong> ${c.phone ? `<span style="font-size:0.8rem;">(${escapeHtml(c.phone)})</span>` : ''}
        </div>
        ${c.cardNumber ? `<span class="badge badge-primary">💳 ${escapeHtml(c.cardNumber)}</span>` : ''}
      </div>
    `).join('');
  }
  dropdown.style.display = 'block';
}

function selectRentalClient(clientId) {
  const client = db.clients.find(c => c.id === clientId);
  if (!client) return;

  newRentalState.clientId = client.id;
  document.getElementById('nr-client-dropdown').style.display = 'none';
  document.getElementById('nr-client-search').value = '';

  document.getElementById('nr-sel-name').textContent = `${client.firstName} ${client.lastName}`;
  const phoneText = client.phone ? `📞 ${client.phone}` : '';
  const cardText = client.cardNumber ? `${phoneText ? ' | ' : ''}💳 ${client.cardNumber}` : '';
  document.getElementById('nr-sel-details').textContent = `${phoneText}${cardText}`;
  document.getElementById('nr-selected-client-box').style.display = 'flex';
}

function clearSelectedRentalClient() {
  newRentalState.clientId = null;
  document.getElementById('nr-selected-client-box').style.display = 'none';
}

function toggleInlineNewClient(forceOpen = false) {
  const form = document.getElementById('nr-inline-client-form');
  form.style.display = (forceOpen || form.style.display !== 'block') ? 'block' : 'none';
}

// Брзо зачувување на нов клиент директно од модалот за изнајмување (телефонот не е задолжителен)
function saveInlineNewClient() {
  const fname = document.getElementById('nr-new-fname').value.trim();
  const lname = document.getElementById('nr-new-lname').value.trim();
  const phone = document.getElementById('nr-new-phone').value.trim();
  const card = document.getElementById('nr-new-card').value.trim();

  if (!fname) {
    showToast('Внесете Име за клиентот!', 'error');
    return;
  }

  const newClient = {
    id: 'c_' + Date.now(),
    firstName: fname,
    lastName: lname,
    phone: phone,
    cardNumber: card,
    notes: '',
    createdAt: Date.now()
  };

  db.clients.push(newClient);
  saveToStorage();
  document.getElementById('nr-inline-client-form').style.display = 'none';
  selectRentalClient(newClient.id);
  showToast(`Новиот клиент ${fname} ${lname} е успешно додаден!`, 'success');
}


// Поставување на очекуваното враќање за ДЕНЕС (истиот датум кога се издава опремата)
function setRentalExpectedPreset(preset) {
  const startVal = document.getElementById('nr-start-time')?.value;
  const target = startVal ? new Date(startVal) : new Date();
  const [ch, cm] = (db.settings.closingTime || '17:00').split(':');

  if (preset === 'today') {
    target.setHours(parseInt(ch), parseInt(cm), 0, 0);
  }

  document.getElementById('nr-expected-time').value = toDatetimeLocal(target);
  calculateRentalPrice();
}

// Зголемува или намалува очекуваниот датум на враќање за +-1 ден преку копчињата + и -
function adjustRentalExpectedDays(deltaDays) {
  const expInput = document.getElementById('nr-expected-time');
  const startInput = document.getElementById('nr-start-time');
  const [ch, cm] = (db.settings.closingTime || '17:00').split(':');

  let baseDate = expInput && expInput.value ? new Date(expInput.value) : null;
  if (!baseDate || isNaN(baseDate.getTime())) {
    baseDate = startInput && startInput.value ? new Date(startInput.value) : new Date();
    baseDate.setHours(parseInt(ch), parseInt(cm), 0, 0);
  }

  baseDate.setDate(baseDate.getDate() + deltaDays);

  // Не дозволува очекуваниот датум да оди пред денот на почеток на изнајмувањето
  if (startInput && startInput.value) {
    const startDate = new Date(startInput.value);
    if (!isNaN(startDate.getTime())) {
      const baseDay = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
      const startDay = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
      if (baseDay < startDay) {
        baseDate = new Date(startDate);
        baseDate.setHours(parseInt(ch), parseInt(cm), 0, 0);
      }
    }
  }

  if (expInput) expInput.value = toDatetimeLocal(baseDate);
  calculateRentalPrice();
}

function calculateRentalPrice() {
  if (newRentalState.editingRentalId) return;

  const startVal = document.getElementById('nr-start-time').value;
  const expVal = document.getElementById('nr-expected-time').value;

  if (!startVal || !expVal) return;

  const days = calculateDaysBetween(startVal, expVal);
  let sum = 0;
  for (const [catKey, qty] of Object.entries(newRentalState.selectedQuantities || {})) {
    if (qty > 0) {
      sum += getCategoryPrice(catKey) * qty * days;
    }
  }

  document.getElementById('nr-total-amount').value = sum.toFixed(1);
}

function togglePaymentMethodSelect() {
  const status = document.getElementById('nr-pay-status').value;
  document.getElementById('nr-pay-method-group').style.display = status === 'paid' ? 'block' : 'none';
}

// Зачувување на измените на постоечко изнајмување: ги ажурира количините, картичките/коментарите по парче (pieceNotes),
// залихата (rentedQty), статусот на ставката (0 = вратено) и прирачно изменетата цена
function saveEditedRental() {
  const rental = db.rentals.find(r => r.id === newRentalState.editingRentalId);
  if (!rental) return;

  const startTime = new Date(document.getElementById('nr-start-time').value).getTime();
  const expectedTime = new Date(document.getElementById('nr-expected-time').value).getTime();
  const parsedAmount = parseFloat(document.getElementById('nr-total-amount').value);
  const totalAmount = !isNaN(parsedAmount) ? Math.max(0, parsedAmount) : (rental.totalAmount || 0);
  const isPaid = document.getElementById('nr-pay-status').value === 'paid';
  const paymentMethod = isPaid ? document.getElementById('nr-pay-method').value : null;
  const notes = document.getElementById('nr-notes').value.trim();
  const now = Date.now();

  const byCat = {};
  (rental.items || []).forEach(item => {
    if (!item.category) return;
    if (!byCat[item.category]) byCat[item.category] = [];
    byCat[item.category].push(item);
  });

  for (const [catKey, pieces] of Object.entries(newRentalState.editPiecesByCategory || {})) {
    const itemsForCat = byCat[catKey] || [];
    const oldQty = itemsForCat.reduce((sum, i) => sum + (i.quantity || 1), 0);
    const oldAlreadyReturned = itemsForCat.reduce((sum, i) => sum + (i.returned ? (i.quantity || 1) : (i.returnedQuantity || 0)), 0);
    const oldActiveCount = Math.max(0, oldQty - oldAlreadyReturned);

    const returnedPieces = (pieces || []).filter(p => p.returned);
    const activePieces = (pieces || []).filter(p => !p.returned);
    const returnedNotes = returnedPieces.map(p => (typeof p.note === 'string' ? p.note.trim() : ''));
    const activeNotes = activePieces.map(p => (typeof p.note === 'string' ? p.note.trim() : ''));

    const newTotalQty = returnedPieces.length + activePieces.length;
    if (newTotalQty === 0) continue;

    const newReturnedQty = returnedPieces.length;
    const newActiveCount = activePieces.length;
    const newlyAddedCount = activePieces.filter(p => p.isNew).length;
    const deltaRented = newActiveCount - oldActiveCount;
    const eq = db.equipment.find(e => e.category === catKey);

    // За да остане конзистентно со картичките, табелата и Return модалот, вратените парчиња одат први, а активните по нив
    const orderedNotes = [...returnedNotes, ...activeNotes];

    if (itemsForCat.length === 0) {
      // Новододадена категорија преку брзите чипови (+ 🛷, + ⛷️...) во режим Измени изнајмување
      if (!Array.isArray(rental.items)) rental.items = [];
      rental.items.push({
        category: catKey,
        quantity: newTotalQty,
        returnedQuantity: newReturnedQty,
        dailyRate: getCategoryPrice(catKey),
        returned: newActiveCount === 0,
        returnedAt: newActiveCount === 0 ? now : null,
        pieceNotes: orderedNotes
      });
    } else if (itemsForCat.length === 1) {
      const item = itemsForCat[0];
      item.quantity = newTotalQty;
      item.returnedQuantity = newReturnedQty;
      item.returned = newActiveCount === 0;
      item.returnedAt = item.returned ? (item.returnedAt || now) : null;
      item.pieceNotes = orderedNotes;
    } else {
      // Multi-row legacy fallback: консолидирај ги бројачите на првата ставка
      const primary = itemsForCat[0];
      primary.quantity = newTotalQty;
      primary.returnedQuantity = newReturnedQty;
      primary.returned = newActiveCount === 0;
      primary.returnedAt = primary.returned ? (primary.returnedAt || now) : null;
      primary.pieceNotes = orderedNotes;
      rental.items = (rental.items || []).filter(i => i.category !== catKey || i === primary);
    }

    if (eq) {
      eq.rentedQty = Math.max(0, (eq.rentedQty || 0) + deltaRented);
      eq.timesRentedCount = Math.max(0, (eq.timesRentedCount || 0) + newlyAddedCount);
      if (eq.rentedQty === 0) eq.status = 'available';
    }
  }

  const allReturned = (rental.items || []).length > 0 && rental.items.every(i => i.returned);
  const anyReturned = (rental.items || []).some(i => i.returned || (i.returnedQuantity || 0) > 0);
  rental.status = allReturned ? 'completed' : (anyReturned ? 'partially_returned' : 'active');
  rental.actualReturnTime = allReturned ? (rental.actualReturnTime || now) : null;

  if (!isNaN(startTime)) rental.startTime = startTime;
  if (!isNaN(expectedTime)) rental.expectedReturnTime = expectedTime;
  rental.totalAmount = totalAmount;
  rental.isPaid = isPaid;
  rental.paidAt = isPaid ? (rental.paidAt || now) : null;
  rental.paymentMethod = paymentMethod;
  rental.notes = notes;

  saveToStorage();
  closeModal('modal-new-rental');
  renderDashboard();
  renderRentalsTable();
  renderEquipmentTable();
  if (typeof renderClientsTable === 'function') renderClientsTable();
  if (typeof renderPaymentsTable === 'function') renderPaymentsTable();
  showToast(
    allReturned
      ? `Изнајмувањето ${formatRentalCode(rental)} е ажурирано и означено како вратено!`
      : `Изнајмувањето ${formatRentalCode(rental)} е успешно ажурирано!`,
    'success'
  );
}

// Зачувување на НОВО изнајмување заедно со поединечните картички/коментари (pieceNotes) по парче опрема
function confirmSaveNewRental() {
  if (newRentalState.editingRentalId) {
    saveEditedRental();
    return;
  }
  if (!newRentalState.clientId) {
    showToast('Изберете клиент за изнајмувањето!', 'error');
    return;
  }
  const selectedEntries = Object.entries(newRentalState.selectedQuantities || {}).filter(([, q]) => q > 0);
  if (selectedEntries.length === 0) {
    showToast('Изберете барем едно парче опрема!', 'error');
    return;
  }

  const client = db.clients.find(c => c.id === newRentalState.clientId);
  const startTime = new Date(document.getElementById('nr-start-time').value).getTime();
  const expectedTime = new Date(document.getElementById('nr-expected-time').value).getTime();
  const totalAmount = parseFloat(document.getElementById('nr-total-amount').value) || 0;
  const isPaid = document.getElementById('nr-pay-status').value === 'paid';
  const paymentMethod = isPaid ? document.getElementById('nr-pay-method').value : null;
  const notes = document.getElementById('nr-notes').value.trim();
  if (isNaN(startTime) || isNaN(expectedTime)) {
    showToast('Внесете датум и време на изнајмување и враќање!', 'error');
    return;
  }

  const rentalNum = getNextDailyRentalNumber(startTime);
  const rentalId = 'r_' + Date.now();

  const newRental = {
    id: rentalId,
    rentalNumber: rentalNum,
    clientId: client.id,
    clientSnapshot: {
      firstName: client.firstName,
      lastName: client.lastName,
      phone: client.phone,
      cardNumber: client.cardNumber
    },
    rentalCard: '',
    startTime: startTime,
    expectedReturnTime: expectedTime,
    actualReturnTime: null,
    status: 'active',
    totalAmount: totalAmount,
    isPaid: isPaid,
    paidAt: isPaid ? Date.now() : null,
    paymentMethod: paymentMethod,
    notes: notes,
    items: selectedEntries.map(([catKey, qty]) => {
      const rawNotes = newRentalState.pieceNotesByCategory?.[catKey] || [];
      const pieceNotes = Array.from({ length: qty }, (_, idx) => (typeof rawNotes[idx] === 'string' ? rawNotes[idx].trim() : ''));
      return {
        category: catKey,
        quantity: qty,
        returnedQuantity: 0,
        dailyRate: getCategoryPrice(catKey),
        returned: false,
        returnedAt: null,
        pieceNotes
      };
    })
  };

  newRental.items.forEach(i => {
    const eq = db.equipment.find(e => e.category === i.category);
    if (eq) {
      eq.rentedQty = (eq.rentedQty || 0) + (i.quantity || 1);
      eq.timesRentedCount = (eq.timesRentedCount || 0) + (i.quantity || 1);
    }
  });

  db.rentals.unshift(newRental);
  saveToStorage();
  closeModal('modal-new-rental');
  renderDashboard();
  renderRentalsTable();
  renderEquipmentTable();
  showToast(`Изнајмувањето ${formatRentalCode(newRental)} е успешно креирано!`, 'success');
}

// ==========================================
// RETURN RENTAL FLOW
// ==========================================
function openReturnModal(rentalId) {
  const rental = db.rentals.find(r => r.id === rentalId);
  if (!rental) return;

  document.getElementById('ret-rental-id').value = rental.id;
  document.getElementById('ret-client-name').innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; flex-wrap:wrap;">
      <span>${escapeHtml(rental.clientSnapshot.firstName)} ${escapeHtml(rental.clientSnapshot.lastName)} (${escapeHtml(formatRentalCode(rental))})</span>
      ${rental.rentalCard ? `<span class="badge badge-primary">🏷️ ${escapeHtml(rental.rentalCard)}</span>` : ''}
    </div>
  `;
  document.getElementById('ret-rental-info').innerHTML = `
    <div>Време: ${formatDuration(Date.now() - rental.startTime)}</div>
    ${rental.notes ? `<div style="margin-top:0.35rem; font-size:0.84rem; font-weight:700; color:var(--color-red);">Забелешка: ${escapeHtml(rental.notes)}</div>` : ''}
  `;

  const itemsContainer = document.getElementById('ret-items-list');
  itemsContainer.innerHTML = (rental.items || []).map((item, idx) => {
    const totalQty = item.quantity || 1;
    const returnedQty = item.returned ? totalQty : (item.returnedQuantity || 0);
    const cat = CATEGORIES[item.category];
    const icon = cat?.icon || '🎿';
    const catTitle = (cat?.name || item.category || 'Опрема').toUpperCase();

    const rows = [];
    for (let pieceNum = 1; pieceNum <= totalQty; pieceNum++) {
      const pieceLabel = totalQty > 1 ? `${catTitle} #${pieceNum}` : catTitle;
      // Прикажува поединечна картичка/коментар (ако е внесена) покрај соодветното парче опрема во модалот за враќање
      const pieceNote = Array.isArray(item.pieceNotes) && typeof item.pieceNotes[pieceNum - 1] === 'string'
        ? item.pieceNotes[pieceNum - 1].trim()
        : '';
      const pieceNoteHtml = pieceNote ? `<span class="gear-piece-note-tag">🏷️ ${escapeHtml(pieceNote)}</span>` : '';

      if (pieceNum <= returnedQty) {
        rows.push(`
          <div style="background-color: var(--surface); border: 1px solid var(--surface-border); border-radius: var(--radius-sm); padding: 0.45rem 0.55rem; opacity: 0.55; display:flex; justify-content:space-between; align-items:center; font-size:0.82rem;">
            <span style="display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap;"><span class="chip-emoji">${icon}</span> <s>${escapeHtml(pieceLabel)}</s> ${pieceNoteHtml}</span>
            <span class="badge badge-success">Вратено</span>
          </div>
        `);
      } else {
        rows.push(`
          <label style="background-color: var(--surface); border: 1px solid var(--surface-border); border-radius: var(--radius-sm); padding: 0.55rem 0.65rem; display:flex; align-items:center; justify-content:space-between; cursor:pointer;">
            <div style="display:flex; align-items:center; gap: 0.65rem; font-size:0.9rem;">
              <input type="checkbox" class="ret-item-check" data-idx="${idx}">
              <span style="display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap;"><span class="chip-emoji">${icon}</span> <strong>${escapeHtml(pieceLabel)}</strong> ${pieceNoteHtml}</span>
            </div>
            <span class="badge badge-danger">Изнајмено</span>
          </label>
        `);
      }
    }
    return rows.join('');
  }).join('');

  document.getElementById('ret-final-amount').textContent = rental.totalAmount.toFixed(1) + getCurrencySymbol();
  document.getElementById('ret-pay-status').value = !rental.isPaid ? 'unpaid' : (rental.paymentMethod === 'card' ? 'paid_card' : 'paid_cash');

  const unpaidWarning = document.getElementById('ret-unpaid-warning');
  if (unpaidWarning) {
    unpaidWarning.style.display = rental.isPaid ? 'none' : 'block';
  }

  openModal('modal-return-rental');
}

function onReturnPayStatusChange() {
  const status = document.getElementById('ret-pay-status').value;
  const unpaidWarning = document.getElementById('ret-unpaid-warning');
  if (unpaidWarning) {
    unpaidWarning.style.display = (status === 'unpaid') ? 'block' : 'none';
  }
}

function toggleAllReturnCheckboxes(checked) {
  document.querySelectorAll('#ret-items-list .ret-item-check').forEach(cb => {
    cb.checked = checked;
  });
}

function confirmReturnRental() {
  const rentalId = document.getElementById('ret-rental-id').value;
  const rental = db.rentals.find(r => r.id === rentalId);
  if (!rental) return;

  const checkboxes = document.querySelectorAll('.ret-item-check');
  const countByIdx = {};
  let anyChecked = false;
  const now = Date.now();

  checkboxes.forEach(cb => {
    if (cb.checked) {
      anyChecked = true;
      const idx = parseInt(cb.getAttribute('data-idx'), 10);
      countByIdx[idx] = (countByIdx[idx] || 0) + 1;
    }
  });

  if (!anyChecked) {
    showToast('Штиклирајте барем едно парче опрема за враќање!', 'error');
    return;
  }

  for (const [idxStr, retCount] of Object.entries(countByIdx)) {
    const item = rental.items[parseInt(idxStr, 10)];
    if (!item) continue;
    const totalQty = item.quantity || 1;
    const alreadyReturned = item.returnedQuantity || 0;
    const remaining = Math.max(0, totalQty - alreadyReturned);
    const actualRet = Math.min(remaining, retCount);

    item.returnedQuantity = alreadyReturned + actualRet;
    if (item.returnedQuantity >= totalQty) {
      item.returned = true;
      item.returnedAt = now;
    }

    const eq = db.equipment.find(e => (item.equipmentId && e.id === item.equipmentId) || e.category === item.category);
    if (eq) {
      eq.rentedQty = Math.max(0, (eq.rentedQty || 0) - actualRet);
      if (eq.rentedQty === 0) eq.status = 'available';
    }
  }

  const allReturned = rental.items.every(i => i.returned);
  rental.status = allReturned ? 'completed' : 'partially_returned';
  if (allReturned) rental.actualReturnTime = now;

  const payStatus = document.getElementById('ret-pay-status').value;
  rental.isPaid = payStatus !== 'unpaid';
  // Веќе платено изнајмување го задржува денот на наплата, за прометот да остане во вистинскиот ден
  rental.paidAt = rental.isPaid ? (rental.paidAt || now) : null;
  rental.paymentMethod = rental.isPaid ? (payStatus === 'paid_card' ? 'card' : 'cash') : null;

  saveToStorage();
  closeModal('modal-return-rental');
  renderDashboard();
  renderRentalsTable();
  renderEquipmentTable();
  showToast(`Успешно евидентирано враќање за договор ${formatRentalCode(rental)}!`, 'success');
}

function quickMarkPaid(rentalId) {
  const rental = db.rentals.find(r => r.id === rentalId);
  if (!rental) return;

  const method = confirm('Платено во ГОТОВИНА (Кеш)?\n[OK = Готовина, Cancel = Картичка]') ? 'cash' : 'card';
  rental.isPaid = true;
  rental.paidAt = Date.now();
  rental.paymentMethod = method;

  saveToStorage();
  renderRentalsTable();
  renderPaymentsTable();
  renderDashboard();
  showToast(`Плаќањето за договор ${formatRentalCode(rental)} е евидентирано (${method === 'cash' ? 'Кеш' : 'Картичка'})!`, 'success');
}

// ==========================================
// PAYMENTS & REPORTS (Cards on Phone)
// ==========================================
function switchPaymentsTab(tab) {
  currentPaymentsTab = tab;
  document.getElementById('tab-pay-list').classList.toggle('active', tab === 'list');
  document.getElementById('tab-pay-report').classList.toggle('active', tab === 'report');
  document.getElementById('pay-sub-list').style.display = tab === 'list' ? 'block' : 'none';
  document.getElementById('pay-sub-report').style.display = tab === 'report' ? 'block' : 'none';

  if (tab === 'list') renderPaymentsTable();
  else applyReportPreset();
}

function renderPaymentsTable() {
  if (!isViewVisible('payments')) return;
  const filter = document.getElementById('pay-filter-status')?.value || 'all';

  let list = (db.rentals || []).filter(r => {
    if (filter === 'paid' && !r.isPaid) return false;
    if (filter === 'unpaid' && r.isPaid) return false;
    return true;
  });

  list.sort((a, b) => b.startTime - a.startTime);

  const mobContainer = document.getElementById('payments-mobile-list');
  const deskTbody = document.getElementById('payments-table-body');

  if (list.length === 0) {
    if (mobContainer) mobContainer.innerHTML = `<div style="text-align:center; padding:1.5rem; color:var(--text-muted);">Нема плаќања.</div>`;
    if (deskTbody) deskTbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2rem; color:var(--text-muted);">Нема плаќања.</td></tr>`;
    return;
  }

  if (mobContainer) {
    mobContainer.innerHTML = list.map(r => `
      <div class="data-card">
        <div class="data-card-header">
          <div>
            <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.35rem;">
              <strong>${escapeHtml(r.clientSnapshot.firstName)} ${escapeHtml(r.clientSnapshot.lastName)}</strong>
              ${r.rentalCard ? `<span class="badge badge-primary">🏷️ ${escapeHtml(r.rentalCard)}</span>` : ''}
            </div>
            <div style="font-size:0.8rem; color:var(--text-muted);">📞 ${escapeHtml(r.clientSnapshot.phone)}</div>
          </div>
          <span class="badge ${r.isPaid ? 'badge-success' : 'badge-warning'}">${r.isPaid ? 'Платено' : 'Долг'}</span>
        </div>

        <div class="data-card-row">
          <span style="color:var(--text-muted);">Износ:</span>
          <span style="font-size:1.15rem; font-weight:800;">${r.totalAmount.toFixed(1)}${getCurrencySymbol()}</span>
        </div>

        ${r.notes ? `
          <div style="font-size:0.8rem; font-weight:700; color:var(--color-red); margin-top:0.25rem;">
            Забелешка: ${escapeHtml(r.notes)}
          </div>
        ` : ''}

        <div class="data-card-actions">
          ${!r.isPaid ? `<button class="btn btn-primary btn-sm" onclick="quickMarkPaid('${r.id}')">Наплати</button>` : `<span style="font-size:0.8rem; color:var(--success);">✓ Завршено</span>`}
        </div>
      </div>
    `).join('');
  }

  if (deskTbody) {
    deskTbody.innerHTML = list.map(r => `
      <tr>
        <td>
          <strong>${escapeHtml(formatRentalCode(r))}</strong>
          ${r.rentalCard ? `<div style="margin-top:2px;"><span class="badge badge-primary">🏷️ ${escapeHtml(r.rentalCard)}</span></div>` : ''}
        </td>
        <td>
          <strong>${escapeHtml(r.clientSnapshot.firstName)} ${escapeHtml(r.clientSnapshot.lastName)}</strong>
          ${r.notes ? `<div style="font-size:0.78rem; font-weight:700; color:var(--color-red); margin-top:2px;">Забелешка: ${escapeHtml(r.notes)}</div>` : ''}
        </td>
        <td>${escapeHtml(r.clientSnapshot.phone)}</td>
        <td>${formatDate(r.startTime)}</td>
        <td><strong>${r.totalAmount.toFixed(1)}${getCurrencySymbol()}</strong></td>
        <td><span class="badge ${r.isPaid ? 'badge-success' : 'badge-warning'}">${r.isPaid ? 'Платено' : 'Ненаплатено'}</span></td>
        <td>${r.paymentMethod ? (r.paymentMethod === 'card' ? '💳 Картичка' : '💵 Кеш') : '-'}</td>
        <td>${!r.isPaid ? `<button class="btn btn-primary btn-sm" onclick="quickMarkPaid('${r.id}')">Наплати</button>` : `<span class="badge badge-success">✓</span>`}</td>
      </tr>
    `).join('');
  }
}

function applyReportPreset() {
  const preset = document.getElementById('rep-preset').value;
  const fromInput = document.getElementById('rep-from');
  const toInput = document.getElementById('rep-to');
  const now = new Date();

  let fromDate = new Date();
  let toDate = new Date();

  if (preset === 'today') {
    fromDate.setHours(0, 0, 0, 0);
    toDate.setHours(23, 59, 59, 999);
  } else if (preset === 'this_week') {
    const day = now.getDay() || 7;
    fromDate.setDate(now.getDate() - day + 1);
    fromDate.setHours(0, 0, 0, 0);
    toDate.setHours(23, 59, 59, 999);
  } else if (preset === 'this_month') {
    fromDate.setDate(1);
    fromDate.setHours(0, 0, 0, 0);
    toDate.setHours(23, 59, 59, 999);
  } else if (preset === 'all') {
    fromDate = new Date(2020, 0, 1);
    toDate = new Date(2030, 11, 31);
  }

  fromInput.value = getLocalDateKey(fromDate);
  toInput.value = getLocalDateKey(toDate);
  generateReport();
}

function generateReport() {
  const fromStr = document.getElementById('rep-from').value;
  const toStr = document.getElementById('rep-to').value;

  if (!fromStr || !toStr) return;

  const fromTime = new Date(fromStr + 'T00:00:00').getTime();
  const toTime = new Date(toStr + 'T23:59:59').getTime();

  const matchedRentals = (db.rentals || []).filter(r => r.startTime >= fromTime && r.startTime <= toTime);

  let totalRev = 0;
  let paidRev = 0;
  let unpaidRev = 0;

  const catStats = {};
  for (const key of Object.keys(CATEGORIES)) catStats[key] = { count: 0, revenue: 0 };

  matchedRentals.forEach(r => {
    totalRev += r.totalAmount || 0;
    if (r.isPaid) paidRev += r.totalAmount || 0;
    else unpaidRev += r.totalAmount || 0;

    const days = r.expectedReturnTime ? calculateDaysBetween(r.startTime, r.expectedReturnTime) : 1;
    (r.items || []).forEach(i => {
      const qty = i.quantity || 1;
      if (catStats[i.category]) {
        catStats[i.category].count += qty;
        catStats[i.category].revenue += (i.dailyRate ?? 1.0) * qty * days;
      }
    });
  });

  document.getElementById('rep-period-label').textContent = `Период: ${fromStr} до ${toStr}`;
  document.getElementById('rep-total-rev').textContent = totalRev.toFixed(1) + getCurrencySymbol();
  document.getElementById('rep-paid-rev').textContent = paidRev.toFixed(1) + getCurrencySymbol();
  document.getElementById('rep-unpaid-rev').textContent = unpaidRev.toFixed(1) + getCurrencySymbol();
  document.getElementById('rep-rental-count').textContent = matchedRentals.length;

  const mobCats = document.getElementById('rep-categories-mobile');
  if (mobCats) {
    mobCats.innerHTML = Object.entries(CATEGORIES).map(([key, cat]) => {
      const stats = catStats[key] || { count: 0, revenue: 0 };
      return `
        <div style="background:var(--bg); border:1px solid var(--surface-border); border-radius:var(--radius-sm); padding:0.5rem; display:flex; justify-content:space-between; align-items:center; font-size:0.85rem;">
          <span>${cat.icon} <strong>${cat.name}</strong> (${stats.count} пати)</span>
          <strong>${stats.revenue.toFixed(1)}${getCurrencySymbol()}</strong>
        </div>
      `;
    }).join('');
  }
}

// ==========================================
// SETTINGS, CSV IMPORT & EXPORT
// ==========================================
function setupSettingsPrices() {
  const container = document.getElementById('settings-price-grid');
  if (!container) return;

  document.getElementById('setting-currency').value = db.settings.currency || 'MKD';
  document.getElementById('setting-closing-time').value = db.settings.closingTime || '17:00';

  const catDefaults = { ...DEFAULT_PRICES };
  if (!db.settings.prices) db.settings.prices = { ...catDefaults };
  container.innerHTML = Object.entries(CATEGORIES).map(([key, cat]) => {
    const price = (db.settings.prices && db.settings.prices[key]) ?? catDefaults[key] ?? 300;
    return `
      <div class="form-group" style="background: var(--bg); padding: 0.6rem; border-radius: var(--radius-sm); border: 1px solid var(--surface-border);">
        <label>${cat.icon} ${cat.name}</label>
        <div style="display:flex; align-items:center; gap:0.3rem;">
          <input type="number" step="10" inputmode="decimal" class="form-input setting-cat-price" data-cat="${key}" value="${price}" onchange="saveGeneralSettings()">
          <span style="font-weight:600;">${getCurrencySymbol()}</span>
        </div>
      </div>
    `;
  }).join('');
}

function saveGeneralSettings() {
  db.settings.currency = document.getElementById('setting-currency').value;
  db.settings.closingTime = document.getElementById('setting-closing-time').value;

  document.querySelectorAll('.setting-cat-price').forEach(inp => {
    const cat = inp.getAttribute('data-cat');
    const price = parseFloat(inp.value);
    if (!(price >= 0) || price === db.settings.prices[cat]) return;
    db.settings.prices[cat] = price;
    db.equipment.forEach(e => { if (e.category === cat) e.pricePerDay = price; });
  });

  saveToStorage();
  setupSettingsPrices();
  renderDashboard();
  showToast('Поставките се успешно зачувани!', 'success');
}

function importFromCSV() {
  const fileInput = document.getElementById('csv-file-input');
  if (!fileInput.files || fileInput.files.length === 0) {
    showToast('Изберете .csv фајл!', 'error');
    return;
  }

  const file = fileInput.files[0];
  const reader = new FileReader();
  reader.onload = function (e) { processCSVImport(e.target.result); };
  reader.onerror = function () { showToast('Грешка при читање на CSV датотеката!', 'error'); };
  reader.readAsText(file);
}

// Чита CSV со наводници, запирки и нови редови во самите полиња
function parseCSV(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const endCell = () => { row.push(cell.trim()); cell = ''; };
  const endRow = () => { endCell(); if (row.some(Boolean)) rows.push(row); row = []; };
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && cell.trim() === '') { quoted = true; cell = ''; }
    else if (ch === delimiter) endCell();
    else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
  }
  endRow();
  return rows;
}

function processCSVImport(csvText) {
  try {
    const firstLine = csvText.split(/\r?\n/, 1)[0];
    const rows = parseCSV(csvText, firstLine.includes(';') ? ';' : ',');
    if (rows.length < 2) {
      showToast('CSV датотеката е празна или не содржи доволно редови!', 'error');
      return;
    }

    const headers = rows[0].map(h => h.toUpperCase());

    const colMap = {
      firstName: headers.findIndex(h => h.includes('ИМЕ') && !h.includes('ПРЕЗИМЕ')),
      lastName: headers.findIndex(h => h.includes('ПРЕЗИМЕ')),
      phone: headers.findIndex(h => h.includes('ТЕЛЕФОН') || h.includes('TEL')),
      cardNumber: headers.findIndex(h => h.includes('КАРТИЧКА') || h.includes('КАРТА') || h.includes('CARD')),
      skis: headers.findIndex(h => h.includes('СКИИ') || h.includes('SKI')),
      board: headers.findIndex(h => h.includes('БОРД') || h.includes('BOARD')),
      sled: headers.findIndex(h => h.includes('САНКА') || h.includes('SLED')),
      poles: headers.findIndex(h => h.includes('СТАПОВИ') || h.includes('POLES')),
      boots: headers.findIndex(h => h.includes('КОНДУРИ') || h.includes('КОНД') || h.includes('BOOTS')),
      helmet: headers.findIndex(h => h.includes('КАЦИГА') || h.includes('HELMET')),
      goggles: headers.findIndex(h => h.includes('НАОЧАРИ') || h.includes('GOGGLES')),
      gloves: headers.findIndex(h => h.includes('РАКВИЦИ') || h.includes('GLOVES'))
    };

    let importedClients = 0;
    let importedRentals = 0;

    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i];
      const firstName = cols[colMap.firstName] || '';
      const lastName = cols[colMap.lastName] || '';
      const phone = cols[colMap.phone] || '';
      const cardNumber = cols[colMap.cardNumber] || '';

      if (!firstName && !phone) continue;

      let client = db.clients.find(c => phone
        ? c.phone === phone
        : c.firstName === firstName && c.lastName === lastName);
      if (!client) {
        client = {
          id: 'c_csv_' + Date.now() + '_' + i,
          firstName: firstName || 'Клиент',
          lastName: lastName || '',
          phone: phone,
          cardNumber: cardNumber,
          notes: 'CSV увоз',
          createdAt: Date.now()
        };
        db.clients.push(client);
        importedClients++;
      }

      const items = [];
      const checkCategory = (catKey, colIdx) => {
        if (colIdx !== -1 && cols[colIdx] && cols[colIdx] !== '-' && cols[colIdx] !== '0') {
          items.push({
            equipmentId: 'eq_csv_' + catKey + '_' + i,
            code: catKey.substring(0, 2).toUpperCase() + '-' + i,
            category: catKey,
            name: cols[colIdx],
            size: cols[colIdx],
            dailyRate: 1.0,
            returned: true,
            returnedAt: Date.now()
          });
        }
      };

      checkCategory('skis', colMap.skis);
      checkCategory('board', colMap.board);
      checkCategory('sled', colMap.sled);
      checkCategory('poles', colMap.poles);
      checkCategory('boots', colMap.boots);
      checkCategory('helmet', colMap.helmet);
      checkCategory('goggles', colMap.goggles);
      checkCategory('gloves', colMap.gloves);

      if (items.length > 0) {
        db.rentals.push({
          id: 'r_csv_' + Date.now() + '_' + i,
          rentalNumber: 2000 + i,
          clientId: client.id,
          clientSnapshot: {
            firstName: client.firstName,
            lastName: client.lastName,
            phone: client.phone,
            cardNumber: client.cardNumber
          },
          startTime: Date.now() - 86400000,
          expectedReturnTime: Date.now() - 43200000,
          actualReturnTime: Date.now(),
          status: 'completed',
          totalAmount: items.length * 1.0,
          isPaid: true,
          paidAt: Date.now(),
          paymentMethod: 'cash',
          notes: 'CSV увоз',
          items: items
        });
        importedRentals++;
      }
    }

    saveToStorage();
    renderDashboard();
    renderRentalsTable();
    renderClientsTable();
    showToast(`Успешен увоз! Креирани ${importedClients} клиенти и ${importedRentals} изнајмувања.`, 'success');
  } catch (err) {
    console.error('CSV import error:', err);
    showToast('Грешка при обработка на CSV: ' + err.message, 'error');
  }
}

function downloadFile(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Текст што почнува со = + - @ Excel го извршува како формула. Броеви и телефони остануваат исти.
function csvCell(value) {
  let cell = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(cell) && !/^[+-]?[\d\s().\/-]+$/.test(cell)) cell = "'" + cell;
  return `"${cell.replace(/"/g, '""')}"`;
}

function exportToCSV(filename, rows) {
  try {
    downloadFile(filename, '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\n'), 'text/csv;charset=utf-8');
    showToast(`Датотеката "${filename}" е успешно преземена!`, 'success');
  } catch (err) {
    console.error('CSV export error:', err);
    showToast('Грешка при извоз на датотеката: ' + err.message, 'error');
  }
}

// Генерира локален timestamp за имиња на извезени CSV датотеки (YYYY-MM-DD_HH-MM-SS)
function getExportFileTimestamp() {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
}

function exportEquipmentCSV() {
  const rows = [['Категорија', 'Вкупно', 'Изнајмени', 'Достапни', 'Цена_по_ден', 'Вклучено']];
  (db.equipment || []).forEach(e => {
    const total = e.totalQty ?? 1;
    const rented = e.rentedQty ?? 0;
    const avail = Math.max(0, total - rented);
    rows.push([CATEGORIES[e.category]?.name || e.category, total, rented, avail, e.pricePerDay, e.enabled ? 'ДА' : 'НЕ']);
  });
  exportToCSV(`skirent_oprema_${getExportFileTimestamp()}.csv`, rows);
}

function exportClientsCSV() {
  const rows = [['Име', 'Презиме', 'Телефон', 'Број_картичка']];
  (db.clients || []).forEach(c => rows.push([c.firstName, c.lastName, c.phone, c.cardNumber || '']));
  exportToCSV(`skirent_klienti_${getExportFileTimestamp()}.csv`, rows);
}

function exportRentalsCSV() {
  const rows = [['Р_бр', 'Име', 'Телефон', 'Почеток', 'Враќање', 'Износ', 'Платено']];
  (db.rentals || []).forEach(r => {
    rows.push([formatRentalCode(r), `${r.clientSnapshot.firstName} ${r.clientSnapshot.lastName}`, r.clientSnapshot.phone, toDatetimeLocal(r.startTime).replace('T', ' '), r.actualReturnTime ? toDatetimeLocal(r.actualReturnTime).replace('T', ' ') : 'Активно', r.totalAmount, r.isPaid ? 'ДА' : 'НЕ']);
  });
  exportToCSV(`skirent_iznajmuvanja_${getExportFileTimestamp()}.csv`, rows);
}

function exportReportCSV() {
  const fromStr = document.getElementById('rep-from').value;
  const toStr = document.getElementById('rep-to').value;
  const fromTime = new Date(fromStr + 'T00:00:00').getTime();
  const toTime = new Date(toStr + 'T23:59:59').getTime();
  const matched = (db.rentals || []).filter(r => r.startTime >= fromTime && r.startTime <= toTime);

  const rows = [['Р_бр', 'Клиент', 'Телефон', 'Износ', 'Платено']];
  matched.forEach(r => {
    rows.push([formatRentalCode(r), `${r.clientSnapshot.firstName} ${r.clientSnapshot.lastName}`, r.clientSnapshot.phone, r.totalAmount, r.isPaid ? 'Платено' : 'Ненаплатено']);
  });
  exportToCSV(`izvestaj_${fromStr}_${toStr}.csv`, rows);
}

function exportFullBackupJSON() {
  try {
    const filename = `skirent_backup_${getExportFileTimestamp()}.json`;
    downloadFile(filename, JSON.stringify(db, null, 2), 'application/json');
    showToast(`Резервната копија "${filename}" е преземена!`, 'success');
  } catch (err) {
    console.error('Backup export error:', err);
    showToast('Грешка при генерирање резервна копија: ' + err.message, 'error');
  }
}

function restoreFullBackupJSON(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async function (e) {
    try {
      const parsed = JSON.parse(e.target.result);
      if (SkiShared.isValidState(parsed)) {
        if (await resolveStorageMode() === 'server') {
          await enqueue(async () => {
            await callServer('/api/restore', { state: parsed });
            const { revision, state } = await callServer('/api/state');
            savedRevision = revision;
            savedSnapshot = SkiShared.takeSnapshot(state);
            useState(state);
            // Старите измени веќе не важат, вратен е бекапот
            hasUnsavedChanges = false;
            clearTimeout(saveRetryTimer);
            showStatusBanner(null);
          });
        } else {
          useState(SkiShared.normalizeState({ ...parsed, isInitialized: true }));
        }
        prepareData();
        if (!(await saveToStorage())) return;
        if (syncChannel) syncChannel.postMessage('changed');
        setupCategoryChips();
        setupSettingsPrices();
        renderDashboard();
        renderRentalsTable();
        renderEquipmentTable();
        renderClientsTable();
        if (currentPaymentsTab === 'list') renderPaymentsTable();
        else if (typeof generateReport === 'function') generateReport();
        showToast('Резервната копија е успешно вчитана!', 'success');
      } else {
        showToast('Невалиден формат на бекап датотеката!', 'error');
      }
    } catch (err) {
      console.error('Backup restore error:', err);
      showToast('Грешка при вчитување на бекапот: ' + err.message, 'error');
    }
  };
  reader.onerror = function () {
    showToast('Грешка при читање на бекап датотеката!', 'error');
  };
  reader.readAsText(file);
  event.target.value = ''; // истата датотека да може да се избере повторно
}

async function loadDemoSampleData() {
  // Option is hidden and disabled
  return;
}

async function resetAllData() {
  if (confirm('ВНИМАНИЕ! Дали сакате да ги избришете СИТЕ податоци од апликацијата (клиенти, опрема, изнајмувања)?')) {
    try {
      db = {
        isInitialized: true,
        clients: [],
        equipment: [],
        rentals: [],
        settings: {
          currency: 'MKD',
          closingTime: '17:00',
          prices: { ...DEFAULT_PRICES }
        }
      };
      newRentalState = { clientId: null, selectedQuantities: {} };

      await saveToStorage();
      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(`${LS_FALLBACK_KEY}:${STORAGE_KEY}`);
      } catch (_) { }

      setupCategoryChips();
      setupSettingsPrices();
      renderDashboard();
      renderRentalsTable();
      renderEquipmentTable();
      renderClientsTable();
      if (currentPaymentsTab === 'list') renderPaymentsTable();
      else if (typeof generateReport === 'function') generateReport();

      navigateTo('dashboard');
      showToast('Сите податоци се целосно избришани од апликацијата!', 'success');
    } catch (err) {
      console.error('Reset data error:', err);
      showToast('Грешка при бришење на податоците: ' + err.message, 'error');
    }
  }
}

async function clearRentalsData() {
  const count = (db.rentals || []).length;
  if (!confirm(`ВНИМАНИЕ! Дали сте сигурни дека сакате да ги избришете СИТЕ изнајмувања (${count})? Оваа акција не може да се врати.`)) {
    return;
  }
  try {
    db.rentals = [];
    newRentalState = { clientId: null, selectedQuantities: {} };
    // Release rented equipment back to available
    (db.equipment || []).forEach(eq => {
      eq.rentedQty = 0;
      if (eq.status === 'rented') eq.status = 'available';
    });
    await saveToStorage();
    renderDashboard();
    renderRentalsTable();
    renderEquipmentTable();
    if (typeof renderPaymentsTable === 'function') renderPaymentsTable();
    if (typeof generateReport === 'function') generateReport();
    showToast('Сите изнајмувања се успешно избришани!', 'success');
  } catch (err) {
    console.error('Clear rentals error:', err);
    showToast('Грешка при бришење на изнајмувањата: ' + err.message, 'error');
  }
}

async function clearEquipmentData() {
  const count = (db.equipment || []).length;
  if (!confirm(`ВНИМАНИЕ! Дали сте сигурни дека сакате да ја избришете ЦЕЛАТА опрема (${count} парчиња) од инвентарот? Оваа акција не може да се врати.`)) {
    return;
  }
  try {
    db.equipment = [];
    db.isInitialized = true; // Prevent initApp from auto-reseeding demo equipment
    if (newRentalState) newRentalState.selectedQuantities = {};
    await saveToStorage();
    setupCategoryChips();
    renderEquipmentTable();
    renderDashboard();
    showToast('Целата опрема е успешно избришана!', 'success');
  } catch (err) {
    console.error('Clear equipment error:', err);
    showToast('Грешка при бришење на опремата: ' + err.message, 'error');
  }
}

async function clearClientsData() {
  const count = (db.clients || []).length;
  if (!confirm(`ВНИМАНИЕ! Дали сте сигурни дека сакате да ги избришете СИТЕ клиенти (${count})? Оваа акција не може да се врати.`)) {
    return;
  }
  try {
    db.clients = [];
    currentClientsPage = 1;
    if (newRentalState) newRentalState.clientId = null;
    await saveToStorage();
    renderClientsTable();
    renderDashboard();
    showToast('Сите клиенти се успешно избришани!', 'success');
  } catch (err) {
    console.error('Clear clients error:', err);
    showToast('Грешка при бришење на клиентите: ' + err.message, 'error');
  }
}

// Safety fallback: replace native window.alert with red error toast
window.alert = function (msg) {
  showToast(msg, 'error');
};

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

function toDatetimeLocal(date) {
  const d = new Date(date);
  const pad = n => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

window.addEventListener('DOMContentLoaded', initApp);
