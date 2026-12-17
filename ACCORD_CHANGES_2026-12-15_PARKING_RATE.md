# Accord · 15 Dec 2026 (b) · Car park rate editable on the cost sheet

From the Telegram group "YSC Accord Changes", 15 Dec 2026, Anuradha: "Need editable option for car parking rate" (photo of the cost sheet).

## What changed
- **New field** next to *Car parks* in *2 · Rate*: *Car park rate (₹ per slot)*.
  - Empty uses the rate card (shown as the placeholder).
  - A typed rate applies to the covered car park and any additional car parks on that sheet.
- **Anyone who makes cost sheets can type a rate.**
  - A rate **above** the rate card goes straight in.
  - A rate **below** the rate card marks the sheet *Needs approval (car park rate below the rate card)*. On save it waits for an admin, the same as a founding privilege above the limit.
- **Cyril's "Car park charges waived" tick** (30 Nov) still puts the car parks at ₹0 without approval, and greys out the rate box.
- **Saved on the cost sheet** as `parkingRate`.

## Earlier Telegram requests (already done)
- **16 Nov:** Switched off and Line busy outcomes (done 16 Nov).
- **30 Nov:**
  - Car parks at ₹0 for sales such as YSC-L-0213 and YSC-L-0068 (the waiver tick, done 30 Nov).
  - Hide the floor-rise rate on the cost sheet (done 30 Nov).

## Tested
On 1201 with a demo rate card of ₹4,00,000:
| Car park rate | Result |
|---|---|
| Empty | ₹4,00,000, within limit |
| ₹5,00,000 | ₹5,00,000, within limit |
| ₹3,00,000 | ₹3,00,000, *Needs approval (car park rate below the rate card)* |
| Waived | ₹0 complimentary; rate box disabled |

## Files
- `source/src/lib/calc.js`: `costSheet({ parkingRate })`.
- `source/src/modules/crm/CostSheet.jsx`: the field, its hint and the approval rule.
- `site/index.html`: rebuilt.

No backend change.
