# Accord · 30 Nov 2026 · Cost sheet: car parks at ₹0 (Cyril), floor rise without the working

Asked by Sanath (admin).

## 1. Waive car park charges (Cyril and admins)
- **New tick on the cost sheet in *2 · Rate*:** "Car park charges waived: the car parks go on this sheet at ₹0". The parking lines show as "Covered car parking (complimentary) · ₹0", and the same for additional car parks. Car parks are still allotted as usual.
- **Who can use it:** admins, and Cyril through a new extra-access tick, *Waive car park charges on cost sheets (₹0)*, under Users and access → Pages and permissions → Accord Sales. Backend 3.9.1 gives the tick to Cyril once, when it first runs. An admin can give it to anyone else, or take it away from Cyril, in the same place.
- **Everyone else:** they don't see the tick. If they open a sheet where it's already waived, they see it ticked and can't change it.
- **Saved on the cost sheet** as `parkingWaived`.

## 2. Floor rise: only the amount on the cost sheet
- **On the client's cost sheet** (the Financial summary and print), the floor rise is one line, "Floor rise", with only the amount. There are no floors, no ₹/sft and no area.
- **The working** (floors above the start floor × ₹/floor = ₹/sft × area) is shown only on the build panel, in *2 · Rate*, marked "not shown on the client's cost sheet". It is also on Admin → Settings → Rate card.

## Files
- `source/src/lib/calc.js`: `costSheet({ parkingWaived })`; the floor-rise line has `calc: true, docLabel`.
- `source/src/lib/perms.js`: the `parkingWaive` tick.
- `source/src/lib/store.jsx`: `NEEDS_BACKEND = '3.9.1'`.
- `source/src/modules/crm/CostSheet.jsx`: the tick, the working on the side, and the document line.
- `backend/Code.gs`: 3.9.1, `parkingWaive` in GRANTS, and `migrate391_()` to give it to Cyril.
- `site/index.html`: rebuilt.

**Deploy:** paste `backend/Code.gs` into Apps Script, then Deploy → Manage deployments → Edit → New version. Until then admins see the "backend needs updating" banner, and Cyril's tick does not reach him.
