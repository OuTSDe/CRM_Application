# Accord · 15 Dec 2026 (c) · Import receipts from the Excel receipt log

Asked by Sanath (admin) for `Yamuna_Sky_City_Payment_Receipts_log_December_2026.xlsx`.

## Where
**Payments and receipts → Import from Excel** tab. Only people who can record payments (finance, admins) see it.

## How it works
1. Choose the receipt log (.xlsx). Accord reads the **RECEIPT LOG** tab in the browser; the file is not uploaded anywhere and never goes to GitHub.
2. Every row is compared with Accord by receipt number and sorted into:
   - **New:** not in Accord and complete. Ticked for import.
   - **Already in Accord:** same receipt number, residence, amount and date. Nothing to do.
   - **Differs from Accord:** same receipt number but a different residence, amount or date, or the same residence, amount and date under another receipt number. Shown with the difference and **never overwritten**. Fix by hand (Payments › edit, with a reason).
   - **Cannot import:** with the reason (no booking for that residence in Accord, TDS entry, missing mode/date/amount, receipt number not a YSC-number or used twice in the file).
3. **Import N new receipts** adds them to Payments:
   - their own receipt numbers and dates; amount, mode, cheque/UTR number and date, bank, and what it is towards;
   - counted in totals, linked to the booking;
   - a note "Imported from the Excel receipt log, row N";
   - each one in the audit log.
   Re-running the same file is safe: imported rows then show as "Already in Accord".

## Rows in the December file that need fixing by hand (21 of 199)
| Row | Receipt | Residence | Issue |
|---|---|---|---|
| 53, 70, 97 | YSC-048, YSC-064, YSC-091 | 3104, 4201, 3903 | No payment mode |
| 55, 56 | YSC-050 (twice) | blank | Same receipt number twice, no residence |
| 147, 148 | "YSC TDC" | 4202 | TDS entries (₹2,00,000 each) |
| 176, 190–196, 201 | "YSC TDS" | 3301, 3001 | TDS entries |
| 197, 198 | "YSC-" | 1707, 2706 | TDS entries, no receipt number |
| 162, 202 | "YSC-" | 3003, 2006 | No receipt number |
| 204 | – | – | Empty row with a #REF! amount |

TDS is not a payment in Accord. Enter it as **"TDS deducted (₹)"** on the receipt it belongs to (Payments › edit that receipt).

## Tested
The real December file was tried in a demo where four residences are booked and two receipts already exist:
- 10 new, 1 already in Accord, 1 differs (YSC-002 ₹5,00,000 in the file, ₹4,00,000 in Accord), 187 cannot import (mostly residences not booked in the demo).
- Importing added the 10 with the correct receipt numbers, dates, amounts, modes, UTRs and booking IDs.
- A second look showed all 11 as "Already in Accord".

## Files
- `source/src/modules/crm/ReceiptImport.jsx` (new): the .xlsx reader and the import.
- `source/src/modules/crm/Payments.jsx`: the Import from Excel tab.
- `site/index.html`: rebuilt.

No backend change. The backend still checks every imported receipt: official payment modes only, finance or admin only.
