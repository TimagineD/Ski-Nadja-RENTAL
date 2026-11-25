# Ski Nadja Rental — Stack Analysis & Recommendation

## What You Have Now

Two large single-file HTML apps (`index.html` ≈ 5000 lines, `z.html` ≈ 5400 lines), both written in vanilla HTML + CSS + JavaScript with **no build step, no framework, no server**.

| Aspect | `index.html` | `z.html` |
|---|---|---|
| Storage | **IndexedDB** (with localStorage fallback) | **localStorage** only |
| Language | Macedonian UI | Macedonian UI |
| Design | Aura Design System (Apple-inspired) | Same Aura Design System |
| Export | CSV per section + JSON full backup | CSV + JSON backup |
| Architecture | Monolithic single HTML file | Monolithic single HTML file |
| Backend | ❌ None | ❌ None |
| Framework | ❌ Vanilla JS | ❌ Vanilla JS |

Both apps appear to be iterations of the same ski equipment rental manager (rentals, clients, equipment inventory, dashboard, reports).

---

## 🔴 Core Problem: Data Safety

This is your **biggest concern**, and rightly so. Here's the risk map:

| Scenario | Current Risk |
|---|---|
| Power outage mid-write | **HIGH** — browser storage can corrupt |
| Moving to a different PC | **HIGH** — localStorage/IndexedDB is device-local, invisible to the OS |
| Browser reset / cleared cache | **CRITICAL** — data gone instantly |
| OS reinstall | **CRITICAL** — all data lost |
| Publishing online for mobile | **IMPOSSIBLE** — localStorage is per-device, per-browser |

> [!CAUTION]
> `localStorage` stores data in a hidden browser profile folder. If you clear your browser history/cache, reinstall Windows, change browsers, or switch PCs — **all data is permanently lost**. `index.html` uses IndexedDB which is slightly more robust but still browser-local.

---

## 🏗️ Stack Recommendation

### Option A — Keep the HTML app, add a real database layer ⭐ Recommended if you want minimal change

Wrap the existing beautiful frontend with a **tiny local backend** using **SQLite + a lightweight server**.

**Best fit: [Tauri](https://tauri.app/) or plain Node.js + better-sqlite3**

```
Your existing HTML frontend (unchanged)
        ↕  (fetch / IPC calls)
Node.js or Tauri backend
        ↕
SQLite file on disk (ski_nadja.db)
```

✅ **Pros:**
- Keep all your existing UI/CSS/logic — zero redesign
- SQLite is a single `.db` file — easy to copy, back up, move to another PC
- Works offline, no internet needed
- When you want mobile: add a WiFi/LAN server or deploy to the cloud with the same DB file exported

❌ **Cons:**
- Requires Node.js installed on the PC
- Small learning curve for the backend glue

---

### Option B — Go full local-first with PGlite (PostgreSQL in the browser) 🧪 Modern, zero-install

[PGlite](https://pglite.dev/) embeds a real PostgreSQL database directly in the browser, stored as a **file on disk** (not in the browser profile).

```
Your HTML app
    ↕
PGlite (Postgres in WASM)
    ↕
postgres.db file — a real file you can copy/move
```

✅ **Pros:**
- No backend server needed
- Data stored as a real file on disk (safe to copy/move)
- Works offline
- SQL queries — much safer and more powerful than localStorage

❌ **Cons:**
- Still browser-based, so publishing for mobile requires extra steps
- Relatively new technology

---

### Option C — Electron App 🖥️ Best for "local PC app that feels like desktop software"

Package the entire app as an **Electron desktop app**. Data stored in SQLite on disk.

```
Electron (Chromium + Node.js bundled)
    └── Your HTML frontend
    └── SQLite (better-sqlite3)
    └── ski_nadja.db file on disk
```

✅ **Pros:**
- Real desktop app (no browser needed)
- SQLite file is easy to back up, copy, move
- Auto-backup to a folder you choose
- When you go online: same HTML frontend, just swap to a hosted DB

❌ **Cons:**
- Bigger packaging effort (~150MB app)
- Needs build tooling

---

### Option D — Go Web-Native from the Start ☁️ Best if online/mobile is your real goal

Use a **simple web stack** that works both locally and in the cloud.

**Recommended: SvelteKit + SQLite (via Turso/Libsql) or Supabase**

| Scenario | Local | Online |
|---|---|---|
| Dev/personal | Run locally with `npm run dev` | — |
| Go online | Deploy to Fly.io / Railway / Vercel | ✅ |
| Mobile access | Any browser | ✅ |
| Data safety | SQLite file or hosted DB | ✅ |

---

## 📊 Comparison Table

| | Current (HTML+localStorage) | Option A (Node+SQLite) | Option B (PGlite) | Option C (Electron) | Option D (Web stack) |
|---|:---:|:---:|:---:|:---:|:---:|
| Data survives PC move | ❌ | ✅ | ✅ | ✅ | ✅ |
| Data survives browser clear | ❌ | ✅ | ✅ | ✅ | ✅ |
| Works offline | ✅ | ✅ | ✅ | ✅ | ✅ local |
| Mobile access | ❌ | ⚠️ LAN only | ❌ | ⚠️ LAN only | ✅ |
| Easy backup (copy a file) | ❌ | ✅ `.db` file | ✅ `.db` file | ✅ `.db` file | ✅ |
| No install required | ✅ | ❌ Node.js | ✅ | ❌ | ❌ |
| Keep existing UI | ✅ | ✅ | ✅ | ✅ | ❌ rewrite |
| Complexity | 🟢 Low | 🟡 Medium | 🟡 Medium | 🟡 Medium | 🔴 High |

---

## 🎯 My Recommendation

> [!IMPORTANT]
> **Short term (this week):** Add automatic JSON backup on every save and configure git to auto-commit the backup file. This costs zero effort and immediately protects your data.

> [!TIP]
> **Medium term (best balance):** Go with **Option A — Node.js + SQLite**. Your entire beautiful frontend stays exactly as-is. You add a ~50-line Express server that replaces `localStorage` calls with real disk writes. The `.db` file is portable, backupable, and when you're ready to go online you just deploy it.

The two things you should **not** do:
1. Keep relying on `localStorage` / `IndexedDB` for important data
2. Do a full framework rewrite unless going online/mobile is an immediate need

