# 17 Dec 2026: bring Accord in line with the finance receipt log (backend 3.9.5)

## What changed
- Payments → Import from Excel now *applies* the log, which is treated as the record:
  - It renumbers receipts that Accord numbered out of step with the log (same flat, amount and date, different number). Numbers are changed in an order that keeps each one free before it is used.
  - A receipt that holds a log number but has nothing in common with that log row moves to the next free number (Accord's YSC-170, flat 3001, ₹1,98,000 on 16 Dec, becomes YSC-183).
  - It corrects the flat, amount or date where Accord differs from the log, each with a reason and a payment-edit history line.
  - It adds the receipts that are missing. Rows with no payment mode are added with the mode blank. Rows with a doubtful date (before 2024 or in the future) are left unticked.
  - It sets Next receipt number to the number after the log's last one.
- The logic is in `source/src/lib/receiptRecon.js`. It holds no client data; the Excel file is read in the browser only.
- Left alone, and listed:
  - Numbers that appear twice in the log.
  - Flat number 0, or two flats joined together (for example 3004 3005).
  - Receipts that Accord has split across two flats.
  - TDS rows.
  - Flats with no booking (2202, 2908, 3702).
- Backend 3.9.5 fixes an edit to a payment or demand letter that carries a booking ID. The server looked up the "before" record by booking ID, so the edit could overwrite the same booking's first receipt. It now looks the record up by its entry number.

## Tested on the 17 Dec log and the 16 Dec export
- 7 receipt numbers changed: 170→183, 165→170, 166→176, 167→179, 168→180, 169→181, 164→169.
- 6 corrections: YSC-020 → flat 1801; YSC-022 and YSC-023 → flat 3301; YSC-043 → flat 3903; YSC-083 → ₹10,00,000; YSC-114 → flat 2804.
- 21 receipts added. YSC-168 (dated 2023 in the log) was left unticked.
- Next receipt number set to 184. No receipt number used twice.
- In the backend simulator, the whole renumber chain went through in one save with nothing refused, and an edit to a receipt that carries a booking ID landed on the right receipt.

## Later on 17 Dec: admins can delete a payment entry
- An admin opens the receipt, clicks Edit entry, writes a reason, then clicks **Delete this entry** and confirms (Yes, delete YSC-… for good).
- The entry is removed from Accord and the sheet, and its receipt number is free for the next receipt. A history line (high) keeps the reason and what was deleted.
- This is meant for test or wrong entries only. A real receipt is still cancelled by setting Counted in totals to No.
- No backend change is needed: admins could already delete.

## Later on 17 Dec: every detail follows the log
- Apply now also matches who paid, mode, reference (UTR or cheque number), instrument date, bank and towards. This covers receipts that already agree on flat, amount and date, renumbered receipts, and receipts split across flats (their flat and amount stay as they are).
- A blank cell in the log never clears Accord's value (for example, YSC-064 has no mode).
- A reference that Excel has cut short (515118000000 instead of UTR 515118392771, or a stray 0.06605) never replaces Accord's full one.
- Tested on the 17 Dec log: 60 changes (7 renumbers, 32 corrections, 21 additions). Running Apply a second time finds nothing left to correct. The five 4201 receipts (YSC-049, 064, 104, 141, 182) now match the log exactly.
