# Accord · 15 Dec 2026 · Who sees which leads; filters that stay

Asked by Sanath (admin). Backend **3.9.3** (includes 3.9.2).

## 1. Advisors see only their own leads
- **Why Anuradha and Medha saw everyone's leads:** the extra-access tick "See and edit every client and lead" opened every client **and** every lead together. It was given so they could work every client in Client 360 (Medha, 5 Nov).
- **Now two separate ticks** under Users and access → Pages and permissions:
  - *See and edit every client (Client 360, payments, documents), not only their own*
  - *See and edit every lead, not only their own*
- **Someone with only the client tick** sees every client but **only their own leads** (as owner or co-owner). They also see only the call notes, cost sheets and files of those leads, plus anything they made themselves. Changes to someone else's lead are refused.
- **Admins, Sales Head (senior, e.g. Cyril), finance and view-only** have both by their role, so Cyril sees every lead of the sales team.
- **Advisors without either tick** (sales role) are unchanged: their own leads and clients only.
- **After deploying**, untick nothing. If someone other than these roles should see every lead, tick the new "every lead" box for them.

## 2. Filters stay when you open a record and come back
- **Every list with "Sort and filter"** (Leads, Clients, Payments and 21 others) now keeps its search, filters, "Show" and sort while the browser tab is open, per page.
- **Example:** Leads filtered to Advisor = Cyril → open a lead → come back → still filtered to Cyril.
- **To reset:** *Clear* in the Sort and filter panel resets it, including the search. The filter dot and "10 of 30" show when a filter is on.

## Tested
- **Backend, simulated sheet** (30 leads across Anuradha, Medha and Cyril):
  - Anuradha sees 10 leads (hers).
  - Medha, with the client tick, sees 10 leads (hers) and every client. A new call Cyril logs on his lead does not reach her, and her edit to his lead is refused.
  - Cyril sees 30.
  - Someone with both ticks sees 30.
- **Browser:** Advisor = Cyril gives 10 of 30; opening a lead and pressing back still shows 10 of 30; Clear goes back to 30.

## Files
- `backend/Code.gs`: 3.9.3; `seeAllLeads` tick, `leadsAll_`, `ownLeadsOnly_`, the leads edit check, and pull deps.
- `source/src/lib/perms.js`: the two ticks, `seesAllLeads`, `ownLeadsOnly`.
- `source/src/components/DataTable.jsx`: filters kept for the session.
- `source/src/modules/crm/Leads.jsx`: subtitle follows the lead tick.
- `source/src/lib/store.jsx`: `NEEDS_BACKEND = '3.9.3'`.
- `site/index.html`: rebuilt.

**Deploy:** paste `backend/Code.gs` into Apps Script, then Deploy → Manage deployments → Edit → New version. Until then Anuradha and Medha still see every lead, and admins see the "backend needs updating" banner.
