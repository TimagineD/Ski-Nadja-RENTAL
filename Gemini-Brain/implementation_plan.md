# Implementation Plan — Client Cards, Rental Card, Notes & Dashboard Tweaks

## Goal Description
Update the Ski Nadja Rental web app ([index.html](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/index.html)) and its SQLite backend ([server/index.js](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/server/index.js)) to:
1. Clear all existing client membership card values and update the placeholder to `Внеси членска карта`.
2. Add a new **Rental Card** text field in the New Rental modal (under section `1. Клиент`), persist it in SQLite (`rentals.rentalCard`), display it in `.data-card > .data-card-header`, and hide the `#rentalNumber` `.badge` there.
3. Display the `Забелешка` (`r.notes`) field on active rental cards in **Табла** (before `.rental-card-footer`) and in **Изнајмувања** mobile cards (between the last `.data-card-row` and `.data-card-actions`).
4. Make the client name in `.data-card-header` on the Rentals tab clickable to open `openClientDetailsModal(r.clientId)`.
5. Hide the `.payment-status` block in `.rental-card-footer` on the **Табла** tab.

---

## User Review Required

> [!IMPORTANT]
> **Clearing Existing Database Card Values:** Currently `server/ski_nadja.db` has `VIP-101` (`c1` Александар Петров) and `CL-202` (`c2` Марија Иванова) stored in the `clients` table (and `VIP-101` inside `r_1001`'s `clientSnapshot`). Running a one-time SQLite update will clear `cardNumber` on all clients so every client card starts empty as requested.

> [!NOTE]
> **Quick Clarifications Before Execution (defaults assumed if you approve as-is):**
> - **Item 1 (`Внеси членска карта`):** Will be set as the `placeholder` on both client card inputs (`#cl-card` and `#nr-new-card`). On the **Клиенти** tab list/cards, empty `cardNumber` values currently show nothing (mobile) or `-` (desktop). Let me know if you want `Внеси членска карта` displayed as muted text in the **Клиенти** cards too, or only inside the input placeholder.
> - **Item 2 (Rental Card label & display):** Input label will be `Rental Card` (with placeholder `Внеси Rental Card...`). In `.data-card-header`, the `#1001` `.badge` will be hidden via `style="display:none;"` (easy to restore later) and replaced by `r.rentalCard` when entered. Let me know if you also want `rentalCard` shown in the desktop table column or **Табла** cards.

---

## Proposed Changes

### 1. Database & Backend Persistence

#### [MODIFY] [index.js](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/server/index.js)
Add `rentalCard` support to the `rentals` table so it survives reloads and backups:
- Add `rentalCard TEXT NOT NULL DEFAULT ''` to `CREATE TABLE IF NOT EXISTS rentals (...)`.
- Run a safe startup migration for existing `ski_nadja.db` databases:
  ```js
  const rentalCols = db.prepare('PRAGMA table_info(rentals)').all().map(c => c.name);
  if (!rentalCols.includes('rentalCard')) {
    db.exec("ALTER TABLE rentals ADD COLUMN rentalCard TEXT NOT NULL DEFAULT ''");
  }
  ```
- Map `rentalCard: row.rentalCard || ''` in `rowToRental(row)` and bind `rentalCard: r.rentalCard || ''` in `replaceState()`.

#### [DATA MIGRATION] `server/ski_nadja.db`
- Clear existing `cardNumber` values in the `clients` table (`UPDATE clients SET cardNumber = ''`).

---

### 2. Frontend HTML & Seed Data ([index.html](file:///Users/tomi/Desktop/Ski%20Nadja%20Rental/index.html))

#### 2.1 Clear Client Cards & Update Placeholders
- In `seedInitialStock()`: change `c1` (`VIP-101`) and `c2` (`CL-202`) and sample rental `r_1001`'s `clientSnapshot.cardNumber` to `''`.
- In `#modal-client` (`#cl-card`): change `placeholder="VIP-102"` → `placeholder="Внеси членска карта"`.
- In `#modal-new-rental` inline client form (`#nr-new-card`): change `placeholder="VIP-101"` → `placeholder="Внеси членска карта"`.

#### 2.2 New "Rental Card" Input in `#modal-new-rental`
Insert under section `1. Клиент` (after `#nr-inline-client-form`, right before the `<div class="modal-divider"></div>` above `2. Избор на опрема`):
```html
<div class="form-group" style="margin-top: 0.4rem;">
  <label>Rental Card</label>
  <input type="text" class="form-input" id="nr-rental-card" placeholder="Внеси Rental Card...">
</div>
```
- Reset `document.getElementById('nr-rental-card').value = '';` in `openNewRentalModal()`.
- Read `const rentalCard = document.getElementById('nr-rental-card').value.trim();` and store `rentalCard` on `newRental` in `confirmSaveNewRental()`.

#### 2.3 Rentals Tab (`.data-card` in `renderRentalsTable()`)
- **Clickable Client Name:** Update client name inside `.data-card-header` to match the **Клиенти** tab:
  ```html
  <strong style="font-size:1rem; color:var(--primary); cursor:pointer;" onclick="openClientDetailsModal('${r.clientId}')">
    ${r.clientSnapshot.firstName} ${r.clientSnapshot.lastName}
  </strong>
  ```
- **Replace Badge with Rental Card (Hide Badge):**
  ```html
  ${r.rentalCard ? `<span class="badge badge-primary">🏷️ ${r.rentalCard}</span>` : ''}
  <span class="badge badge-gray" style="display: none;">#${r.rentalNumber}</span>
  ```
- **Show `r.notes` Between Last `.data-card-row` and `.data-card-actions`:**
  ```html
  ${r.notes ? `
    <div class="data-card-row" style="color:var(--text-secondary); font-size:0.82rem; background:var(--color-surface-secondary); padding:0.4rem 0.6rem; border-radius:var(--radius-sm);">
      <span>📝 ${r.notes}</span>
    </div>
  ` : ''}
  ```
- Also include `r.rentalCard` in search filtering in `renderRentalsTable()` and `renderDashboard()`.

#### 2.4 Dashboard Tab (`renderDashboard()`)
- **Show `r.notes` Before `.rental-card-footer`:**
  ```html
  ${r.notes ? `
    <div style="font-size:0.82rem; color:var(--text-secondary); background:var(--color-surface-secondary); padding:0.4rem 0.6rem; border-radius:var(--radius-sm); margin-top:var(--space-2);">
      📝 ${r.notes}
    </div>
  ` : ''}
  ```
- **Hide Payment Status in `.rental-card-footer`:**
  Hide `.payment-status` (`style="display: none;"`) and ensure the action buttons container aligns cleanly to the right (`margin-left: auto;`).

---

## Verification Plan

### Automated Tests
1. Validate JS syntax across `<script>` in `index.html` using `node` `vm.Script`.
2. Validate `server/index.js` syntax (`node -c server/index.js`) and run an API round-trip test verifying `rentalCard` persists across `PUT /api/state/ski_rent_pro_db_v1` → `GET /api/state/ski_rent_pro_db_v1` and that all `clients.cardNumber` values in `server/ski_nadja.db` are empty.

### Manual Verification
1. Restart `node index.js` (or `bash start.sh`) so the `rentalCard` column migration runs, and refresh `http://localhost:3737/index.html`.
2. Open **Клиенти** and **+ Нов клиент** → confirm all client cards are empty and the input placeholder reads `Внеси членска карта`.
3. Open **Ново изнајмување**, enter a **Rental Card** and **Забелешка**, save → confirm:
   - On **Табла**: `Забелешка` appears above the card footer, and payment status (`ДОЛГ: ...`) is hidden.
   - On **Изнајмувања** (mobile view): `Rental Card` appears in `.data-card-header` (no `#1001` badge), `Забелешка` appears above the action buttons, and clicking the client's name opens the client details modal.
