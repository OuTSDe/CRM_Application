# Accord · 1 Dec 2026 · Exact amounts in Client 360, detailed lead analytics

From the voice note of 1 Dec 2026 (Meeting_Log\Meeting_Log_1-12-2026).

## 1. Client 360: exact amounts on a click
- **The four money tiles** (Consideration, Received, Demanded to date, Outstanding) still show the rounded figure, for example 1.11 Cr. Click the figure to see the exact amount, for example ₹1,10,69,860. Click again to round it.
- **Hover** also shows the exact amount, and so does the Consideration column on the Clients list.

## 2. Analytics: Leads tab with filters
- **Filters on every lead field.** Source, Channel partner, Advisor, Stage, Temperature, Configuration, Budget, Purpose, Buying timeline, City, Country, Site visit, Lost reason and Month captured can each take several values. Each drop-down shows how many leads have each value.
- **Search** by name, phone (any 4+ digits), e-mail, lead ID or notes.
- **Option:** the Source filter can also match the "Also came through" sources.
- **Active filters show as chips.** Click a chip to remove it, or use *Clear all*. Filters stay while you open a lead and come back.
- **Custom period:** a from/to date next to 30 days / 90 days / 1 year / All time. It works on the Leads, Finance and Overall tabs.
- **Drill down:** click any bar, any table row or any column heading in the matrices to add it as a filter.
- **New on the Leads tab:**
  - Response: median days to first contact, % contacted within a day, never contacted, and follow-ups overdue.
  - **Compare:** one table by any field, with leads, % contacted, first contact, site visits, visit rate, booked, conversion, lost, open and hot. Click a heading to sort.
  - **Over time, split by** any field (week or month). This lets you switch between lead sources over time.
  - **[Field] × stage:** where each source's (or advisor's, city's …) leads are now.
  - **Call outcomes** (No answer, Switched off, Line busy …) for the filtered leads.
  - **Budget, Purpose and Buying timeline** charts.
  - **The leads behind these numbers:** a list of the matching leads that opens each lead, with *Download CSV*.
- **The existing charts and tables** are unchanged in content and now follow the filters.

## Files
- `source/src/modules/crm/Clients.jsx`: `Exact` amount on click.
- `source/src/modules/crm/Analytics.jsx`: the filters, new sections, and the custom period.
- `source/src/styles.css`: filter drop-downs.
- `site/index.html`: rebuilt.

No backend change.
