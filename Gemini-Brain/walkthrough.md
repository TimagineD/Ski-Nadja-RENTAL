# Walkthrough — Client Cards, Rental Card, Notes & Dashboard Updates

## Changes Made

### 1. Backend & Database ([server/index.js](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/server/index.js) & `server/ski_nadja.db`)
- Added `rentalCard TEXT NOT NULL DEFAULT ''` to the `rentals` table schema, plus an automatic `ALTER TABLE rentals ADD COLUMN rentalCard` migration on server startup.
- Mapped `rentalCard` in `rowToRental()` and `replaceState()`.
- Cleared all existing `cardNumber` values in `server/ski_nadja.db` (`clients` table and existing `rentals.clientSnapshot` entries) — **0 non-empty client cards remain**.

### 2. Client Cards & Placeholders ([index.html](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/index.html))
- Cleared sample client card numbers (`VIP-101`, `CL-202`) in `seedInitialStock()`.
- Updated the membership card input `placeholder` to `Внеси членска карта` in both `#cl-card` (`#modal-client`) and `#nr-new-card` (inline new client form inside `#modal-new-rental`).

### 3. New "Rental Card" Field & Display ([index.html](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/index.html))
- Added `<input id="nr-rental-card" ...>` under `1. Клиент` (before `2. Избор на опрема`) in `#modal-new-rental`.
- Reset `#nr-rental-card` in `openNewRentalModal()` and persisted `rentalCard` in `confirmSaveNewRental()`.
- Displayed `r.rentalCard` (when present) and included it in search filtering in:
  - **Изнајмувања (mobile `.data-card-header`)**: replaced the `#rentalNumber` `.badge`, while keeping the `#rentalNumber` `.badge` hidden (`style="display: none;"`) for future use.
  - **Изнајмувања (desktop table)**: updated the column header to `Rental Card` and rendered `r.rentalCard`.
  - **Табла (`renderDashboard()`)**: rendered `r.rentalCard` inside `.client-sub`.

### 4. Rental Notes (`r.notes`) Visibility ([index.html](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/index.html))
- **Табла (`renderDashboard()`):** Rendered `r.notes` right above `.rental-card-footer`.
- **Изнајмувања (mobile `.data-card` in `renderRentalsTable()`):** Rendered `r.notes` between the last `.data-card-row` and `.data-card-actions`.

### 5. Clickable Client Name & Hidden Dashboard Payment Status ([index.html](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/index.html))
- Made the client name in `.data-card-header` (and desktop table) in `renderRentalsTable()` clickable (`onclick="openClientDetailsModal('${r.clientId}')"`).
- Hidden `.payment-status` inside `.rental-card-footer` on **Табла** (`style="display: none;"`) while keeping the action buttons right-aligned.

---

## Verification & Validation Results
- **Database migration:** Confirmed `Non-empty client cards left: 0` and `rentalCard` column present in `rentals` table.
- **Syntax checks:** `node -c server/index.js` and `vm.Script` validation on [index.html](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/index.html) (`index.html JS OK`) passed.
- **API round-trip test:** Verified against [server/index.js](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/server/index.js) on port `3738` that saving and reloading a rental preserves both `rentalCard: 'RC-42'` and `notes: 'Test note'`, with all 683 existing clients and 2 rentals intact.
