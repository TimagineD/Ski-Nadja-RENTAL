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

async function resolveStorageMode() {
  if (_storageModePromise) return _storageModePromise;

  _storageModePromise = (async () => {
    const { protocol, hostname } = window.location || {};
    let mode = 'browser';

    if (protocol !== 'file:' && !/\.github\.io$/i.test(hostname || '')) {
      try {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 1500) : null;
        const res = await fetch('/api/health', {
          cache: 'no-store',
          signal: controller ? controller.signal : undefined
        });
        if (timer) clearTimeout(timer);
        const ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
        if (res.ok && ct.includes('application/json')) {
          mode = 'server';
        }
      } catch (_) {
        // Static host or offline server -> fall back to browser storage
      }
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

async function localBrowserGet(key) {
  try {
    const idb = await openLocalIdb();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch (_) {
    try {
      const raw = localStorage.getItem(`${LS_FALLBACK_KEY}:${key}`);
      return raw ? JSON.parse(raw) : null;
    } catch (__) {
      return null;
    }
  }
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

async function localBrowserDelete(key) {
  try {
    const idb = await openLocalIdb();
    await new Promise((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch (_) {
    // Fall through to localStorage cleanup
  }
  try { localStorage.removeItem(`${LS_FALLBACK_KEY}:${key}`); } catch (_) { }
  return true;
}

async function idbGet(key) {
  if (await resolveStorageMode() === 'browser') {
    return localBrowserGet(key);
  }
  try {
    const res = await fetch(`/api/state/${encodeURIComponent(key)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    console.error('[idbGet] Error:', e);
    showToast('Грешка при читање на податоците од серверот: ' + (e.message || e), 'error');
    return null;
  }
}

async function idbSet(key, value) {
  if (await resolveStorageMode() === 'browser') {
    return localBrowserSet(key, value);
  }
  try {
    const res = await fetch(`/api/state/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return true;
  } catch (e) {
    console.error('[idbSet] Error:', e);
    showToast('Грешка при зачувување на податоците на серверот: ' + (e.message || e), 'error');
    return false;
  }
}

async function idbDelete(key) {
  if (await resolveStorageMode() === 'browser') {
    return localBrowserDelete(key);
  }
  try {
    const res = await fetch(`/api/state/${encodeURIComponent(key)}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return true;
  } catch (e) {
    console.error('[idbDelete] Error:', e);
    showToast('Грешка при бришење на податоците од серверот: ' + (e.message || e), 'error');
    return false;
  }
}

let liveCounterInterval = null;

// 681 Collected Clients from CSV
const COLLECTED_CSV_CLIENTS = [{ "id": "csv_1", "firstName": "Ljupco", "lastName": "Ananiev", "phone": "078726640", "cardNumber": "", "notes": "" }, { "id": "csv_2", "firstName": "Nikola", "lastName": "Dimitrievski", "phone": "077658589", "cardNumber": "", "notes": "" }, { "id": "csv_3", "firstName": "Hristina", "lastName": "Savevska", "phone": "071377093", "cardNumber": "", "notes": "" }, { "id": "csv_4", "firstName": "Pamela", "lastName": "", "phone": "078823842", "cardNumber": "", "notes": "" }, { "id": "csv_5", "firstName": "Marko", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_6", "firstName": "Vasil", "lastName": "Rafaelovski", "phone": "078335589", "cardNumber": "", "notes": "" }, { "id": "csv_7", "firstName": "Vasilij", "lastName": "Smilkov", "phone": "070342232", "cardNumber": "", "notes": "" }, { "id": "csv_8", "firstName": "Ilco", "lastName": "Nikolovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_9", "firstName": "Viktor", "lastName": "Kocev", "phone": "070842099", "cardNumber": "", "notes": "" }, { "id": "csv_10", "firstName": "Marija", "lastName": "Lazarova", "phone": "078661897", "cardNumber": "", "notes": "" }, { "id": "csv_11", "firstName": "Marko", "lastName": "Bogdanovik", "phone": "078302899", "cardNumber": "", "notes": "" }, { "id": "csv_12", "firstName": "Stojan", "lastName": "Dimovski", "phone": "078353195", "cardNumber": "", "notes": "" }, { "id": "csv_13", "firstName": "Oliver", "lastName": "Stoimenov", "phone": "071245757", "cardNumber": "", "notes": "" }, { "id": "csv_14", "firstName": "Aleksandra", "lastName": "Stankovski", "phone": "073830915", "cardNumber": "", "notes": "" }, { "id": "csv_15", "firstName": "Nikola", "lastName": "stojkov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_16", "firstName": "Ilaria", "lastName": "Ivanova", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_17", "firstName": "Sasko", "lastName": "Krstovski", "phone": "078869620", "cardNumber": "", "notes": "" }, { "id": "csv_18", "firstName": "Gligorce", "lastName": "Jakimov", "phone": "078396780", "cardNumber": "", "notes": "" }, { "id": "csv_19", "firstName": "Vlatko", "lastName": "Trajcevski", "phone": "075300581", "cardNumber": "", "notes": "" }, { "id": "csv_20", "firstName": "Lazar", "lastName": "Simonovski", "phone": "070362411", "cardNumber": "", "notes": "" }, { "id": "csv_21", "firstName": "Sofi", "lastName": "Vidoevska", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_22", "firstName": "Eva", "lastName": "Pesevska", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_23", "firstName": "Stojan", "lastName": "Stojanov", "phone": "071613139", "cardNumber": "", "notes": "" }, { "id": "csv_24", "firstName": "Ilina", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_25", "firstName": "Damjan", "lastName": "Dimoveski", "phone": "075277410", "cardNumber": "", "notes": "" }, { "id": "csv_26", "firstName": "Goce", "lastName": "Dimiskovski", "phone": "070762667", "cardNumber": "", "notes": "" }, { "id": "csv_27", "firstName": "Metodi", "lastName": "Jordanov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_28", "firstName": "vlatko", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_29", "firstName": "Suzana", "lastName": "Runteva", "phone": "070304456", "cardNumber": "", "notes": "" }, { "id": "csv_30", "firstName": "Ivana", "lastName": "Kitanovska", "phone": "070857415", "cardNumber": "", "notes": "" }, { "id": "csv_31", "firstName": "Kalija", "lastName": "", "phone": "070811219", "cardNumber": "", "notes": "" }, { "id": "csv_32", "firstName": "Zoran", "lastName": "Panov", "phone": "070863812", "cardNumber": "", "notes": "" }, { "id": "csv_33", "firstName": "Darko", "lastName": "tigar", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_34", "firstName": "Emilija", "lastName": "Stojanova", "phone": "078386488", "cardNumber": "", "notes": "" }, { "id": "csv_35", "firstName": "MIodrag", "lastName": "Jovcevski", "phone": "078886429", "cardNumber": "", "notes": "" }, { "id": "csv_36", "firstName": "Andrej", "lastName": "Karanfilov", "phone": "070231355", "cardNumber": "", "notes": "" }, { "id": "csv_37", "firstName": "Aleksandar", "lastName": "Mojsovski", "phone": "075498898", "cardNumber": "", "notes": "" }, { "id": "csv_38", "firstName": "Petra", "lastName": "", "phone": "075630669", "cardNumber": "", "notes": "" }, { "id": "csv_39", "firstName": "Martin", "lastName": "Velickovski", "phone": "078446095", "cardNumber": "", "notes": "" }, { "id": "csv_40", "firstName": "Renato", "lastName": "", "phone": "36705856771", "cardNumber": "", "notes": "" }, { "id": "csv_41", "firstName": "Aleksandar", "lastName": "Zaovski", "phone": "078340952", "cardNumber": "", "notes": "" }, { "id": "csv_42", "firstName": "Viktor", "lastName": "Tanevski", "phone": "077450312", "cardNumber": "", "notes": "" }, { "id": "csv_43", "firstName": "Darko", "lastName": "Trajkovski", "phone": "077790202", "cardNumber": "", "notes": "" }, { "id": "csv_44", "firstName": "Zoran", "lastName": "Atanasov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_45", "firstName": "Marijan", "lastName": "Nacev", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_46", "firstName": "Rubin", "lastName": "Dimitriov", "phone": "071242209", "cardNumber": "", "notes": "" }, { "id": "csv_47", "firstName": "Borce", "lastName": "Nikolov", "phone": "070528205", "cardNumber": "", "notes": "" }, { "id": "csv_48", "firstName": "Jane", "lastName": "Mitrev", "phone": "070324256", "cardNumber": "", "notes": "" }, { "id": "csv_49", "firstName": "Kristijan", "lastName": "Stojkov", "phone": "078374016", "cardNumber": "", "notes": "" }, { "id": "csv_50", "firstName": "Angela", "lastName": "Surlevski", "phone": "075612208", "cardNumber": "", "notes": "" }, { "id": "csv_51", "firstName": "Ivica", "lastName": "Trajkovski", "phone": "076262642", "cardNumber": "", "notes": "" }, { "id": "csv_52", "firstName": "Viktor", "lastName": "Angelovski", "phone": "071216043", "cardNumber": "", "notes": "" }, { "id": "csv_53", "firstName": "Dejan", "lastName": "Angelov", "phone": "078297017", "cardNumber": "", "notes": "" }, { "id": "csv_54", "firstName": "David", "lastName": "Manev", "phone": "077710753", "cardNumber": "", "notes": "" }, { "id": "csv_55", "firstName": "Aleksandra", "lastName": "Pejcinska", "phone": "075209820", "cardNumber": "", "notes": "" }, { "id": "csv_56", "firstName": "Boban", "lastName": "Tonevski", "phone": "070542983", "cardNumber": "", "notes": "" }, { "id": "csv_57", "firstName": "Dalibor", "lastName": "Sazdov", "phone": "077854748", "cardNumber": "", "notes": "" }, { "id": "csv_58", "firstName": "Bobi", "lastName": "Bogdanovik", "phone": "078444306", "cardNumber": "", "notes": "" }, { "id": "csv_59", "firstName": "Petar", "lastName": "Tumbevski", "phone": "077900199", "cardNumber": "", "notes": "" }, { "id": "csv_60", "firstName": "Bojana", "lastName": "Stosik", "phone": "078257219", "cardNumber": "", "notes": "" }, { "id": "csv_61", "firstName": "Dalibor", "lastName": "Stoimenov", "phone": "071635326", "cardNumber": "", "notes": "" }, { "id": "csv_62", "firstName": "Ognen", "lastName": "Kuzmanovski", "phone": "071216208", "cardNumber": "", "notes": "" }, { "id": "csv_63", "firstName": "VLATKO", "lastName": "nas", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_64", "firstName": "Borjan", "lastName": "Tusevski", "phone": "078226501", "cardNumber": "", "notes": "" }, { "id": "csv_65", "firstName": "Miroslav", "lastName": "Lazarevski", "phone": "071894753", "cardNumber": "", "notes": "" }, { "id": "csv_66", "firstName": "Ivica", "lastName": "Kostov", "phone": "078292090", "cardNumber": "", "notes": "" }, { "id": "csv_67", "firstName": "Angele", "lastName": "Buzalkovski", "phone": "075328360", "cardNumber": "", "notes": "" }, { "id": "csv_68", "firstName": "Balto", "lastName": "", "phone": "075562789", "cardNumber": "", "notes": "" }, { "id": "csv_69", "firstName": "Dalibor", "lastName": "Todorovski", "phone": "076793491", "cardNumber": "", "notes": "" }, { "id": "csv_70", "firstName": "Toni", "lastName": "Krstevski", "phone": "078204548", "cardNumber": "", "notes": "" }, { "id": "csv_71", "firstName": "Marija", "lastName": "Ivanovska", "phone": "076302086", "cardNumber": "", "notes": "" }, { "id": "csv_72", "firstName": "Marija", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_73", "firstName": "Katerina", "lastName": "Gulev", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_74", "firstName": "Keti", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_75", "firstName": "Keti", "lastName": "", "phone": "071270767", "cardNumber": "", "notes": "" }, { "id": "csv_76", "firstName": "Dragan", "lastName": "Lefkov", "phone": "075309380", "cardNumber": "", "notes": "" }, { "id": "csv_77", "firstName": "Kire", "lastName": "Bozinov", "phone": "078816390", "cardNumber": "", "notes": "" }, { "id": "csv_78", "firstName": "Bojan", "lastName": "Iliev", "phone": "078394957", "cardNumber": "", "notes": "" }, { "id": "csv_79", "firstName": "Milan", "lastName": "Anastasovski", "phone": "077934549", "cardNumber": "", "notes": "" }, { "id": "csv_80", "firstName": "Daniel", "lastName": "Mladenovski", "phone": "076250133", "cardNumber": "", "notes": "" }, { "id": "csv_81", "firstName": "Gose", "lastName": "Kusevski", "phone": "070337765", "cardNumber": "", "notes": "" }, { "id": "csv_82", "firstName": "Violetka", "lastName": "Nencevik", "phone": "078313894", "cardNumber": "", "notes": "" }, { "id": "csv_83", "firstName": "Milena", "lastName": "Ristevska", "phone": "078257483", "cardNumber": "", "notes": "" }, { "id": "csv_84", "firstName": "Marinela", "lastName": "Ristova", "phone": "071757424", "cardNumber": "", "notes": "" }, { "id": "csv_85", "firstName": "Marinela", "lastName": "Ristova", "phone": "078298855", "cardNumber": "", "notes": "" }, { "id": "csv_86", "firstName": "Ace", "lastName": "mazni", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_87", "firstName": "Martin", "lastName": "Cuckov", "phone": "078368407", "cardNumber": "", "notes": "" }, { "id": "csv_88", "firstName": "Ace", "lastName": "probistip", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_89", "firstName": "Mice", "lastName": "Stojanovski", "phone": "070439871", "cardNumber": "", "notes": "" }, { "id": "csv_90", "firstName": "Milorad", "lastName": "", "phone": "072614086", "cardNumber": "", "notes": "" }, { "id": "csv_91", "firstName": "Aleksej", "lastName": "", "phone": "077575712", "cardNumber": "", "notes": "" }, { "id": "csv_92", "firstName": "Mile", "lastName": "Davcevski", "phone": "077937749", "cardNumber": "", "notes": "" }, { "id": "csv_93", "firstName": "Saso", "lastName": "Panev", "phone": "070804000", "cardNumber": "", "notes": "" }, { "id": "csv_94", "firstName": "kire", "lastName": "Jancevski", "phone": "078689646", "cardNumber": "", "notes": "" }, { "id": "csv_95", "firstName": "Mirjana", "lastName": "Strahilova", "phone": "078271130", "cardNumber": "", "notes": "" }, { "id": "csv_96", "firstName": "Aleksandar", "lastName": "Jovanovic", "phone": "38162333153", "cardNumber": "", "notes": "" }, { "id": "csv_97", "firstName": "Riste", "lastName": "Petesev", "phone": "071227223", "cardNumber": "", "notes": "" }, { "id": "csv_98", "firstName": "Florenca", "lastName": "Stojanova", "phone": "0762474968", "cardNumber": "", "notes": "" }, { "id": "csv_99", "firstName": "Nasko", "lastName": "Stefanovik", "phone": "071382980", "cardNumber": "", "notes": "" }, { "id": "csv_100", "firstName": "Ivica", "lastName": "Ristovski", "phone": "071666110", "cardNumber": "", "notes": "" }, { "id": "csv_101", "firstName": "Petar", "lastName": "Jakimov", "phone": "077924013", "cardNumber": "", "notes": "" }, { "id": "csv_102", "firstName": "Martin", "lastName": "Rusevski", "phone": "070369583", "cardNumber": "", "notes": "" }, { "id": "csv_103", "firstName": "Filip", "lastName": "Krstevski", "phone": "078382654", "cardNumber": "", "notes": "" }, { "id": "csv_104", "firstName": "Aleksandar", "lastName": "Dzimovski", "phone": "071331378", "cardNumber": "", "notes": "" }, { "id": "csv_105", "firstName": "Bojan", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_106", "firstName": "Konstantin", "lastName": "Mircevski", "phone": "076408060", "cardNumber": "", "notes": "" }, { "id": "csv_107", "firstName": "Marina", "lastName": "Jandrevska", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_108", "firstName": "ANDREJ", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_109", "firstName": "Filip", "lastName": "Arnaudov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_110", "firstName": "David", "lastName": "Ivanovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_111", "firstName": "Dejan", "lastName": "Spasovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_112", "firstName": "Dragan", "lastName": "Daskalovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_113", "firstName": "Blagoja", "lastName": "Sazdovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_114", "firstName": "Aleksandar", "lastName": "Belicev", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_115", "firstName": "Dragica", "lastName": "Ivanovska Arsovska", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_116", "firstName": "Daliborka", "lastName": "Demjanska", "phone": "070255280", "cardNumber": "", "notes": "" }, { "id": "csv_117", "firstName": "Nela", "lastName": "Angelova", "phone": "076369060", "cardNumber": "", "notes": "" }, { "id": "csv_118", "firstName": "Gabriela", "lastName": "Gocevska", "phone": "070935018", "cardNumber": "", "notes": "" }, { "id": "csv_119", "firstName": "Kristina", "lastName": "Serafimova", "phone": "070814356", "cardNumber": "", "notes": "" }, { "id": "csv_120", "firstName": "Verica", "lastName": "Trajkovska", "phone": "071248424", "cardNumber": "", "notes": "" }, { "id": "csv_121", "firstName": "Angel", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_122", "firstName": "Dragance", "lastName": "", "phone": "071220895", "cardNumber": "", "notes": "" }, { "id": "csv_123", "firstName": "Gigo", "lastName": "Veta", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_124", "firstName": "Stojance", "lastName": "Zafirov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_125", "firstName": "Ana", "lastName": "Cuckova", "phone": "078222518", "cardNumber": "", "notes": "" }, { "id": "csv_126", "firstName": "Spirko", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_127", "firstName": "Aleksandar", "lastName": "Stojcev", "phone": "070717200", "cardNumber": "", "notes": "" }, { "id": "csv_128", "firstName": "Mia", "lastName": "", "phone": "071218682", "cardNumber": "", "notes": "" }, { "id": "csv_129", "firstName": "VojKAN", "lastName": "", "phone": "078712600", "cardNumber": "", "notes": "" }, { "id": "csv_130", "firstName": "Aleksandar", "lastName": "Nedelkovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_131", "firstName": "Suzana", "lastName": "Popovska", "phone": "071542299", "cardNumber": "", "notes": "" }, { "id": "csv_132", "firstName": "Emilija", "lastName": "Cvretanovska", "phone": "078451080", "cardNumber": "", "notes": "" }, { "id": "csv_133", "firstName": "Darko", "lastName": "Stojcev", "phone": "078688609", "cardNumber": "", "notes": "" }, { "id": "csv_134", "firstName": "Iskra", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_135", "firstName": "Aleksandar", "lastName": "Conevski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_136", "firstName": "Momir", "lastName": "Spasovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_137", "firstName": "Milos", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_138", "firstName": "Aleksandar", "lastName": "Arsov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_139", "firstName": "Gordana", "lastName": "Neceva", "phone": "071220443", "cardNumber": "", "notes": "" }, { "id": "csv_140", "firstName": "Zorica", "lastName": "Andrea", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_141", "firstName": "Verica", "lastName": "Kostova", "phone": "078269630", "cardNumber": "", "notes": "" }, { "id": "csv_142", "firstName": "Ivan", "lastName": "Simonovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_143", "firstName": "Aleksandar", "lastName": "Leov", "phone": "071360836", "cardNumber": "", "notes": "" }, { "id": "csv_144", "firstName": "Dragan", "lastName": "Reskov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_145", "firstName": "Elena", "lastName": "Tasevska", "phone": "078335105", "cardNumber": "", "notes": "" }, { "id": "csv_146", "firstName": "Trajce", "lastName": "Mitkovski", "phone": "070357577", "cardNumber": "", "notes": "" }, { "id": "csv_147", "firstName": "Neso", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_148", "firstName": "Gordana", "lastName": "Dimovska", "phone": "076622329", "cardNumber": "", "notes": "" }, { "id": "csv_149", "firstName": "Kirco", "lastName": "Nikolovski", "phone": "071366175", "cardNumber": "", "notes": "" }, { "id": "csv_150", "firstName": "Aleksandar", "lastName": "Georgiev", "phone": "070569666", "cardNumber": "", "notes": "" }, { "id": "csv_151", "firstName": "Blaze", "lastName": "Milev", "phone": "071225288", "cardNumber": "", "notes": "" }, { "id": "csv_152", "firstName": "Gorjan", "lastName": "", "phone": "071215729", "cardNumber": "", "notes": "" }, { "id": "csv_153", "firstName": "Vedrana", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_154", "firstName": "Cvetan", "lastName": "Jovevski", "phone": "075421561", "cardNumber": "", "notes": "" }, { "id": "csv_155", "firstName": "Slavco", "lastName": "Todorov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_156", "firstName": "Sasko", "lastName": "Dungevski", "phone": "077980924", "cardNumber": "", "notes": "" }, { "id": "csv_157", "firstName": "Ilija", "lastName": "Nakasev", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_158", "firstName": "Dalibor", "lastName": "Antevski", "phone": "070666651", "cardNumber": "", "notes": "" }, { "id": "csv_159", "firstName": "Stefan", "lastName": "Atanasov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_160", "firstName": "Nikola", "lastName": "Lakovik", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_161", "firstName": "Jakov", "lastName": "Filipov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_162", "firstName": "Hristijan", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_163", "firstName": "Stefan", "lastName": "Nikolco", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_164", "firstName": "Bisera", "lastName": "", "phone": "070245210", "cardNumber": "", "notes": "" }, { "id": "csv_165", "firstName": "Elena", "lastName": "Kostadinovska", "phone": "071274734", "cardNumber": "", "notes": "" }, { "id": "csv_166", "firstName": "Aneta", "lastName": "Demerdzieva", "phone": "075551851", "cardNumber": "", "notes": "" }, { "id": "csv_167", "firstName": "Boban", "lastName": "Cvetkovski", "phone": "070503158", "cardNumber": "", "notes": "" }, { "id": "csv_168", "firstName": "Martin", "lastName": "Stojcev", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_169", "firstName": "Zlatko", "lastName": "Ivanov", "phone": "071227306", "cardNumber": "", "notes": "" }, { "id": "csv_170", "firstName": "Hristijan", "lastName": "Todorovski", "phone": "072582095", "cardNumber": "", "notes": "" }, { "id": "csv_171", "firstName": "Mico", "lastName": "Cvetanovski", "phone": "078327516", "cardNumber": "", "notes": "" }, { "id": "csv_172", "firstName": "Zlatko", "lastName": "Georgievski", "phone": "078830769", "cardNumber": "", "notes": "" }, { "id": "csv_173", "firstName": "Iva", "lastName": "Stojanovic", "phone": "070255201", "cardNumber": "", "notes": "" }, { "id": "csv_174", "firstName": "Leon", "lastName": "Angelov", "phone": "078476716", "cardNumber": "", "notes": "" }, { "id": "csv_175", "firstName": "Goran", "lastName": "Nesovski", "phone": "078250685", "cardNumber": "", "notes": "" }, { "id": "csv_176", "firstName": "Ana", "lastName": "Stefanovska", "phone": "071820840", "cardNumber": "", "notes": "" }, { "id": "csv_177", "firstName": "Trajce", "lastName": "Spasovski", "phone": "078698668", "cardNumber": "", "notes": "" }, { "id": "csv_178", "firstName": "Alesia", "lastName": "", "phone": "075229433", "cardNumber": "", "notes": "" }, { "id": "csv_179", "firstName": "Milan", "lastName": "", "phone": "074606162", "cardNumber": "", "notes": "" }, { "id": "csv_180", "firstName": "Goce", "lastName": "Dinovski", "phone": "385976760636", "cardNumber": "", "notes": "" }, { "id": "csv_181", "firstName": "Nikolija", "lastName": "IT", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_182", "firstName": "Venco", "lastName": "Teodosievski", "phone": "078313003", "cardNumber": "", "notes": "" }, { "id": "csv_183", "firstName": "Gorgi", "lastName": "Mitkov", "phone": "078731219", "cardNumber": "", "notes": "" }, { "id": "csv_184", "firstName": "Bojan", "lastName": "Angelovski", "phone": "071740005", "cardNumber": "", "notes": "" }, { "id": "csv_185", "firstName": "Gore", "lastName": "Janev", "phone": "076211500", "cardNumber": "", "notes": "" }, { "id": "csv_186", "firstName": "Mikere", "lastName": "Nedzipova", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_187", "firstName": "Gorgi", "lastName": "Vladimirov", "phone": "071270490", "cardNumber": "", "notes": "" }, { "id": "csv_188", "firstName": "Laze", "lastName": "Micev", "phone": "074224205", "cardNumber": "", "notes": "" }, { "id": "csv_189", "firstName": "Martina", "lastName": "Trajkovska", "phone": "078711019", "cardNumber": "", "notes": "" }, { "id": "csv_190", "firstName": "Sara", "lastName": "Stoilovska", "phone": "078425993", "cardNumber": "", "notes": "" }, { "id": "csv_191", "firstName": "Bosko", "lastName": "Kostencovski", "phone": "070342164", "cardNumber": "", "notes": "" }, { "id": "csv_192", "firstName": "Pavle", "lastName": "Popadinov", "phone": "076444696", "cardNumber": "", "notes": "" }, { "id": "csv_193", "firstName": "Sofi", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_194", "firstName": "Dragos", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_195", "firstName": "Martin", "lastName": "Popovski", "phone": "078453087", "cardNumber": "", "notes": "" }, { "id": "csv_196", "firstName": "Vasko", "lastName": "Panovski", "phone": "077449131", "cardNumber": "", "notes": "" }, { "id": "csv_197", "firstName": "Venco", "lastName": "Karakolev", "phone": "078275498", "cardNumber": "", "notes": "" }, { "id": "csv_198", "firstName": "Milan", "lastName": "Jovanovski", "phone": "078431273", "cardNumber": "", "notes": "" }, { "id": "csv_199", "firstName": "Vlade", "lastName": "Jordanov", "phone": "071311093", "cardNumber": "", "notes": "" }, { "id": "csv_200", "firstName": "Kristina", "lastName": "Malinkovsk", "phone": "077697036", "cardNumber": "", "notes": "" }, { "id": "csv_201", "firstName": "Hristijan", "lastName": "Velickovski", "phone": "078339345", "cardNumber": "", "notes": "" }, { "id": "csv_202", "firstName": "Tose", "lastName": "Ivanov", "phone": "078907001", "cardNumber": "", "notes": "" }, { "id": "csv_203", "firstName": "Dimitar", "lastName": "Malinov", "phone": "076200661", "cardNumber": "", "notes": "" }, { "id": "csv_204", "firstName": "Kosta", "lastName": "Spasevski", "phone": "071240848", "cardNumber": "", "notes": "" }, { "id": "csv_205", "firstName": "Spase", "lastName": "Nacev", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_206", "firstName": "Bobi", "lastName": "Efremov", "phone": "078235238", "cardNumber": "", "notes": "" }, { "id": "csv_207", "firstName": "Hristijan", "lastName": "Aleksandrov", "phone": "077759961", "cardNumber": "", "notes": "" }, { "id": "csv_208", "firstName": "Andrej", "lastName": "Georgiev", "phone": "074608366", "cardNumber": "", "notes": "" }, { "id": "csv_209", "firstName": "Metodi", "lastName": "Jordanov", "phone": "078307590", "cardNumber": "", "notes": "" }, { "id": "csv_210", "firstName": "Zlatko", "lastName": "Stojkov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_211", "firstName": "Ana", "lastName": "Mihajlovska", "phone": "077714124", "cardNumber": "", "notes": "" }, { "id": "csv_212", "firstName": "Ivana", "lastName": "Kitanovsk", "phone": "070857415", "cardNumber": "", "notes": "" }, { "id": "csv_213", "firstName": "Darko", "lastName": "Arsov", "phone": "071544315", "cardNumber": "", "notes": "" }, { "id": "csv_214", "firstName": "Nikolce", "lastName": "Aleksandrov", "phone": "075332118", "cardNumber": "", "notes": "" }, { "id": "csv_215", "firstName": "Robert", "lastName": "Gocev", "phone": "078659715", "cardNumber": "", "notes": "" }, { "id": "csv_216", "firstName": "Ivana", "lastName": "Dabevska", "phone": "078241003", "cardNumber": "", "notes": "" }, { "id": "csv_217", "firstName": "Darko", "lastName": "Petrovski", "phone": "078475525", "cardNumber": "", "notes": "" }, { "id": "csv_218", "firstName": "Marijan", "lastName": "Radevski", "phone": "071277519", "cardNumber": "", "notes": "" }, { "id": "csv_219", "firstName": "Oliver", "lastName": "Spasovski", "phone": "070309524", "cardNumber": "", "notes": "" }, { "id": "csv_220", "firstName": "Trajce", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_221", "firstName": "Antonio", "lastName": "Arsenovski", "phone": "075366631", "cardNumber": "", "notes": "" }, { "id": "csv_222", "firstName": "Elena", "lastName": "Miteva", "phone": "071220799", "cardNumber": "", "notes": "" }, { "id": "csv_223", "firstName": "Vlado", "lastName": "Mladenov", "phone": "077688853", "cardNumber": "", "notes": "" }, { "id": "csv_224", "firstName": "Ile", "lastName": "Ilievski", "phone": "071316569", "cardNumber": "", "notes": "" }, { "id": "csv_225", "firstName": "Spiro", "lastName": "Manev", "phone": "070960870", "cardNumber": "", "notes": "" }, { "id": "csv_226", "firstName": "Julijana", "lastName": "Petrov", "phone": "078475525", "cardNumber": "", "notes": "" }, { "id": "csv_227", "firstName": "Olga", "lastName": "Penovska", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_228", "firstName": "Davor", "lastName": "Trajkovski", "phone": "078624520", "cardNumber": "", "notes": "" }, { "id": "csv_229", "firstName": "Marija", "lastName": "Kostadinovsk", "phone": "070304624", "cardNumber": "", "notes": "" }, { "id": "csv_230", "firstName": "Angel", "lastName": "Kocev", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_231", "firstName": "ZLate", "lastName": "Nakov", "phone": "071297938", "cardNumber": "", "notes": "" }, { "id": "csv_232", "firstName": "Bojan", "lastName": "Nikolovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_233", "firstName": "AnA", "lastName": "K", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_234", "firstName": "Antonio", "lastName": "Lazov", "phone": "077523310", "cardNumber": "", "notes": "" }, { "id": "csv_235", "firstName": "Emilija", "lastName": "Angelova", "phone": "078431609", "cardNumber": "", "notes": "" }, { "id": "csv_236", "firstName": "Stole", "lastName": "Ilievski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_237", "firstName": "Elka", "lastName": "Tuneva", "phone": "075709509", "cardNumber": "", "notes": "" }, { "id": "csv_238", "firstName": "Nada", "lastName": "Velkova", "phone": "071266925", "cardNumber": "", "notes": "" }, { "id": "csv_239", "firstName": "Denis", "lastName": "Gorgiev", "phone": "071255791", "cardNumber": "", "notes": "" }, { "id": "csv_240", "firstName": "Martin", "lastName": "Jovanovski", "phone": "078925504", "cardNumber": "", "notes": "" }, { "id": "csv_241", "firstName": "Sofi", "lastName": "Stojanovska", "phone": "071253598", "cardNumber": "", "notes": "" }, { "id": "csv_242", "firstName": "Filip", "lastName": "Gutevski", "phone": "072246707", "cardNumber": "", "notes": "" }, { "id": "csv_243", "firstName": "Predrag", "lastName": "Nikolovski", "phone": "077903995", "cardNumber": "", "notes": "" }, { "id": "csv_244", "firstName": "Dime", "lastName": "Gapev", "phone": "075369200", "cardNumber": "", "notes": "" }, { "id": "csv_245", "firstName": "Cvetan", "lastName": "Nikolovski", "phone": "075738081", "cardNumber": "", "notes": "" }, { "id": "csv_246", "firstName": "ANEgumar", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_247", "firstName": "Zoran", "lastName": "Ognenovski", "phone": "071375058", "cardNumber": "", "notes": "" }, { "id": "csv_248", "firstName": "Gorgija", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_249", "firstName": "Manuela", "lastName": "Mitovska", "phone": "078573242", "cardNumber": "", "notes": "" }, { "id": "csv_250", "firstName": "120", "lastName": "119", "phone": "070200272", "cardNumber": "", "notes": "" }, { "id": "csv_251", "firstName": "Dijana", "lastName": "Gorgievska", "phone": "077915724", "cardNumber": "", "notes": "" }, { "id": "csv_252", "firstName": "Dejan", "lastName": "Sokolov", "phone": "078813800", "cardNumber": "", "notes": "" }, { "id": "csv_253", "firstName": "Daniel", "lastName": "Gorgievski", "phone": "077619130", "cardNumber": "", "notes": "" }, { "id": "csv_254", "firstName": "Goce", "lastName": "Atanasovski", "phone": "07077754282", "cardNumber": "", "notes": "" }, { "id": "csv_255", "firstName": "Pepi", "lastName": "Kocev", "phone": "078937574", "cardNumber": "", "notes": "" }, { "id": "csv_256", "firstName": "Martin", "lastName": "Kirov", "phone": "077679810", "cardNumber": "", "notes": "" }, { "id": "csv_257", "firstName": "Dragana", "lastName": "Nikolovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_258", "firstName": "Igor", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_259", "firstName": "Marijanco", "lastName": "Zaov", "phone": "071246003", "cardNumber": "", "notes": "" }, { "id": "csv_260", "firstName": "Bube", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_261", "firstName": "Marija", "lastName": "Spasova", "phone": "070869007", "cardNumber": "", "notes": "" }, { "id": "csv_262", "firstName": "Kristina", "lastName": "Arsova", "phone": "075286644", "cardNumber": "", "notes": "" }, { "id": "csv_263", "firstName": "Emilija", "lastName": "Zaharieva", "phone": "078213306", "cardNumber": "", "notes": "" }, { "id": "csv_264", "firstName": "Jonce", "lastName": "Angelov", "phone": "070529905", "cardNumber": "", "notes": "" }, { "id": "csv_265", "firstName": "Jana", "lastName": "Vute", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_266", "firstName": "Daniela", "lastName": "Apostolova", "phone": "070831607", "cardNumber": "", "notes": "" }, { "id": "csv_267", "firstName": "Aleksandar", "lastName": "Aleksov", "phone": "078831367", "cardNumber": "", "notes": "" }, { "id": "csv_268", "firstName": "Saso", "lastName": "Aleksovski", "phone": "070246077", "cardNumber": "", "notes": "" }, { "id": "csv_269", "firstName": "Vlatko", "lastName": "Panev", "phone": "077941214", "cardNumber": "", "notes": "" }, { "id": "csv_270", "firstName": "Teodor", "lastName": "Nakov", "phone": "075630669", "cardNumber": "", "notes": "" }, { "id": "csv_271", "firstName": "Isak", "lastName": "Ristov", "phone": "075379053", "cardNumber": "", "notes": "" }, { "id": "csv_272", "firstName": "David", "lastName": "", "phone": "075428918", "cardNumber": "", "notes": "" }, { "id": "csv_273", "firstName": "Slobodan", "lastName": "Samardziev", "phone": "078461426", "cardNumber": "", "notes": "" }, { "id": "csv_274", "firstName": "Jovica", "lastName": "Efremovski", "phone": "072576000", "cardNumber": "", "notes": "" }, { "id": "csv_275", "firstName": "Gorgi", "lastName": "Tomev", "phone": "076808995", "cardNumber": "", "notes": "" }, { "id": "csv_276", "firstName": "Petar", "lastName": "Petrovski", "phone": "078729254", "cardNumber": "", "notes": "" }, { "id": "csv_277", "firstName": "Aleksandra", "lastName": "mladost", "phone": "072207603", "cardNumber": "", "notes": "" }, { "id": "csv_278", "firstName": "Zorana", "lastName": "Stoimenovska", "phone": "078403872", "cardNumber": "", "notes": "" }, { "id": "csv_279", "firstName": "Darijan", "lastName": "Ristov", "phone": "071859084", "cardNumber": "", "notes": "" }, { "id": "csv_280", "firstName": "Jasmin", "lastName": "Manaskovska", "phone": "077915728", "cardNumber": "", "notes": "" }, { "id": "csv_281", "firstName": "Ivan", "lastName": "Gelev", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_282", "firstName": "Goran", "lastName": "Perkov", "phone": "078325613", "cardNumber": "", "notes": "" }, { "id": "csv_283", "firstName": "Marija", "lastName": "Madzovska", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_284", "firstName": "Goran", "lastName": "Simonovski", "phone": "075936602", "cardNumber": "", "notes": "" }, { "id": "csv_285", "firstName": "Slave", "lastName": "Cigulevski", "phone": "076349042", "cardNumber": "", "notes": "" }, { "id": "csv_286", "firstName": "Milorad", "lastName": "Belkokevski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_287", "firstName": "Angela", "lastName": "Pockova", "phone": "078258141", "cardNumber": "", "notes": "" }, { "id": "csv_288", "firstName": "Pavlinka", "lastName": "Stoeva", "phone": "070793358", "cardNumber": "", "notes": "" }, { "id": "csv_289", "firstName": "Marijan", "lastName": "Andov", "phone": "075665984", "cardNumber": "", "notes": "" }, { "id": "csv_290", "firstName": "Vedran", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_291", "firstName": "Tanja", "lastName": "Ignatovska", "phone": "070607211", "cardNumber": "", "notes": "" }, { "id": "csv_292", "firstName": "Katerina", "lastName": "Vasileva", "phone": "070403299", "cardNumber": "", "notes": "" }, { "id": "csv_293", "firstName": "Sasko", "lastName": "Janev", "phone": "070239628", "cardNumber": "", "notes": "" }, { "id": "csv_294", "firstName": "Mite", "lastName": "Nikolovski", "phone": "070952746", "cardNumber": "", "notes": "" }, { "id": "csv_295", "firstName": "Aleksandar", "lastName": "Dimav", "phone": "076344525", "cardNumber": "", "notes": "" }, { "id": "csv_296", "firstName": "Dora", "lastName": "Tasevska", "phone": "072311231", "cardNumber": "", "notes": "" }, { "id": "csv_297", "firstName": "Aleksandar", "lastName": "Todosovski", "phone": "078387835", "cardNumber": "", "notes": "" }, { "id": "csv_298", "firstName": "Biljana", "lastName": "Janevska", "phone": "070865832", "cardNumber": "", "notes": "" }, { "id": "csv_299", "firstName": "Ilija", "lastName": "Sajnovski", "phone": "078266188", "cardNumber": "", "notes": "" }, { "id": "csv_300", "firstName": "Tina", "lastName": "Mandil", "phone": "078368383", "cardNumber": "", "notes": "" }, { "id": "csv_301", "firstName": "Gigo", "lastName": "", "phone": "078451498", "cardNumber": "", "notes": "" }, { "id": "csv_302", "firstName": "Darko", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_303", "firstName": "Damjan", "lastName": "", "phone": "072245642", "cardNumber": "", "notes": "" }, { "id": "csv_304", "firstName": "Ivan", "lastName": "Aleksandrov", "phone": "076569171", "cardNumber": "", "notes": "" }, { "id": "csv_305", "firstName": "Mihael", "lastName": "Minov", "phone": "070313478", "cardNumber": "", "notes": "" }, { "id": "csv_306", "firstName": "Ana", "lastName": "Krsteva", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_307", "firstName": "Mile", "lastName": "Serafimov", "phone": "078643609", "cardNumber": "", "notes": "" }, { "id": "csv_308", "firstName": "Vasko", "lastName": "", "phone": "071308158", "cardNumber": "", "notes": "" }, { "id": "csv_309", "firstName": "Darijan", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_310", "firstName": "Kristijan", "lastName": "Stancevski", "phone": "071486824", "cardNumber": "", "notes": "" }, { "id": "csv_311", "firstName": "Danica", "lastName": "Vasileva", "phone": "071316678", "cardNumber": "", "notes": "" }, { "id": "csv_312", "firstName": "Dejan", "lastName": "Dodevski", "phone": "076463599", "cardNumber": "", "notes": "" }, { "id": "csv_313", "firstName": "Goran", "lastName": "Kocevski", "phone": "071285228", "cardNumber": "", "notes": "" }, { "id": "csv_314", "firstName": "Mila", "lastName": "Sokolova", "phone": "078921178", "cardNumber": "", "notes": "" }, { "id": "csv_315", "firstName": "Vasko", "lastName": "", "phone": "078308158", "cardNumber": "", "notes": "" }, { "id": "csv_316", "firstName": "Aleksandar", "lastName": "Koloski", "phone": "078220728", "cardNumber": "", "notes": "" }, { "id": "csv_317", "firstName": "Brankica", "lastName": "Lazarevska", "phone": "075367653", "cardNumber": "", "notes": "" }, { "id": "csv_318", "firstName": "Anastasija", "lastName": "Stojcevska", "phone": "075278615", "cardNumber": "", "notes": "" }, { "id": "csv_319", "firstName": "Ruzica", "lastName": "", "phone": "078308891", "cardNumber": "", "notes": "" }, { "id": "csv_320", "firstName": "Kristijan", "lastName": "Stancevski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_321", "firstName": "Mega", "lastName": "Misovska", "phone": "070996438", "cardNumber": "", "notes": "" }, { "id": "csv_322", "firstName": "Mihaela", "lastName": "", "phone": "070276023", "cardNumber": "", "notes": "" }, { "id": "csv_323", "firstName": "Aleksandar", "lastName": "Tanov", "phone": "071607678", "cardNumber": "", "notes": "" }, { "id": "csv_324", "firstName": "Denis", "lastName": "Manasiev", "phone": "070989110", "cardNumber": "", "notes": "" }, { "id": "csv_325", "firstName": "Aleksej", "lastName": "Jakimovski", "phone": "071382431", "cardNumber": "", "notes": "" }, { "id": "csv_326", "firstName": "Stefan", "lastName": "Temelkovski", "phone": "071535197", "cardNumber": "", "notes": "" }, { "id": "csv_327", "firstName": "Vlatko", "lastName": "Conevski", "phone": "078620699", "cardNumber": "", "notes": "" }, { "id": "csv_328", "firstName": "Elena", "lastName": "Merdovik", "phone": "078360328", "cardNumber": "", "notes": "" }, { "id": "csv_329", "firstName": "Sarac", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_330", "firstName": "Jordanco", "lastName": "Postolov", "phone": "078937084", "cardNumber": "", "notes": "" }, { "id": "csv_331", "firstName": "Jovica", "lastName": "Senovski", "phone": "075278786", "cardNumber": "", "notes": "" }, { "id": "csv_332", "firstName": "Mario", "lastName": "Dimitrievski", "phone": "070235691", "cardNumber": "", "notes": "" }, { "id": "csv_333", "firstName": "Dejan", "lastName": "Nikolovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_334", "firstName": "Aleksandar", "lastName": "Krstevski", "phone": "079243427", "cardNumber": "", "notes": "" }, { "id": "csv_335", "firstName": "Vojce", "lastName": "Zivkovik", "phone": "078386465", "cardNumber": "", "notes": "" }, { "id": "csv_336", "firstName": "Ivan", "lastName": "Lalevski", "phone": "075230393", "cardNumber": "", "notes": "" }, { "id": "csv_337", "firstName": "Zoran", "lastName": "Sijakov", "phone": "077673740", "cardNumber": "", "notes": "" }, { "id": "csv_338", "firstName": "Ana", "lastName": "Lalevska", "phone": "078337868", "cardNumber": "", "notes": "" }, { "id": "csv_339", "firstName": "Sime", "lastName": "Arsovski", "phone": "077673866", "cardNumber": "", "notes": "" }, { "id": "csv_340", "firstName": "Todor", "lastName": "Arsov", "phone": "078613869", "cardNumber": "", "notes": "" }, { "id": "csv_341", "firstName": "Riste", "lastName": "Petrovski", "phone": "076770661", "cardNumber": "", "notes": "" }, { "id": "csv_342", "firstName": "Milena", "lastName": "Lazarevska", "phone": "078461296", "cardNumber": "", "notes": "" }, { "id": "csv_343", "firstName": "Tome", "lastName": "Trencev", "phone": "070329195", "cardNumber": "", "notes": "" }, { "id": "csv_344", "firstName": "Sofija", "lastName": "Cimorkovska", "phone": "070889574", "cardNumber": "", "notes": "" }, { "id": "csv_345", "firstName": "Stojan", "lastName": "Iliev", "phone": "075531077", "cardNumber": "", "notes": "" }, { "id": "csv_346", "firstName": "Mario", "lastName": "Dejanov", "phone": "072248012", "cardNumber": "", "notes": "" }, { "id": "csv_347", "firstName": "Dusko", "lastName": "rodnini", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_348", "firstName": "Antonio", "lastName": "TImov", "phone": "078588065", "cardNumber": "", "notes": "" }, { "id": "csv_349", "firstName": "Blagojco", "lastName": "Maksimov", "phone": "075434284", "cardNumber": "", "notes": "" }, { "id": "csv_350", "firstName": "Lazar", "lastName": "Manev", "phone": "070206693", "cardNumber": "", "notes": "" }, { "id": "csv_351", "firstName": "Filip", "lastName": "Velickovic", "phone": "078200515", "cardNumber": "", "notes": "" }, { "id": "csv_352", "firstName": "Angelce", "lastName": "Zdravkov", "phone": "078343544", "cardNumber": "", "notes": "" }, { "id": "csv_353", "firstName": "Elvis", "lastName": "Mandak", "phone": "070380123", "cardNumber": "", "notes": "" }, { "id": "csv_354", "firstName": "Darko", "lastName": "Stojkovski", "phone": "071547478", "cardNumber": "", "notes": "" }, { "id": "csv_355", "firstName": "Aleksija", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_356", "firstName": "Mihaela", "lastName": "Kiradziska", "phone": "078336940", "cardNumber": "", "notes": "" }, { "id": "csv_357", "firstName": "Monika", "lastName": "Gorgieva", "phone": "078401231", "cardNumber": "", "notes": "" }, { "id": "csv_358", "firstName": "Aleksandar", "lastName": "Petrov", "phone": "070793070", "cardNumber": "", "notes": "" }, { "id": "csv_359", "firstName": "Boban", "lastName": "Smilevski", "phone": "070938825", "cardNumber": "", "notes": "" }, { "id": "csv_360", "firstName": "Zoran", "lastName": "Makarenkov", "phone": "074602203", "cardNumber": "", "notes": "" }, { "id": "csv_361", "firstName": "Vlatko", "lastName": "Jovanovski", "phone": "077580809", "cardNumber": "", "notes": "" }, { "id": "csv_362", "firstName": "uzinka", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_363", "firstName": "Goran", "lastName": "Anakijev", "phone": "078602627", "cardNumber": "", "notes": "" }, { "id": "csv_364", "firstName": "Kate", "lastName": "k", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_365", "firstName": "Ivanco", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_366", "firstName": "Maksim", "lastName": "", "phone": "072222023", "cardNumber": "", "notes": "" }, { "id": "csv_367", "firstName": "Kristijan", "lastName": "Janevski", "phone": "078260571", "cardNumber": "", "notes": "" }, { "id": "csv_368", "firstName": "Dimitar", "lastName": "Gorgiev", "phone": "071227275", "cardNumber": "", "notes": "" }, { "id": "csv_369", "firstName": "Stefce", "lastName": "Iliev", "phone": "078718284", "cardNumber": "", "notes": "" }, { "id": "csv_370", "firstName": "Vidoevski", "lastName": "Sofi i Kalin", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_371", "firstName": "Marija", "lastName": "Kirovska", "phone": "078249190", "cardNumber": "", "notes": "" }, { "id": "csv_372", "firstName": "Kiril", "lastName": "Milanov", "phone": "078370055", "cardNumber": "", "notes": "" }, { "id": "csv_373", "firstName": "Kiril", "lastName": "Milanov", "phone": "072607602", "cardNumber": "", "notes": "" }, { "id": "csv_374", "firstName": "Delfina", "lastName": "Apostolova", "phone": "070274582", "cardNumber": "", "notes": "" }, { "id": "csv_375", "firstName": "VLatce", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_376", "firstName": "Stefan", "lastName": "Kocev", "phone": "078348894", "cardNumber": "", "notes": "" }, { "id": "csv_377", "firstName": "Sandra", "lastName": "Atanasovska", "phone": "079322781", "cardNumber": "", "notes": "" }, { "id": "csv_378", "firstName": "Jovan", "lastName": "Pesevski", "phone": "077884394", "cardNumber": "", "notes": "" }, { "id": "csv_379", "firstName": "Zlatko", "lastName": "Manasievski", "phone": "078993430", "cardNumber": "", "notes": "" }, { "id": "csv_380", "firstName": "Zlatko", "lastName": "Trajcev", "phone": "071598313", "cardNumber": "", "notes": "" }, { "id": "csv_381", "firstName": "Marija", "lastName": "Gegovska", "phone": "072252066", "cardNumber": "", "notes": "" }, { "id": "csv_382", "firstName": "Siam", "lastName": "Majsara", "phone": "077905696", "cardNumber": "", "notes": "" }, { "id": "csv_383", "firstName": "Goran", "lastName": "v", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_384", "firstName": "Konstantina", "lastName": "Mihailova", "phone": "078326820", "cardNumber": "", "notes": "" }, { "id": "csv_385", "firstName": "Darko", "lastName": "Trajanovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_386", "firstName": "Jovana", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_387", "firstName": "Lucija", "lastName": "Blazevska", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_388", "firstName": "Ivana", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_389", "firstName": "Matea", "lastName": "Simeonova", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_390", "firstName": "Dorotea", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_391", "firstName": "Aleks", "lastName": "Doncevski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_392", "firstName": "Andrea", "lastName": "Danilova", "phone": "078381155", "cardNumber": "", "notes": "" }, { "id": "csv_393", "firstName": "Milenko", "lastName": "Filipov", "phone": "072313165", "cardNumber": "", "notes": "" }, { "id": "csv_394", "firstName": "Ane", "lastName": "Simonov", "phone": "071373436", "cardNumber": "", "notes": "" }, { "id": "csv_395", "firstName": "Predrag", "lastName": "Milanov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_396", "firstName": "Luka", "lastName": "Ivanovski", "phone": "075995965", "cardNumber": "", "notes": "" }, { "id": "csv_397", "firstName": "Ivana", "lastName": "Pavlova", "phone": "070388218", "cardNumber": "", "notes": "" }, { "id": "csv_398", "firstName": "Meglena", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_399", "firstName": "Nikola", "lastName": "Sokolovski", "phone": "075231046", "cardNumber": "", "notes": "" }, { "id": "csv_400", "firstName": "David", "lastName": "Mkitevski", "phone": "078807499", "cardNumber": "", "notes": "" }, { "id": "csv_401", "firstName": "Filip", "lastName": "Janevski", "phone": "070292690", "cardNumber": "", "notes": "" }, { "id": "csv_402", "firstName": "Nena", "lastName": "Goceva", "phone": "077595871", "cardNumber": "", "notes": "" }, { "id": "csv_403", "firstName": "Natalija", "lastName": "Dalevska", "phone": "078915591", "cardNumber": "", "notes": "" }, { "id": "csv_404", "firstName": "Sultana", "lastName": "Lazova", "phone": "073858230", "cardNumber": "", "notes": "" }, { "id": "csv_405", "firstName": "Darko", "lastName": "Denkov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_406", "firstName": "Bojana", "lastName": "Teretanska", "phone": "078698516", "cardNumber": "", "notes": "" }, { "id": "csv_407", "firstName": "Viktorija", "lastName": "Rojdeva", "phone": "078235600", "cardNumber": "", "notes": "" }, { "id": "csv_408", "firstName": "Daniel", "lastName": "Bogeski", "phone": "075680091", "cardNumber": "", "notes": "" }, { "id": "csv_409", "firstName": "Koce", "lastName": "Grozdovski", "phone": "075415464", "cardNumber": "", "notes": "" }, { "id": "csv_410", "firstName": "Emil", "lastName": "Emilov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_411", "firstName": "Tanja", "lastName": "Angelova", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_412", "firstName": "Todor", "lastName": "Manev", "phone": "078854050", "cardNumber": "", "notes": "" }, { "id": "csv_413", "firstName": "Zarko", "lastName": "Mladenovski", "phone": "078456263", "cardNumber": "", "notes": "" }, { "id": "csv_414", "firstName": "Snezana", "lastName": "Trajcevska", "phone": "072246713", "cardNumber": "", "notes": "" }, { "id": "csv_415", "firstName": "Teona", "lastName": "Dimkova", "phone": "072244861", "cardNumber": "", "notes": "" }, { "id": "csv_416", "firstName": "Blagica", "lastName": "Tasova", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_417", "firstName": "Borce", "lastName": "secaco", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_418", "firstName": "Tane", "lastName": "Petrevski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_419", "firstName": "Orce", "lastName": "Arsov", "phone": "077940947", "cardNumber": "", "notes": "" }, { "id": "csv_420", "firstName": "Sinisa", "lastName": "Petrovski", "phone": "070298208", "cardNumber": "", "notes": "" }, { "id": "csv_421", "firstName": "Tanja", "lastName": "Krstevska", "phone": "075386460", "cardNumber": "", "notes": "" }, { "id": "csv_422", "firstName": "Ivan", "lastName": "Jovcev", "phone": "070686906", "cardNumber": "", "notes": "" }, { "id": "csv_423", "firstName": "Ljupco", "lastName": "Petrov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_424", "firstName": "Blagoj", "lastName": "Gocovski", "phone": "070356339", "cardNumber": "", "notes": "" }, { "id": "csv_425", "firstName": "Mario", "lastName": "Srcev", "phone": "078401499", "cardNumber": "", "notes": "" }, { "id": "csv_426", "firstName": "Goce", "lastName": "Jovanov", "phone": "078273877", "cardNumber": "", "notes": "" }, { "id": "csv_427", "firstName": "Slavko", "lastName": "Gorgiev", "phone": "071539059", "cardNumber": "", "notes": "" }, { "id": "csv_428", "firstName": "Sara", "lastName": "Ilievska", "phone": "078925987", "cardNumber": "", "notes": "" }, { "id": "csv_429", "firstName": "Filip", "lastName": "Jordanov", "phone": "079254197", "cardNumber": "", "notes": "" }, { "id": "csv_430", "firstName": "Magdalena", "lastName": "Davitkova", "phone": "070345940", "cardNumber": "", "notes": "" }, { "id": "csv_431", "firstName": "Zoran", "lastName": "smilenski", "phone": "071506473", "cardNumber": "", "notes": "" }, { "id": "csv_432", "firstName": "David", "lastName": "Tasevski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_433", "firstName": "Ivo", "lastName": "Ivanovski", "phone": "359886850375", "cardNumber": "", "notes": "" }, { "id": "csv_434", "firstName": "Tanja", "lastName": "Temelkova", "phone": "078615818", "cardNumber": "", "notes": "" }, { "id": "csv_435", "firstName": "Darko", "lastName": "Nadonovski", "phone": "078221933", "cardNumber": "", "notes": "" }, { "id": "csv_436", "firstName": "Angel", "lastName": "Dimitrovski", "phone": "078512700", "cardNumber": "", "notes": "" }, { "id": "csv_437", "firstName": "Cvetan", "lastName": "Nikolovski", "phone": "078661899", "cardNumber": "", "notes": "" }, { "id": "csv_438", "firstName": "Stole", "lastName": "Velkov", "phone": "078420757", "cardNumber": "", "notes": "" }, { "id": "csv_439", "firstName": "Goce", "lastName": "Gosev", "phone": "076713626", "cardNumber": "", "notes": "" }, { "id": "csv_440", "firstName": "Mila", "lastName": "Blazevska", "phone": "070390721", "cardNumber": "", "notes": "" }, { "id": "csv_441", "firstName": "Gabriel", "lastName": "Manevski", "phone": "071602602", "cardNumber": "", "notes": "" }, { "id": "csv_442", "firstName": "Dejan", "lastName": "Ivanovski", "phone": "071217987", "cardNumber": "", "notes": "" }, { "id": "csv_443", "firstName": "Nikola", "lastName": "Mitrovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_444", "firstName": "Biljana", "lastName": "Ivanovska", "phone": "075292121", "cardNumber": "", "notes": "" }, { "id": "csv_445", "firstName": "Filip", "lastName": "Nikodinovski", "phone": "078226083", "cardNumber": "", "notes": "" }, { "id": "csv_446", "firstName": "Riste", "lastName": "liev", "phone": "078912020", "cardNumber": "", "notes": "" }, { "id": "csv_447", "firstName": "Ali", "lastName": "Ibraimov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_448", "firstName": "Marjana", "lastName": "Draganova", "phone": "077656667", "cardNumber": "", "notes": "" }, { "id": "csv_449", "firstName": "Kalina", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_450", "firstName": "Zoran", "lastName": "Atanasovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_451", "firstName": "Miki", "lastName": "Klimper", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_452", "firstName": "Aleksandra", "lastName": "Sandeva", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_453", "firstName": "Uros", "lastName": "Duman", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_454", "firstName": "Vasil", "lastName": "Calev", "phone": "075296943", "cardNumber": "", "notes": "" }, { "id": "csv_455", "firstName": "Biljana", "lastName": "Ivanovska", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_456", "firstName": "Kristijan", "lastName": "Miljanovski", "phone": "075481721", "cardNumber": "", "notes": "" }, { "id": "csv_457", "firstName": "Veles", "lastName": "Angela", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_458", "firstName": "Veles", "lastName": "Teodor Nastovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_459", "firstName": "Veles", "lastName": "Bojana Naceva", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_460", "firstName": "Veles", "lastName": "David Panzov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_461", "firstName": "Veles", "lastName": "Gorjan Kostovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_462", "firstName": "Veles", "lastName": "Zoran Zafirov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_463", "firstName": "Veles", "lastName": "Zoran Panov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_464", "firstName": "Tamara", "lastName": "Jovanova", "phone": "077972020", "cardNumber": "", "notes": "" }, { "id": "csv_465", "firstName": "Marjan", "lastName": "Stojancevski", "phone": "075361400", "cardNumber": "", "notes": "" }, { "id": "csv_466", "firstName": "Angel", "lastName": "Mitev", "phone": "071249979", "cardNumber": "", "notes": "" }, { "id": "csv_467", "firstName": "Marko", "lastName": "Matjanovski", "phone": "070829005", "cardNumber": "", "notes": "" }, { "id": "csv_468", "firstName": "Bobi", "lastName": "Jovanovski", "phone": "078569130", "cardNumber": "", "notes": "" }, { "id": "csv_469", "firstName": "Slavce", "lastName": "Andovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_470", "firstName": "Martin", "lastName": "Pesovski", "phone": "077606454", "cardNumber": "", "notes": "" }, { "id": "csv_471", "firstName": "Ilija", "lastName": "Prodanovski", "phone": "070312713", "cardNumber": "", "notes": "" }, { "id": "csv_472", "firstName": "Viktor", "lastName": "Dimitrovski", "phone": "070349051", "cardNumber": "", "notes": "" }, { "id": "csv_473", "firstName": "Mirce", "lastName": "Enimitev", "phone": "075468253", "cardNumber": "", "notes": "" }, { "id": "csv_474", "firstName": "Aljara", "lastName": "", "phone": "077824882", "cardNumber": "", "notes": "" }, { "id": "csv_475", "firstName": "Darko", "lastName": "Madzovski", "phone": "070400750", "cardNumber": "", "notes": "" }, { "id": "csv_476", "firstName": "Marjana", "lastName": "Draganovska", "phone": "077656667", "cardNumber": "", "notes": "" }, { "id": "csv_477", "firstName": "Mirjana", "lastName": "Cvetkovik", "phone": "077622524", "cardNumber": "", "notes": "" }, { "id": "csv_478", "firstName": "Saso", "lastName": "Mladenovski", "phone": "070541761", "cardNumber": "", "notes": "" }, { "id": "csv_479", "firstName": "Marija", "lastName": "Krstik", "phone": "078908239", "cardNumber": "", "notes": "" }, { "id": "csv_480", "firstName": "Jovan", "lastName": "Tufekciev", "phone": "078943919", "cardNumber": "", "notes": "" }, { "id": "csv_481", "firstName": "Lazar", "lastName": "Kocev", "phone": "075875150", "cardNumber": "", "notes": "" }, { "id": "csv_482", "firstName": "Dimce", "lastName": "Kuzmanov", "phone": "075397899", "cardNumber": "", "notes": "" }, { "id": "csv_483", "firstName": "Slobodan", "lastName": "Nicevski", "phone": "075436883", "cardNumber": "", "notes": "" }, { "id": "csv_484", "firstName": "Zoran", "lastName": "Radevski", "phone": "078459917", "cardNumber": "", "notes": "" }, { "id": "csv_485", "firstName": "Saso", "lastName": "Arsov", "phone": "078223847", "cardNumber": "", "notes": "" }, { "id": "csv_486", "firstName": "Aleksandar", "lastName": "Pejkovski", "phone": "076423950", "cardNumber": "", "notes": "" }, { "id": "csv_487", "firstName": "Vladimir", "lastName": "Nedelkovic", "phone": "070333136", "cardNumber": "", "notes": "" }, { "id": "csv_488", "firstName": "Jovan", "lastName": "Nikolovski", "phone": "077530604", "cardNumber": "", "notes": "" }, { "id": "csv_489", "firstName": "Dejan", "lastName": "Stojanovski", "phone": "078644898", "cardNumber": "", "notes": "" }, { "id": "csv_490", "firstName": "Saso", "lastName": "Dimkovski", "phone": "070594015", "cardNumber": "", "notes": "" }, { "id": "csv_491", "firstName": "Viktor", "lastName": "Micevski", "phone": "077835068", "cardNumber": "", "notes": "" }, { "id": "csv_492", "firstName": "Miroslav", "lastName": "Aleksovski", "phone": "070721948", "cardNumber": "", "notes": "" }, { "id": "csv_493", "firstName": "Nenad", "lastName": "Nikolovski", "phone": "070381387", "cardNumber": "", "notes": "" }, { "id": "csv_494", "firstName": "Evgenija", "lastName": "Ilievska", "phone": "075327707", "cardNumber": "", "notes": "" }, { "id": "csv_495", "firstName": "Irena", "lastName": "Ivanova", "phone": "077554666", "cardNumber": "", "notes": "" }, { "id": "csv_496", "firstName": "Pance", "lastName": "Sokovski", "phone": "076454212", "cardNumber": "", "notes": "" }, { "id": "csv_497", "firstName": "Aden", "lastName": "", "phone": "071810283", "cardNumber": "", "notes": "" }, { "id": "csv_498", "firstName": "Boban", "lastName": "Kijajovski", "phone": "078222425", "cardNumber": "", "notes": "" }, { "id": "csv_499", "firstName": "Anita", "lastName": "", "phone": "070363424", "cardNumber": "", "notes": "" }, { "id": "csv_500", "firstName": "Kosta", "lastName": "Dimcevski", "phone": "075474059", "cardNumber": "", "notes": "" }, { "id": "csv_501", "firstName": "Kristina", "lastName": "Josigovska", "phone": "070805468", "cardNumber": "", "notes": "" }, { "id": "csv_502", "firstName": "Risto", "lastName": "Binovski", "phone": "078657568", "cardNumber": "", "notes": "" }, { "id": "csv_503", "firstName": "Nikola", "lastName": "Georgievski", "phone": "075391967", "cardNumber": "", "notes": "" }, { "id": "csv_504", "firstName": "Biljana", "lastName": "Trajkovska", "phone": "078325358", "cardNumber": "", "notes": "" }, { "id": "csv_505", "firstName": "David", "lastName": "Berkov", "phone": "078217226", "cardNumber": "", "notes": "" }, { "id": "csv_506", "firstName": "Ankica", "lastName": "Vojnevska", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_507", "firstName": "Ljube", "lastName": "Kamcev", "phone": "070820449", "cardNumber": "", "notes": "" }, { "id": "csv_508", "firstName": "Cvetko", "lastName": "Trajkovski", "phone": "075304881", "cardNumber": "", "notes": "" }, { "id": "csv_509", "firstName": "Tose", "lastName": "", "phone": "075945050", "cardNumber": "", "notes": "" }, { "id": "csv_510", "firstName": "Emil", "lastName": "Velickovski", "phone": "077666887", "cardNumber": "", "notes": "" }, { "id": "csv_511", "firstName": "Goran", "lastName": "Todosiev", "phone": "071619763", "cardNumber": "", "notes": "" }, { "id": "csv_512", "firstName": "Kate", "lastName": "Janusevska", "phone": "078326991", "cardNumber": "", "notes": "" }, { "id": "csv_513", "firstName": "Ana", "lastName": "", "phone": "071210625", "cardNumber": "", "notes": "" }, { "id": "csv_514", "firstName": "Zoran", "lastName": "Radojkov", "phone": "078302437", "cardNumber": "", "notes": "" }, { "id": "csv_515", "firstName": "Dime", "lastName": "", "phone": "077898842", "cardNumber": "", "notes": "" }, { "id": "csv_516", "firstName": "Nela", "lastName": "Trajanovska", "phone": "078477617", "cardNumber": "", "notes": "" }, { "id": "csv_517", "firstName": "Ivica", "lastName": "Ilievski", "phone": "071490495", "cardNumber": "", "notes": "" }, { "id": "csv_518", "firstName": "Zlatko", "lastName": "Stojanovski", "phone": "075492598", "cardNumber": "", "notes": "" }, { "id": "csv_519", "firstName": "Goran", "lastName": "Prsevski", "phone": "076273743", "cardNumber": "", "notes": "" }, { "id": "csv_520", "firstName": "Biljana", "lastName": "Mitic", "phone": "075724666", "cardNumber": "", "notes": "" }, { "id": "csv_521", "firstName": "Ivan", "lastName": "Zafirov", "phone": "078497121", "cardNumber": "", "notes": "" }, { "id": "csv_522", "firstName": "Zoki", "lastName": "Kacak", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_523", "firstName": "Zarko", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_524", "firstName": "Andrej", "lastName": "Kocev", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_525", "firstName": "Martina", "lastName": "Stojkova", "phone": "077636176", "cardNumber": "", "notes": "" }, { "id": "csv_526", "firstName": "Jelica", "lastName": "Karakasova", "phone": "076575732", "cardNumber": "", "notes": "" }, { "id": "csv_527", "firstName": "Vera", "lastName": "Levterov", "phone": "073795140", "cardNumber": "", "notes": "" }, { "id": "csv_528", "firstName": "Dusko", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_529", "firstName": "Mise", "lastName": "Todorov", "phone": "077524013", "cardNumber": "", "notes": "" }, { "id": "csv_530", "firstName": "Ljube", "lastName": "Petrov", "phone": "076490019", "cardNumber": "", "notes": "" }, { "id": "csv_531", "firstName": "Jakov", "lastName": "Mladenov", "phone": "070966162", "cardNumber": "", "notes": "" }, { "id": "csv_532", "firstName": "Daniel", "lastName": "Spasovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_533", "firstName": "Boban", "lastName": "Kiievski", "phone": "078296933", "cardNumber": "", "notes": "" }, { "id": "csv_534", "firstName": "Aleksandar", "lastName": "Lazarov", "phone": "071428099", "cardNumber": "", "notes": "" }, { "id": "csv_535", "firstName": "Macka", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_536", "firstName": "Martin", "lastName": "Pesev", "phone": "078667597", "cardNumber": "", "notes": "" }, { "id": "csv_537", "firstName": "Daniel", "lastName": "Jovancevski", "phone": "071377672", "cardNumber": "", "notes": "" }, { "id": "csv_538", "firstName": "Blagoj", "lastName": "Jancev", "phone": "075379383", "cardNumber": "", "notes": "" }, { "id": "csv_539", "firstName": "Lana", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_540", "firstName": "Mvr", "lastName": "Marko", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_541", "firstName": "Marin", "lastName": "Mvr", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_542", "firstName": "Nina", "lastName": "Ivanov Mvr", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_543", "firstName": "Sara", "lastName": "Stojkovska", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_544", "firstName": "Denicia", "lastName": "Velkov MvR", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_545", "firstName": "Jana", "lastName": "Timonvska Mvr", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_546", "firstName": "Nikola", "lastName": "Mitev Mvr", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_547", "firstName": "Svetlana", "lastName": "Petkovic", "phone": "071241766", "cardNumber": "", "notes": "" }, { "id": "csv_548", "firstName": "Nina", "lastName": "Nanova", "phone": "075366666", "cardNumber": "", "notes": "" }, { "id": "csv_549", "firstName": "Mario", "lastName": "Vinica", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_550", "firstName": "Darko", "lastName": "Gosevski", "phone": "078647441", "cardNumber": "", "notes": "" }, { "id": "csv_551", "firstName": "Nenad", "lastName": "Simonovski", "phone": "071263285", "cardNumber": "", "notes": "" }, { "id": "csv_552", "firstName": "Stefan", "lastName": "Cvetanovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_553", "firstName": "Kristina", "lastName": "Koceva", "phone": "078388137", "cardNumber": "", "notes": "" }, { "id": "csv_554", "firstName": "Salevski", "lastName": "", "phone": "075235182", "cardNumber": "", "notes": "" }, { "id": "csv_555", "firstName": "Vlatko", "lastName": "uzinka", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_556", "firstName": "Svetle", "lastName": "Sazdovska", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_557", "firstName": "Angel", "lastName": "Jakimovski", "phone": "075452650", "cardNumber": "", "notes": "" }, { "id": "csv_558", "firstName": "Borjan", "lastName": "Milcevski", "phone": "078358345", "cardNumber": "", "notes": "" }, { "id": "csv_559", "firstName": "Emil", "lastName": "Jovcevski", "phone": "070408318", "cardNumber": "", "notes": "" }, { "id": "csv_560", "firstName": "Melani", "lastName": "Stojanova", "phone": "075565503", "cardNumber": "", "notes": "" }, { "id": "csv_561", "firstName": "Aleksandar", "lastName": "Avramovski", "phone": "071273090", "cardNumber": "", "notes": "" }, { "id": "csv_562", "firstName": "Robert", "lastName": "Mitevski", "phone": "075469700", "cardNumber": "", "notes": "" }, { "id": "csv_563", "firstName": "Angelce", "lastName": "Lazarevski", "phone": "072233314", "cardNumber": "", "notes": "" }, { "id": "csv_564", "firstName": "Tomce", "lastName": "Gosev", "phone": "077595921", "cardNumber": "", "notes": "" }, { "id": "csv_565", "firstName": "Gordana", "lastName": "Stankovska", "phone": "077482982", "cardNumber": "", "notes": "" }, { "id": "csv_566", "firstName": "Damjan", "lastName": "Antov", "phone": "079293788", "cardNumber": "", "notes": "" }, { "id": "csv_567", "firstName": "Marija", "lastName": "Lazarevska", "phone": "072233314", "cardNumber": "", "notes": "" }, { "id": "csv_568", "firstName": "Dimitar", "lastName": "Vila Ristov", "phone": "070231774", "cardNumber": "", "notes": "" }, { "id": "csv_569", "firstName": "Sanela", "lastName": "Gorgieva", "phone": "078454943", "cardNumber": "", "notes": "" }, { "id": "csv_570", "firstName": "Bojana", "lastName": "Mitevska", "phone": "077997637", "cardNumber": "", "notes": "" }, { "id": "csv_571", "firstName": "Filip", "lastName": "Dimitrievski", "phone": "077755500", "cardNumber": "", "notes": "" }, { "id": "csv_572", "firstName": "Svetle", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_573", "firstName": "Hristijan", "lastName": "Simonov", "phone": "078203547", "cardNumber": "", "notes": "" }, { "id": "csv_574", "firstName": "Viktorija", "lastName": "Dojcinovska", "phone": "071230450", "cardNumber": "", "notes": "" }, { "id": "csv_575", "firstName": "Jana", "lastName": "Icevska", "phone": "071490074", "cardNumber": "", "notes": "" }, { "id": "csv_576", "firstName": "Viktorija", "lastName": "Andonova", "phone": "076441699", "cardNumber": "", "notes": "" }, { "id": "csv_577", "firstName": "Maksim", "lastName": "Ristovski", "phone": "075761008", "cardNumber": "", "notes": "" }, { "id": "csv_578", "firstName": "Mirjanco", "lastName": "Serafimovski", "phone": "071744131", "cardNumber": "", "notes": "" }, { "id": "csv_579", "firstName": "Stefi", "lastName": "", "phone": "078944001", "cardNumber": "", "notes": "" }, { "id": "csv_580", "firstName": "Kosta", "lastName": "Angelkovski", "phone": "078344155", "cardNumber": "", "notes": "" }, { "id": "csv_581", "firstName": "Marija", "lastName": "Penov", "phone": "070437153", "cardNumber": "", "notes": "" }, { "id": "csv_582", "firstName": "Krste", "lastName": "Angelov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_583", "firstName": "Mite", "lastName": "Gorgiev", "phone": "070715865", "cardNumber": "", "notes": "" }, { "id": "csv_584", "firstName": "Igor", "lastName": "Zafirovski", "phone": "070466451", "cardNumber": "", "notes": "" }, { "id": "csv_585", "firstName": "Dejan", "lastName": "Denkovski", "phone": "070253835", "cardNumber": "", "notes": "" }, { "id": "csv_586", "firstName": "Bojan", "lastName": "Avramovski", "phone": "070245585", "cardNumber": "", "notes": "" }, { "id": "csv_587", "firstName": "Dimitar", "lastName": "Hristov", "phone": "077902223", "cardNumber": "", "notes": "" }, { "id": "csv_588", "firstName": "Simona", "lastName": "Stojcevska", "phone": "076231407", "cardNumber": "", "notes": "" }, { "id": "csv_589", "firstName": "Ljupco", "lastName": "Sofraniesvki", "phone": "077615598", "cardNumber": "", "notes": "" }, { "id": "csv_590", "firstName": "Marjan", "lastName": "Jovanovski", "phone": "078219771", "cardNumber": "", "notes": "" }, { "id": "csv_591", "firstName": "Vesna", "lastName": "Zezova", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_592", "firstName": "Blagojco", "lastName": "Dimitrovski", "phone": "070219063", "cardNumber": "", "notes": "" }, { "id": "csv_593", "firstName": "Dimitri", "lastName": "mvr", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_594", "firstName": "Marko", "lastName": "Kostov", "phone": "072247360", "cardNumber": "", "notes": "" }, { "id": "csv_595", "firstName": "Anita", "lastName": "Dimitrova", "phone": "071812085", "cardNumber": "", "notes": "" }, { "id": "csv_596", "firstName": "Vladimir", "lastName": "Blazevski", "phone": "070269707", "cardNumber": "", "notes": "" }, { "id": "csv_597", "firstName": "Goce", "lastName": "Sokolov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_598", "firstName": "Aleksandar", "lastName": "Miladinov", "phone": "078447686", "cardNumber": "", "notes": "" }, { "id": "csv_599", "firstName": "Boris", "lastName": "Takovski", "phone": "072249472", "cardNumber": "", "notes": "" }, { "id": "csv_600", "firstName": "Tea", "lastName": "", "phone": "071351238", "cardNumber": "", "notes": "" }, { "id": "csv_601", "firstName": "Vlatko", "lastName": "Arsovski", "phone": "071844500", "cardNumber": "", "notes": "" }, { "id": "csv_602", "firstName": "Kalin", "lastName": "Vidoevski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_603", "firstName": "Darija", "lastName": "Jovanova", "phone": "070397420", "cardNumber": "", "notes": "" }, { "id": "csv_604", "firstName": "Ana", "lastName": "Vukarova", "phone": "077392063", "cardNumber": "", "notes": "" }, { "id": "csv_605", "firstName": "Elena", "lastName": "Karapiliev", "phone": "077704186", "cardNumber": "", "notes": "" }, { "id": "csv_606", "firstName": "Natasa", "lastName": "Spasovska", "phone": "070256569", "cardNumber": "", "notes": "" }, { "id": "csv_607", "firstName": "Neda", "lastName": "Jovanovska Krstevska", "phone": "070308281", "cardNumber": "", "notes": "" }, { "id": "csv_608", "firstName": "Tamara", "lastName": "Velinovska", "phone": "070721548", "cardNumber": "", "notes": "" }, { "id": "csv_609", "firstName": "Draganco", "lastName": "Stojcevski", "phone": "077911399", "cardNumber": "", "notes": "" }, { "id": "csv_610", "firstName": "Tale", "lastName": "Dimov", "phone": "078746508", "cardNumber": "", "notes": "" }, { "id": "csv_611", "firstName": "Toso", "lastName": "Vinica", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_612", "firstName": "Katerina", "lastName": "Rustekova", "phone": "075414161", "cardNumber": "", "notes": "" }, { "id": "csv_613", "firstName": "Sara", "lastName": "Simova", "phone": "078596307", "cardNumber": "", "notes": "" }, { "id": "csv_614", "firstName": "Nenad", "lastName": "", "phone": "078298855", "cardNumber": "", "notes": "" }, { "id": "csv_615", "firstName": "Mehad", "lastName": "Semini", "phone": "077804803", "cardNumber": "", "notes": "" }, { "id": "csv_616", "firstName": "Antonio", "lastName": "Antoniev", "phone": "070477767", "cardNumber": "", "notes": "" }, { "id": "csv_617", "firstName": "Baze", "lastName": "i Jovana", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_618", "firstName": "Borjan", "lastName": "Jovanovski", "phone": "070397420", "cardNumber": "", "notes": "" }, { "id": "csv_619", "firstName": "Pero", "lastName": "Dackinov", "phone": "078361700", "cardNumber": "", "notes": "" }, { "id": "csv_620", "firstName": "Sasko", "lastName": "Petrovski", "phone": "0716663118", "cardNumber": "", "notes": "" }, { "id": "csv_621", "firstName": "Ilija", "lastName": "Ristov", "phone": "070451013", "cardNumber": "", "notes": "" }, { "id": "csv_622", "firstName": "Aleksandar", "lastName": "Ilkov", "phone": "078818053", "cardNumber": "", "notes": "" }, { "id": "csv_623", "firstName": "Ivan", "lastName": "Donev", "phone": "075542971", "cardNumber": "", "notes": "" }, { "id": "csv_624", "firstName": "Lencka", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_625", "firstName": "Bobi", "lastName": "", "phone": "077842968", "cardNumber": "", "notes": "" }, { "id": "csv_626", "firstName": "Ivan", "lastName": "Naskovski", "phone": "075422031", "cardNumber": "", "notes": "" }, { "id": "csv_627", "firstName": "Saso", "lastName": "Kostevski", "phone": "073825852", "cardNumber": "", "notes": "" }, { "id": "csv_628", "firstName": "Darko", "lastName": "Dimov", "phone": "077895777", "cardNumber": "", "notes": "" }, { "id": "csv_629", "firstName": "Vojkan", "lastName": "Kocevski", "phone": "071285228", "cardNumber": "", "notes": "" }, { "id": "csv_630", "firstName": "Sanja", "lastName": "Milcevska", "phone": "077557767", "cardNumber": "", "notes": "" }, { "id": "csv_631", "firstName": "Bisera", "lastName": "Dimkovska", "phone": "070815302", "cardNumber": "", "notes": "" }, { "id": "csv_632", "firstName": "Simona", "lastName": "Janevska", "phone": "078479181", "cardNumber": "", "notes": "" }, { "id": "csv_633", "firstName": "Sharo", "lastName": "zletovo", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_634", "firstName": "Mile", "lastName": "Matkov", "phone": "078308125", "cardNumber": "", "notes": "" }, { "id": "csv_635", "firstName": "Donce", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_636", "firstName": "Dejan", "lastName": "Veljanovski", "phone": "078251275", "cardNumber": "", "notes": "" }, { "id": "csv_637", "firstName": "Jovan", "lastName": "Adziovski", "phone": "072211088", "cardNumber": "", "notes": "" }, { "id": "csv_638", "firstName": "Ivan", "lastName": "Mihajlovski", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_639", "firstName": "Branislav", "lastName": "Gerasov", "phone": "074204408", "cardNumber": "", "notes": "" }, { "id": "csv_640", "firstName": "Goce", "lastName": "Eftimov", "phone": "078322150", "cardNumber": "", "notes": "" }, { "id": "csv_641", "firstName": "Aleksandar", "lastName": "Kuzmanovski", "phone": "070474858", "cardNumber": "", "notes": "" }, { "id": "csv_642", "firstName": "Sinisa", "lastName": "Stefanovic", "phone": "071353966", "cardNumber": "", "notes": "" }, { "id": "csv_643", "firstName": "Milica", "lastName": "Jankovik", "phone": "076500449", "cardNumber": "", "notes": "" }, { "id": "csv_644", "firstName": "Marijan", "lastName": "Krstev", "phone": "078223352", "cardNumber": "", "notes": "" }, { "id": "csv_645", "firstName": "Zoran", "lastName": "Kuzmanovski", "phone": "078454810", "cardNumber": "", "notes": "" }, { "id": "csv_646", "firstName": "Evas", "lastName": "Sulijman", "phone": "078428058", "cardNumber": "", "notes": "" }, { "id": "csv_647", "firstName": "Senes", "lastName": "Memed", "phone": "075511926", "cardNumber": "", "notes": "" }, { "id": "csv_648", "firstName": "Ljupce", "lastName": "Stoimenov", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_649", "firstName": "Darko", "lastName": "Velinovski", "phone": "078431232", "cardNumber": "", "notes": "" }, { "id": "csv_650", "firstName": "Tino", "lastName": "- sojic", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_651", "firstName": "ski", "lastName": "nadja", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_652", "firstName": "Dragan", "lastName": "Antovski", "phone": "078533950", "cardNumber": "", "notes": "" }, { "id": "csv_653", "firstName": "Deni", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_654", "firstName": "Milkica", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_655", "firstName": "Filip", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_656", "firstName": "Misko", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_657", "firstName": "Zivka", "lastName": "Efremova", "phone": "075337817", "cardNumber": "", "notes": "" }, { "id": "csv_658", "firstName": "Teodosij", "lastName": "", "phone": "077709078", "cardNumber": "", "notes": "" }, { "id": "csv_659", "firstName": "Aco", "lastName": "Nikolovski", "phone": "072212511", "cardNumber": "", "notes": "" }, { "id": "csv_660", "firstName": "Simona", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_661", "firstName": "Dimitar", "lastName": "Dimkovski", "phone": "078304676", "cardNumber": "", "notes": "" }, { "id": "csv_662", "firstName": "Kalina", "lastName": "Nikolovska", "phone": "071461287", "cardNumber": "", "notes": "" }, { "id": "csv_663", "firstName": "Tale", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_664", "firstName": "Vasko", "lastName": "Pilicev", "phone": "070615566", "cardNumber": "", "notes": "" }, { "id": "csv_665", "firstName": "Maja", "lastName": "Spasovska", "phone": "078211034", "cardNumber": "", "notes": "" }, { "id": "csv_666", "firstName": "Martin", "lastName": "Mladenovski", "phone": "070294542", "cardNumber": "", "notes": "" }, { "id": "csv_667", "firstName": "Slagana", "lastName": "Atanasovska", "phone": "078339085", "cardNumber": "", "notes": "" }, { "id": "csv_668", "firstName": "Vanco", "lastName": "Jovanovski", "phone": "078218850", "cardNumber": "", "notes": "" }, { "id": "csv_669", "firstName": "Branislav", "lastName": "", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_670", "firstName": "Martin", "lastName": "Dusanov", "phone": "078313217", "cardNumber": "", "notes": "" }, { "id": "csv_671", "firstName": "Mile", "lastName": "tref", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_672", "firstName": "Marija", "lastName": "Doneva", "phone": "070310131", "cardNumber": "", "notes": "" }, { "id": "csv_673", "firstName": "Sinisa", "lastName": "Bozinovski", "phone": "071219745", "cardNumber": "", "notes": "" }, { "id": "csv_674", "firstName": "LJupce", "lastName": "", "phone": "075372845", "cardNumber": "", "notes": "" }, { "id": "csv_675", "firstName": "Gorgi", "lastName": "Pendov", "phone": "078505083", "cardNumber": "", "notes": "" }, { "id": "csv_676", "firstName": "Goce", "lastName": "advokat", "phone": "", "cardNumber": "", "notes": "" }, { "id": "csv_677", "firstName": "Nada", "lastName": "Nikic", "phone": "078326528", "cardNumber": "", "notes": "" }, { "id": "csv_678", "firstName": "Jovan", "lastName": "Stojanov", "phone": "077590288", "cardNumber": "", "notes": "" }, { "id": "csv_679", "firstName": "Adrijana", "lastName": "Spasovska", "phone": "070271380", "cardNumber": "", "notes": "" }, { "id": "csv_680", "firstName": "Ivan", "lastName": "Pavlov", "phone": "070487196", "cardNumber": "", "notes": "" }, { "id": "csv_681", "firstName": "Boban", "lastName": "Georgiev", "phone": "078212", "cardNumber": "", "notes": "" }];

async function initApp() {
  await loadFromStorage();
  if (!db.isInitialized && db.equipment.length === 0 && db.clients.length === 0 && (!db.rentals || db.rentals.length === 0)) {
    seedInitialStock();
    db.isInitialized = true;
    await saveToStorage();
  }

  // Automatically import CSV clients on first load into database
  if (!db.collectedCsvClientsImported) {
    if (!Array.isArray(db.clients)) db.clients = [];
    const existingKeys = new Set(
      db.clients.map(c => ((c.firstName || '') + ' ' + (c.lastName || '') + '|' + (c.phone || '')).toLowerCase().trim())
    );
    COLLECTED_CSV_CLIENTS.forEach(sc => {
      const key = ((sc.firstName || '') + ' ' + (sc.lastName || '') + '|' + (sc.phone || '')).toLowerCase().trim();
      if (!existingKeys.has(key)) {
        db.clients.push({
          id: sc.id,
          firstName: sc.firstName,
          lastName: sc.lastName,
          phone: sc.phone,
          cardNumber: '',
          notes: '',
          createdAt: Date.now()
        });
        existingKeys.add(key);
      }
    });
    db.collectedCsvClientsImported = true;
    await saveToStorage();
  }

  // Ensure currency is set to Macedonian Denar (MKD) and all category prices exist
  if (!db.settings) db.settings = {};
  if (!db.settings.prices) db.settings.prices = {};
  let settingsChanged = false;
  for (const [k, defPrice] of Object.entries(DEFAULT_PRICES)) {
    if (db.settings.prices[k] === undefined || db.settings.prices[k] === null) {
      db.settings.prices[k] = defPrice;
      settingsChanged = true;
    }
  }
  if (!db.settings.closingTime) {
    db.settings.closingTime = '17:00';
    settingsChanged = true;
  }
  if (db.settings.currency !== 'MKD') {
    db.settings.currency = 'MKD';
    if (db.settings.prices.skis === 1.0 || db.settings.prices.skis === 1) {
      db.settings.prices = { ...DEFAULT_PRICES };
    }
    settingsChanged = true;
  }

  // Migrate legacy coded equipment items into plain per-category piece counts
  let migratedEq = false;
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
    migratedEq = true;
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
        migratedEq = true;
      }
    }
  }

  if (settingsChanged || migratedEq) {
    await saveToStorage();
  }

  await setupTheme();
  setupCategoryChips();
  setupSettingsPrices();
  renderDashboard();
  if (!liveCounterInterval) {
    liveCounterInterval = setInterval(updateLiveCounters, 1000);
  }
}

async function saveToStorage(notifySuccess = false, successMsg = '') {
  try {
    const data = JSON.parse(JSON.stringify(db));
    const ok = await idbSet(STORAGE_KEY, data);
    if (ok === false) {
      return false;
    }
    if (notifySuccess && successMsg) {
      showToast(successMsg, 'success');
    }
    return true;
  } catch (e) {
    console.error('Error saving to server:', e);
    showToast('Грешка при зачувување на податоците: ' + (e.message || e), 'error');
    return false;
  }
}

async function loadFromStorage() {
  try {
    let data = await idbGet(STORAGE_KEY);
    if (!data) {
      try {
        const ls = localStorage.getItem(STORAGE_KEY);
        if (ls) {
          data = JSON.parse(ls);
          if (data) {
            await idbSet(STORAGE_KEY, data);
            localStorage.removeItem(STORAGE_KEY);
          }
        }
      } catch (_) { }
    }
    if (data) {
      const defaultSettings = db.settings || {};
      const defaultPrices = defaultSettings.prices || { skis: 300, board: 300, sled: 200, poles: 100, boots: 200, helmet: 150, goggles: 100, gloves: 100 };
      db = { ...db, ...data };
      db.clients = Array.isArray(db.clients) ? db.clients : [];
      db.equipment = Array.isArray(db.equipment) ? db.equipment : [];
      db.rentals = Array.isArray(db.rentals) ? db.rentals : [];
      db.settings = {
        ...defaultSettings,
        ...(data.settings || {}),
        prices: {
          ...defaultPrices,
          ...((data.settings && data.settings.prices) || {})
        }
      };
    }
  } catch (e) {
    console.error('Error loading from server:', e);
    showToast('Грешка при вчитување на податоците од серверот: ' + (e.message || e), 'error');
  }
}

function getCurrencySymbol() {
  return db.settings.currency === 'MKD' ? ' ден.' : ' €';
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

  if (viewName === 'dashboard') renderDashboard();
  if (viewName === 'rentals') renderRentalsTable();
  if (viewName === 'equipment') renderEquipmentTable();
  if (viewName === 'clients') renderClientsTable();
  if (viewName === 'payments') {
    if (currentPaymentsTab === 'list') renderPaymentsTable();
    else generateReport();
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function setupTheme() {
  document.body.setAttribute('data-theme', 'light');
}

function seedInitialStock() {
  db.isInitialized = true;
  db.collectedCsvClientsImported = true;
  db.clients = [
    { id: 'c1', firstName: 'Александар', lastName: 'Петров', phone: '070123456', cardNumber: '', notes: '', createdAt: Date.now() - 86400000 },
    { id: 'c2', firstName: 'Марија', lastName: 'Иванова', phone: '071987654', cardNumber: '', notes: '', createdAt: Date.now() - 43200000 },
    ...COLLECTED_CSV_CLIENTS.map(sc => ({
      id: sc.id,
      firstName: sc.firstName,
      lastName: sc.lastName,
      phone: sc.phone,
      cardNumber: '',
      notes: '',
      createdAt: Date.now()
    }))
  ];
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

  const startTime = Date.now() - 7200000;
  const expectedTime = new Date();
  expectedTime.setHours(17, 0, 0, 0);

  db.rentals = [
    {
      id: 'r_1001',
      rentalNumber: 1001,
      clientId: 'c1',
      clientSnapshot: { firstName: 'Александар', lastName: 'Петров', phone: '070123456', cardNumber: '' },
      rentalCard: '',
      startTime: startTime,
      expectedReturnTime: expectedTime.getTime(),
      actualReturnTime: null,
      status: 'active',
      totalAmount: 600,
      isPaid: true,
      paidAt: startTime,
      paymentMethod: 'cash',
      notes: 'Ски комплет',
      items: [
        { category: 'skis', quantity: 1, returnedQuantity: 0, dailyRate: 300, returned: false, returnedAt: null },
        { category: 'boots', quantity: 1, returnedQuantity: 0, dailyRate: 200, returned: false, returnedAt: null },
        { category: 'poles', quantity: 1, returnedQuantity: 0, dailyRate: 100, returned: false, returnedAt: null }
      ]
    }
  ];

  db.equipment.find(e => e.category === 'skis').rentedQty = 1;
  db.equipment.find(e => e.category === 'boots').rentedQty = 1;
  db.equipment.find(e => e.category === 'poles').rentedQty = 1;

  saveToStorage();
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
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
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
  const expDateOnlyStr = expDate ? expDate.toLocaleDateString('mk-MK') : '';
  const durationMs = isCompleted ? ((r.actualReturnTime || now) - r.startTime) : (now - r.startTime);
  const returnedDateStr = r.actualReturnTime
    ? `${new Date(r.actualReturnTime).toLocaleDateString('mk-MK')} ${new Date(r.actualReturnTime).getHours().toString().padStart(2, '0')}:${new Date(r.actualReturnTime).getMinutes().toString().padStart(2, '0')}`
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
      const startDateOnly = start.toLocaleDateString('mk-MK');
      const startTimeOnly = `${start.getHours().toString().padStart(2, '0')}:${start.getMinutes().toString().padStart(2, '0')}`;
      const durationStr = r.actualReturnTime ? formatDuration(r.actualReturnTime - r.startTime) : formatDuration(now - r.startTime);
      const expectedDateStr = r.expectedReturnTime ? new Date(r.expectedReturnTime).toLocaleDateString('mk-MK') : '-';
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
                ${c.firstName} ${c.lastName}
              </strong>
              <div style="font-size:0.85rem; color:var(--text); margin-top:0.15rem;">📞 ${c.phone}</div>
            </div>
            ${c.cardNumber ? `<span class="badge badge-primary">💳 ${c.cardNumber}</span>` : ''}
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
          <td><strong style="cursor:pointer; color:var(--primary);" onclick="openClientDetailsModal('${c.id}')">${c.firstName} ${c.lastName}</strong></td>
          <td><strong>${c.phone}</strong></td>
          <td>${c.cardNumber || '-'}</td>
          <td><span class="badge badge-gray">${clientRentals.length}</span></td>
          <td>${activeHtml}</td>
          <td><span style="font-size:0.8rem; color:var(--text-muted);">${c.notes || '-'}</span></td>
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
            <strong>${new Date(r.startTime).toLocaleDateString('mk-MK')}</strong>
            ${r.rentalCard ? `<span class="badge badge-primary">🏷️ ${escapeHtml(r.rentalCard)}</span>` : ''}
          </div>
          <div style="color:var(--text-muted);">${(r.items || []).map(i => formatRentalItemLabel(i)).join(', ')}</div>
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

  document.getElementById('nr-pay-status').value = 'unpaid';
  document.getElementById('nr-pay-method-group').style.display = 'none';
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
        ${c.cardNumber ? `<span class="badge badge-primary">💳 ${c.cardNumber}</span>` : ''}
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
  document.getElementById('ret-pay-status').value = rental.isPaid ? 'paid_cash' : 'unpaid';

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
  if (payStatus === 'paid_cash') {
    rental.isPaid = true;
    rental.paidAt = now;
    rental.paymentMethod = 'cash';
  } else if (payStatus === 'paid_card') {
    rental.isPaid = true;
    rental.paidAt = now;
    rental.paymentMethod = 'card';
  } else {
    rental.isPaid = false;
  }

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
        <td>${new Date(r.startTime).toLocaleDateString('mk-MK')}</td>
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

  fromInput.value = fromDate.toISOString().split('T')[0];
  toInput.value = toDate.toISOString().split('T')[0];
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

    (r.items || []).forEach(i => {
      const qty = i.quantity || 1;
      if (catStats[i.category]) {
        catStats[i.category].count += qty;
        catStats[i.category].revenue += (i.dailyRate || 1.0) * qty;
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
    db.settings.prices[cat] = parseFloat(inp.value) || 300;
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

function processCSVImport(csvText) {
  try {
    const lines = csvText.split(/\r\n|\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      showToast('CSV датотеката е празна или не содржи доволно редови!', 'error');
      return;
    }

    const delimiter = lines[0].includes(';') ? ';' : ',';
    const headers = lines[0].split(delimiter).map(h => h.trim().toUpperCase());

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

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(delimiter).map(c => c.trim().replace(/^"|"$/g, ''));
      const firstName = colMap.firstName !== -1 ? cols[colMap.firstName] : '';
      const lastName = colMap.lastName !== -1 ? cols[colMap.lastName] : '';
      const phone = colMap.phone !== -1 ? cols[colMap.phone] : '';
      const cardNumber = colMap.cardNumber !== -1 ? cols[colMap.cardNumber] : '';

      if (!firstName && !phone) continue;

      let client = db.clients.find(c => c.phone === phone && phone !== '');
      if (!client) {
        client = {
          id: 'c_csv_' + Date.now() + '_' + i,
          firstName: firstName || 'Клиент',
          lastName: lastName || '',
          phone: phone || ('070' + Math.floor(100000 + Math.random() * 900000)),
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

function exportToCSV(filename, rows) {
  try {
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + rows.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
    rows.push([formatRentalCode(r), `${r.clientSnapshot.firstName} ${r.clientSnapshot.lastName}`, r.clientSnapshot.phone, new Date(r.startTime).toISOString(), r.actualReturnTime ? new Date(r.actualReturnTime).toISOString() : 'Активно', r.totalAmount, r.isPaid ? 'ДА' : 'НЕ']);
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
    const filename = `skirent_backup_${new Date().toISOString().split('T')[0]}.json`;
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(db, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', filename);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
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
      if (parsed && parsed.equipment && parsed.clients && parsed.rentals) {
        parsed.isInitialized = true;
        db = parsed;
        await saveToStorage();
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
