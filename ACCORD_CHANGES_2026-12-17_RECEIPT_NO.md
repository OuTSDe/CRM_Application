# Accord · 17 Dec 2026 · Receipt numbers in step with the finance log

Asked by Sanath (admin): the receipt for Bharati Lokesh Amin (3001, 16-Dec-2026, ₹2,00,000) shows **YSC-170**. The finance record has it as **YSC-183**. Backend **3.9.4** (includes 3.9.3).

## Why it happened
Accord numbered each new receipt as "highest receipt number in Accord + 1". The finance team's Excel log had already gone on to YSC-182 (YSC-170 to 182 were issued outside Accord), so Accord issued YSC-170 a second time. In the log, YSC-170 is Ms. Khatheeja Sharvan's receipt (4001, 17-Oct-2026).

## What changed
1. **Correcting a receipt number.** Admins and finance can now change the receipt number when editing a payment (Payments › receipt › Edit entry, *Receipt no.*).
   - It must look like YSC-183 and must not be used by any other receipt; Accord and the server both check.
   - A reason is required, admins are alerted (marked HIGH), and the change is kept in the receipt's history ("Receipt no. YSC-170 → YSC-183").
   - Other people still cannot change it.
2. **Next receipt number setting.** Admin › Settings › *Receipt numbers*. Accord gives a new receipt this number or the one after its highest, whichever is higher, and **skips any number already used**. Re-issued receipts (moving a booking) follow the same rule.
3. **The Excel import** (15 Dec) brings YSC-170 to 182 into Accord, so the series lines up by itself afterwards.

## To fix the YSC-170 receipt now
1. Deploy `backend/Code.gs` (3.9.4): Apps Script, Deploy › Manage deployments › Edit › New version.
2. Commit and push in GitHub Desktop, then press Ctrl+F5.
3. **Settings › Receipt numbers › Next receipt number = 184**, then Save settings.
4. Open the receipt (Payments › YSC-170 for residence 3001) › **Edit entry** › Receipt no. **YSC-183**. Reason: "Number in step with the finance receipt log". Review the change › Yes, save.
5. Payments › Import from Excel with the receipt log, so the other receipts issued outside Accord come in too (the real YSC-170 for 4001 among them).

## Tested
- **App:** YSC-170 → YSC-169 was refused ("already used for residence 4001"). YSC-170 → YSC-183 was saved; the receipt shows YSC-183 (marked revised) and the change history shows the number change.
- **Backend (simulated sheet):**
  - Sales Head refused.
  - Finance → YSC-169 refused (used by 4001).
  - Finance → "183" refused (format).
  - Finance → YSC-183 saved and logged.

## Files
- `backend/Code.gs`: 3.9.4; receipt-number check in push; `receiptNo` in the payment-change fields (HIGH).
- `source/src/lib/calc.js`: `nextReceiptNos()`.
- `source/src/modules/crm/PaymentForm.jsx`: receipt number editable for admins and finance, with checks; uses `nextReceiptNos`.
- `source/src/modules/crm/BookingChanges.jsx`: uses `nextReceiptNos`.
- `source/src/modules/admin/Admin.jsx`: the Receipt numbers setting.
- `source/src/lib/store.jsx`: `NEEDS_BACKEND = '3.9.4'`.
- `site/index.html`: rebuilt.
