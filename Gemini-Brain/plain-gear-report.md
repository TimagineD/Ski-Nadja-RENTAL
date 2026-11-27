# Plain-Gear Branch Report

- **Branch:** `plain-gear` (branched from current `master`)
- **Date:** 2026-11-27
- **Modified Files:**
  - [app.js](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/app.js) (`693` lines changed)
  - [index.html](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/index.html) (`127` lines changed)
  - [server/index.js](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/server/index.js) (`17` lines changed)

---

## Summary of Changes

### 1. New Categories Added (`СЕТ` & `ОДЕЛО`)
Updated `CATEGORIES` and `DEFAULT_PRICES` in [app.js](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/app.js#L97-L116), along with `<select>` options in `#modal-equipment` and `#modal-bulk-price` in [index.html](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/index.html):
- Kept all existing categories: `skis` (⛷️ Скии), `board` (🏂 Борд), `sled` (🛷 Санка), `poles` (🦯 Стапови), `boots` (⛸️ Кондури), `helmet` (🪖 Кацига), `goggles` (🥽 Наочари), `gloves` (🧤 Раквици).
- Added **`set` (`🎿 Сет`, default `500 ден.`)** and **`suit` (`🧥 Одело`, default `300 ден.`)**.

### 2. Piece-Based Equipment Inventory (No Codes, Names, or Sizes)
- **HTML ([index.html](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/index.html)):**
  - Removed `#equip-size-filter`, `Код / Број`, `Модел / Назив`, `Големина` columns, and `#modal-bulk-equip` (`Групно Додавање`).
  - Replaced with per-category stock columns: `Статус`, `Категорија`, `Вкупно`, `Изнајмени`, `Достапни`, `Цена / ден`, `Изнајмувања`, `Вклучено`, `Забелешка`, `Акции`.
  - Simplified `#modal-equipment` to `Категорија`, `Количина (парчиња)`, `Цена / ден`, `Статус на опрема`, and `Забелешка`.
- **JS ([app.js](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/app.js)):**
  - Updated `renderEquipmentTable()`, `saveEquipmentItem()`, `editEquipmentItem()`, `openNewEquipmentModal()`, `deleteEquipmentItem()`, `toggleEquipmentEnabled()`, `seedInitialStock()`, `exportEquipmentCSV()`, and `renderDashboard()` stock bars to use `totalQty` and `rentedQty` per category.
  - Added startup migration in `initApp()` to group legacy coded `db.equipment` items into plain per-category inventory records and auto-populate `set` and `suit`.

### 3. New Rental Quantity Stepper (`− БРОЈ +`)
- **HTML ([index.html](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/index.html#L609-L634)):**
  - Removed `#nr-equip-search`, the `ДОСТАПНА Опрема:` label, and `#nr-available-equip-list`.
  - Added `#nr-qty-picker` directly below `#nr-category-chips` with category icon/name/daily price, `−` button, numeric `#nr-qty-value` input, and `+` button.
- **JS ([app.js](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/app.js#L1458-L1630)):**
  - Replaced `selectedItems` array with `selectedQuantities` map (`{ [categoryKey]: quantity }`).
  - Added `updateRentalQtyPicker()`, `changeRentalCategoryQty()`, `setRentalCategoryQty()`, and `removeRentalCategoryItem()`.
  - Updated `setupRentalCategoryChips()` to omit `"Сите"` in the New Rental modal, default to `skis`, and show active selected counts on category chips (e.g., `Скии (3)`).
  - Updated `renderSelectedRentalItems()` and `calculateRentalPrice()` to calculate totals by `getCategoryPrice(catKey) * qty * days`.

### 4. Card Display (`СКИИ - 3 пара`) & Partial Returns
- Added `formatQtyText(catKey, qty)` and `formatRentalItemLabel(item)` in [app.js](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/app.js#L118-L132):
  - Pair items (`skis`, `poles`, `boots`, `gloves`) → `1 пар` / `3 пара`
  - Sets (`set`) → `1 сет` / `2 сета`
  - Single pieces (`board`, `sled`, `helmet`, `goggles`, `suit`) → `1 парче` / `2 парчиња`
- Updated `buildRentalCardHtml()` (Табла & Изнајмувања cards), desktop rentals table, `openClientDetailsModal()`, and `generateReport()` to display and count items as `CATEGORY - QTY` (e.g., `⛷️ СКИИ - 3 пара`).
- Updated `openReturnModal()` and `confirmReturnRental()` to support returning full or partial quantities per category (`returnedQuantity` / `rentedQty`).

### 5. SQLite Backend Schema ([server/index.js](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/server/index.js))
- Added `totalQty INTEGER NOT NULL DEFAULT 1` and `rentedQty INTEGER NOT NULL DEFAULT 0` to the `equipment` table, with automatic `ALTER TABLE` startup migration for existing `server/ski_nadja.db` files.
- Mapped `totalQty` and `rentedQty` in `rowToEquipment()` and `replaceState()`.

---

## Verification Results
- **Syntax checks:** `node -c app.js` and `node -c server/index.js` passed.
- **Leftover reference check:** Confirmed zero remaining references to `nr-equip-search`, `nr-available-equip-list`, `filterRentalAvailableEquipment`, `handleQuickAddEquipment`, `selectedItems`, `eq-code`, `eq-name`, `eq-size`, `equip-size-filter`, and `modal-bulk-equip` across `index.html` and `app.js`.
- **Unit checks (`vm`):**
  - `CATEGORIES` count: `10` (`set` and `suit` present)
  - `formatRentalItemLabel` outputs: `СКИИ - 3 пара`, `СКИИ - 1 пар`, `СЕТ - 2 сета`, `ОДЕЛО - 1 парче`
  - `buildRentalCardHtml` includes `СКИИ - 3 пара`
- **SQLite round-trip test (port `3738`):** Verified `{ totalQty: 25, rentedQty: 3, itemQty: 3 }` persisted and reloaded intact without altering existing DB records.
