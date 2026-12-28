/**
 * Функции за податоци што ги користат и серверот (Node) и апликацијата (прелистувач).
 * Data helpers shared by the local server and the browser app.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SkiShared = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLLECTIONS = ['clients', 'equipment', 'rentals'];
  // Everything in the state that is not a list of records
  const FLAGS = ['isInitialized', 'collectedCsvClientsImported'];
  const SAFE_ID = /^[\w-]{1,120}$/;
  // Records the old version created by itself on first start. They are not proof of real use.
  const SEED_ID = /^(r_1001|c1|c2|csv_\d+)$/;

  const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const text = v => (v === null || v === undefined ? '' : String(v));
  const number = (v, fallback) => {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  };

  /** True when the value looks like this app's data (a backup file or a saved state). */
  function isValidState(state) {
    return isObject(state) && COLLECTIONS.every(name => Array.isArray(state[name]));
  }

  // IDs end up inside onclick="..." attributes, so only plain characters are allowed.
  // The mapping is the same everywhere, which keeps rentals linked to their clients.
  function cleanId(id) {
    const raw = text(id);
    if (SAFE_ID.test(raw)) return raw;
    let hash = 5381;
    for (let i = 0; i < raw.length; i++) hash = ((hash * 33) ^ raw.charCodeAt(i)) >>> 0;
    return raw.replace(/[^\w-]/g, '_').slice(0, 80) + '_' + hash.toString(36);
  }

  function cleanList(list, prefix, fix) {
    const seen = new Set();
    return list.filter(isObject).map((record, i) => {
      let id = record.id === undefined || record.id === null || record.id === ''
        ? `${prefix}_noid_${i}`
        : cleanId(record.id);
      // Two records with one ID would overwrite each other, so keep both
      for (let n = 2; seen.has(id); n++) id = `${cleanId(record.id)}_dup${n}`;
      seen.add(id);
      return fix({ ...record, id });
    });
  }

  function cleanClient(c) {
    return {
      ...c,
      firstName: text(c.firstName ?? c.first),
      lastName: text(c.lastName ?? c.last),
      phone: text(c.phone),
      cardNumber: text(c.cardNumber ?? c.card),
      notes: text(c.notes),
      createdAt: number(c.createdAt, 0)
    };
  }

  function cleanEquipment(e) {
    return {
      ...e,
      category: text(e.category ?? e.cat),
      pricePerDay: number(e.pricePerDay ?? e.price, 0),
      enabled: e.enabled !== false && e.enabled !== 0,
      timesRentedCount: number(e.timesRentedCount ?? e.timesRented, 0),
      notes: text(e.notes)
    };
  }

  function cleanRental(r) {
    const snapshot = isObject(r.clientSnapshot) ? r.clientSnapshot : {};
    const startTime = number(r.startTime ?? r.start, 0);
    return {
      ...r,
      rentalNumber: number(r.rentalNumber ?? r.no, null),
      clientId: cleanId(r.clientId),
      clientSnapshot: {
        ...snapshot,
        firstName: text(snapshot.firstName),
        lastName: text(snapshot.lastName),
        phone: text(snapshot.phone),
        cardNumber: text(snapshot.cardNumber)
      },
      startTime,
      expectedReturnTime: number(r.expectedReturnTime ?? r.expected, null),
      actualReturnTime: number(r.actualReturnTime ?? r.closedAt, null),
      status: ['active', 'partially_returned', 'completed'].includes(r.status) ? r.status : 'active',
      totalAmount: number(r.totalAmount ?? r.total, 0),
      isPaid: Boolean(r.isPaid ?? r.paid),
      paidAt: number(r.paidAt, null),
      paymentMethod: r.paymentMethod ?? r.payMethod ?? null,
      notes: text(r.notes ?? r.note),
      rentalCard: text(r.rentalCard),
      items: (Array.isArray(r.items) ? r.items : []).filter(isObject)
    };
  }

  /**
   * Returns a safe copy of the data: right types, unique IDs, no missing parts.
   * Unknown fields are kept, so nothing a newer or older version stored gets lost.
   */
  function normalizeState(state) {
    if (!isValidState(state)) throw new Error('Невалиден формат на податоците');
    const out = {
      clients: cleanList(state.clients, 'c', cleanClient),
      equipment: cleanList(state.equipment, 'eq', cleanEquipment),
      rentals: cleanList(state.rentals, 'r', cleanRental),
      settings: isObject(state.settings) ? JSON.parse(JSON.stringify(state.settings)) : {}
    };
    for (const flag of FLAGS) out[flag] = Boolean(state[flag]);
    return out;
  }

  /** Time of the last real use of this data (0 when it only holds the starting sample data). */
  function lastActivity(state, now = Date.now()) {
    if (!isValidState(state)) return 0;
    let latest = 0;
    const see = t => { if (typeof t === 'number' && t > latest && t <= now + 60000) latest = t; };
    for (const r of state.rentals) {
      if (!r || SEED_ID.test(r.id)) continue;
      [r.startTime, r.paidAt, r.actualReturnTime].forEach(see);
      if (Array.isArray(r.items)) r.items.forEach(i => see(i && i.returnedAt));
    }
    for (const c of state.clients) {
      if (c && !SEED_ID.test(c.id)) see(c.createdAt);
    }
    return latest;
  }

  /** Remembers the saved version of every record, so that only changes are sent. */
  function takeSnapshot(state) {
    const snap = { settings: JSON.stringify(state.settings || {}), flags: {} };
    for (const flag of FLAGS) snap.flags[flag] = Boolean(state[flag]);
    for (const name of COLLECTIONS) {
      snap[name] = new Map((state[name] || []).map(rec => [rec.id, JSON.stringify(rec)]));
    }
    return snap;
  }

  /** Lists what changed since the snapshot, or null when nothing did. */
  function diffState(snap, state) {
    const next = takeSnapshot(state);
    const changes = {};
    for (const name of COLLECTIONS) {
      const upsert = (state[name] || []).filter(rec => snap[name].get(rec.id) !== next[name].get(rec.id));
      const remove = [...snap[name].keys()].filter(id => !next[name].has(id));
      if (upsert.length || remove.length) changes[name] = { upsert, remove };
    }
    if (snap.settings !== next.settings) changes.settings = state.settings || {};
    if (FLAGS.some(f => snap.flags[f] !== next.flags[f])) changes.flags = next.flags;
    return Object.keys(changes).length ? { changes, snapshot: next } : null;
  }

  return { COLLECTIONS, FLAGS, SAFE_ID, isValidState, normalizeState, lastActivity, takeSnapshot, diffState };
});
