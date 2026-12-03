# Accord · 3 Dec 2026 · Moving a booking to another residence, and the protocols in the knowledge base

From the two voice notes of 3 Dec 2026 (Meeting_Log\Meeting_Log_3-12-2026).

## 1. Move to another residence (Client 360)
When a booking moves, for example from 2802 to 3005:
- **Old booking:** closed as **Transferred**. It stays in Client 360.
- **New booking:** a **new booking ID** on the new residence, with all the client's details.
- **The old residence's receipts are cancelled**, not moved. They stay on the old booking marked "Cancelled · re-issued as YSC-0xx on 3005", are no longer counted, and their receipt shows a CANCELLED line.
- **Each one is re-issued** on the new residence: the same amount, TDS, mode and instrument, **dated the day the money was originally received**, with a new receipt number and the new booking ID. The new receipt says which receipt and residence it replaces.
- **Admins see every cancelled and re-issued receipt** in Payments › Payment changes. The client's timeline lists old → new receipt numbers.
- **The move window** lists the receipts and the total that will move before you confirm.
- **Behind the scenes:** a receipt tied to a booking ID shows only on that booking, so if 2802 is booked again later, the new client does not see the previous client's cancelled receipts. The TDS on a cancelled receipt moves with the re-issued one and is not counted twice.

Tested on 2802 → 3005 with two receipts. YSC-010 and YSC-011 were cancelled on 2802 and re-issued as YSC-012 (1-Oct-2026) and YSC-013 (5-Nov-2026) on 3005, booking YSC-B-002, with the same amounts and TDS. Received on the new booking: ₹35.00 L.

## 2. Protocols in the knowledge base
Six new documents. Each starts "In review"; Legal (Kanchana) should confirm the legal points before approving.
- **YSC-PS-03 Booking change: moving a client to another residence.** What Accord does automatically, then the steps for Sales, Accounts, Post-sales, Legal and Admin, with timelines and a checklist.
- **YSC-PS-04 Name change, co-applicant change and transfer to a third party.**
- **RERA-04 Booking amount and the Agreement for Sale** (section 13: the 10% limit).
- **RERA-05 Interest, delays and refunds** (sections 18 and 19; Karnataka rule 16: SBI MCLR + 2%).
- **RERA-06 Possession, handover, defects and conveyance** (possession within 2 months of the OC, 5-year defect liability, conveyance within 3 months, association of allottees).
- **RERA-07 Customer complaints and K-RERA complaints** (section 31, Form N / Form O, ₹1,000).
- **YSC-SALES-04** (cancellation, transfer and refund) now describes the new way of moving a booking.

**How they reach the live knowledge base:** HR desk shows a card, "6 new knowledge-base documents ready to add". Click *Add to the knowledge base*. Only missing documents are added. YSC-SALES-04 is updated only if its moving paragraph was never edited.

## Files
- `source/src/modules/crm/BookingChanges.jsx`: the move now cancels and re-issues receipts.
- `source/src/lib/calc.js`: receipts tied to a booking ID; TDS not counted twice.
- `source/src/modules/crm/Payments.jsx`: CANCELLED and re-issued lines on receipts; booking ID from the receipt.
- `source/src/modules/crm/Clients.jsx`: cancelled and re-issued notes in the Client 360 payments table.
- `source/src/seed/kb.js`: the six documents and the updated YSC-SALES-04.
- `source/src/modules/hr/HR.jsx`: the "new documents" card.
- `site/index.html`: rebuilt.

No backend change.
