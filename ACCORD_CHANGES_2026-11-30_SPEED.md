# Accord · 30 Nov 2026 (b) · Why the server is slow, and what was done

Asked by Sanath (admin). Backend **3.9.2** (includes 3.9.1).

## How Accord talks to Google
Every open copy of Accord asks the Google Apps Script server for changes every 30 seconds (a **pull**). It also sends saved changes every 8 seconds (a **push**). The server reads the Google Sheet (49 tabs), which is cached between requests.

## Causes found, biggest first
1. **Every pull copied the whole database out of the cache**, about 650 KB for an admin. It was parsed and scoped, and then most of it was thrown away because the browser already had it. With 15 people that's about 30 pulls a minute. *Fixed in 3.9.2.*
2. **Every request checked four "migration done" flags in Script Properties.** Properties is one of the slowest Apps Script services (about 30–100 ms per call), so this added up to about 0.1–0.4 s per request. *Fixed in 3.9.2:* one cache lookup now covers it.
3. **Apps Script start-up time.** After a few idle minutes, the first request takes 1–3 s to start. This is Google's limit and the code can't remove it.
4. **Saves queue one at a time.** The server locks while saving so two saves can't clash. A large save, such as a bulk import or a booking with notifications, makes everyone else's save wait.
5. **The audit sheet is re-read after every save** (its newest 1,000 rows, for admins only). Each save bumps it.
6. **The sheet keeps growing.** Audit has 20,000+ rows, and notifications and dated backups add more. The first read of a tab after it changes gets slower as it grows.
7. **The site file is 1.68 MB** (about 495 KB compressed). It's downloaded again on each fresh open. It's fine on office Wi-Fi but noticeable on mobile data.
8. **Every 20th pull (about 10 minutes) is a full refresh**, as a safety net, and resends everything.

## Measured on a simulated sheet (300 leads, 600 interactions, 40 clients, 120 payments)
| Pull, nothing changed | Before (3.9.1) | After (3.9.2) |
|---|---|---|
| Admin: data copied from the cache | 85 KB | 1 KB |
| Advisor: data copied from the cache | 85 KB | 33 KB (still reads leads, clients and payments to scope their view) |
| Script Properties calls | 4 | 0 |

The data each person receives is identical before and after; this was checked for an admin and an advisor. On the real database (about 650 KB) the saving is about eight times larger.

## Also added
- **Timings on the "Synced" badge.** Hover over it to see "Last check 1.2 s (Google server 0.6 s, network and queue 0.6 s) · 0 tabs changed". This shows whether the slowness is the server or the network.

## Next steps, not done yet (need a decision)
- **Archive old audit and notification rows nightly.** The functions `archiveAudit(90)` and `tidyNotifications(30)` already exist; they need a time-driven trigger in Apps Script (Triggers → Add → daily, 2–3 am).
- **Load the audit log only on the Audit page**, not on every admin pull.
- **Full refresh every 30 minutes** instead of every 10.
- **Load parking data and the e-brochure only when those pages open**, to make the site file smaller.
- **Longer term:** move the data from Google Sheets to a real database (for example Firebase or Supabase). Sheets plus Apps Script will always cost 0.5–3 s per request.

## Files
- `backend/Code.gs`: 3.9.2, `migrateAll_()`, `pull_(u, have)` skips unchanged tabs, and `ms` on pull and push answers.
- `source/src/lib/store.jsx`: timings and `NEEDS_BACKEND = '3.9.2'`.
- `source/src/components/Layout.jsx`: timings on the badge.
- `site/index.html`: rebuilt.
