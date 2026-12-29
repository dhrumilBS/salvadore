# CLAUDE.md — Form Submission Report Dashboard

This file gives Claude (or any dev picking this up) the context and requirements needed to implement the next round of changes to the Form Submission Report dashboard.

## Project Summary

A lead/form-submission reporting dashboard that pulls rows from a "Landing - Live" database, lets the user filter by date range, and shows breakdown widgets (UTM Campaign, UTM Source, Date Wise, Page Name, Organic/Ads) plus duplicate-detection counters (Dup. Email, Dup. Phone, Same Time) above a raw submissions table.

## Current Behavior (as-is)

- Date filter: manual "From" / "To" date pickers + Apply Filter / Reset buttons.
- Summary cards: Total Rows, Showing, Date Range.
- Duplicate cards: Dup. Email, Dup. Phone, Same Time — each is clickable ("Click to filter") but only one filter condition can be applied at a time; applying one seems to override/hide the others rather than combining them.
- Breakdown widgets (UTM Campaign, UTM Source, Date Wise, Page Name, Organic/Ads) recompute based on whatever rows are currently in view.
- Submissions table lists raw rows with contact info, UTM tags, and submit time.

## Requested Changes

### 1. Lead Comparison
Add a comparison view so the user can see how the current date range's lead volume compares to a prior equivalent period.
- Show a delta indicator (e.g. `+12%` / `-5%`) next to "Total Rows" / "Showing" comparing the selected range vs. the immediately preceding period of equal length (e.g. this week vs. last week, this month vs. last month).
- Also break the comparison down per UTM Campaign / UTM Source where feasible, so the user can see which channels are growing or shrinking.
- Comparison should update automatically whenever the date range or preset changes.

### 2. Date Range Presets
Add quick-select preset buttons/dropdown alongside the existing From/To pickers:
- Last 7 Days
- Last 2 Weeks
- Last 1 Month
- Last 3 Months
- Last 6 Months
- Keep the existing custom From/To inputs available for manual ranges.
- Selecting a preset should populate From/To automatically and trigger the same "Apply Filter" logic as manual entry (or apply immediately — decide based on existing UX pattern for Apply/Reset).

### 3. Fix Duplicate Counter Syncing
Dup. Email, Dup. Phone, and Same Time counts currently don't reliably reflect the live dataset:
- Recalculate these counts every time the underlying row set changes (new date range, new data sync, filter applied) rather than relying on a stale/cached value.
- Clicking a card should filter the table to just the matching duplicate rows, and the card's own count should stay accurate to the *currently loaded* dataset, not the original unfiltered load.
- Confirm the dedup logic: "Dup. Email" = rows sharing the same email within the selected range; "Dup. Phone" = same phone number; "Same Time" = rows with an identical (or near-iden, e.g. same minute) submit timestamp — define the exact matching window here if it needs to be more forgiving than exact-second match.

### 4. Multi-Filter / "Show All" Behavior
Currently selecting one filter (e.g. Dup. Email) appears to exclude the others instead of letting them combine, and there's no way to see all data again without a full Reset.
- Allow multiple filter conditions to be active simultaneously (e.g. Dup. Email **and** Dup. Phone at once), showing rows that match any/all selected conditions (clarify which — likely "any selected" / OR logic for duplicate cards).
- Add a clear "Show All" toggle/button that displays the full dataset again without clearing the date range or other applied filters — distinct from the existing "Reset" which currently seems to clear everything.
- Selected filter chips should be visibly active (e.g. highlighted state) and individually removable.

### 5. Full UI/UX Redesign (Major Update)
This is a ground-up visual refresh, not just a patch on top of the current layout. Treat the current screenshot as a functional reference only — the new version should look and feel like a modern, purpose-built analytics product.
 
**Layout**
- Move from the current flat "stack of cards" layout to a clearer visual hierarchy: a persistent top bar (title, live status, database selector), a filter/control bar that stays visible while scrolling (sticky), a KPI row, breakdown widgets in a responsive grid, then the submissions table.
- Give related controls more breathing room — current filter bar, date pickers, and export button feel cramped together; group by function (Data Source → Date Range → Presets → Actions) with clear visual separation.
- Reduce the number of competing accent colors fighting for attention at once; establish a clear primary/secondary/tertiary color hierarchy (see Branding below).
**Colors / Branding**
- Define a single cohesive palette instead of each card having its own arbitrary accent color (blue, purple, green, orange, pink). Suggest: one primary brand color for key actions/links, a neutral gray scale for structure, and no more than 2–3 accent colors reserved specifically for status/category meaning (e.g. duplicates = warning/amber, healthy metrics = green, informational = primary blue).
- Add a real brand identity pass: logo mark, consistent icon style (currently mixed icon styles across cards), and a defined type scale (font sizes/weights for headers vs. labels vs. data).
- Light theme only. Dark mode was tried (Nov 2026) and the team removed it on purpose - do not add it back.
**Mobile Responsiveness**
- Current layout (5-across breakdown widgets, wide table) will not survive a mobile viewport. Needs defined breakpoints:
  - Desktop (≥1200px): current multi-column grid.
  - Tablet (768–1199px): breakdown widgets wrap to 2–3 per row; filter bar wraps to two lines.
  - Mobile (<768px): breakdown widgets stack full-width; KPI cards go 2-per-row or scrollable row; submissions table converts to a stacked card-per-row view (name/number/email/city as labeled rows) instead of a horizontally-scrolling table, or supports horizontal scroll with sticky first column (name) if a table format must be preserved.
- Date pickers and preset buttons should collapse into a single dropdown/sheet on mobile rather than showing all controls inline.
**Table Readability**
- Increase row height and padding — current density is tight for scanning quickly.
- Add zebra striping or subtle row dividers to make wide rows easier to track left-to-right.
- Make column headers sticky on vertical scroll.
- Support sortable columns (at minimum: Submit Time, and whatever field is used for the active dup filter).
- Truncate long values (like the "HANDL URL" column) with ellipsis + full value on hover/tap, rather than letting them dominate row width.
- Keep name/contact info visually distinct (e.g. bold name, muted secondary text for city) to make scanning easier.
- Consider column visibility presets (e.g. "Compact" vs "Full") building on the existing Column Visibility control.
**Deliverable expectation**
- Since this is described as a major update, produce this as a genuine redesign (new component structure, spacing system, color tokens) rather than incremental tweaks to the existing markup — the goal is a dashboard that reads as newly built, not patched.

## Open Questions / Assumptions Made
- Assumed "comparison" means period-over-period (previous equal-length window), not year-over-year — confirm if a different baseline is wanted.
- Assumed duplicate filters should combine with OR logic (row shown if it matches *any* active dup condition). Confirm if AND logic is intended instead.
- "Same Time" exact matching granularity (second vs. minute) needs confirmation from whoever owns the dedup logic today.
- No existing brand guidelines (logo, exact color hex values, font) were provided — the redesign section above proposes a direction but should be reconciled with any brand kit that already exists for this product before final implementation.

## Acceptance Criteria
- [ ] Comparison delta visible on summary cards and updates with date range changes.
- [ ] All 5 presets (7d/2w/1mo/3mo/6mo) selectable and correctly set From/To.
- [ ] Dup. Email / Dup. Phone / Same Time counts match a fresh recount of the currently loaded rows at all times.
- [ ] Multiple dup filters can be active at once; a "Show All" control restores full view without losing the date range.
- [ ] Dashboard is fully usable at desktop, tablet, and mobile widths with no horizontal overflow/broken layout.
- [ ] Consistent color palette and type scale applied across all cards/widgets (no more one-off accent color per card).
- [ ] Submissions table is readable and scannable at a glance — clear row separation, sticky headers, truncated long fields.
- [ ] Highlite +92*** contact numbers also make it in diffrent group dont count them.

## New Updates (2026-08-04)

### 1. Comparison Display Improvement

Current format:
```
▼ -63% vs prev 2026-07-29 → 2026-07-31 (128)
```

### New Requirement

The primary metric should only display the percentage change.
Examples:

```
▼ -63%
▲ +18%
▶ 0%
```

Move the comparison details to a secondary location such as:
- tooltip
- subtitle
- expandable details
- comparison panel
- small muted text below the metric

Example:
Primary Card
```
▼ -63%
```

Secondary Details
```
Compared with:
2026-07-29 → 2026-07-31

Previous Period
128 Leads
```

The main dashboard should remain clean while still providing full comparison information elsewhere.
---

## 2. Filters Must Affect Comparison Data
Currently, comparisons are calculated from all records.

### Required Behavior
Every active filter must also be applied to the comparison period.
Example:
If user filters:
- Source = Ads
Current Period:
```
Ads Leads
```

Comparison should become:
```
Previous Ads Leads
```
NOT
```
Previous All Leads
```
This applies to every metric.

Including:
- Total Leads
- Duplicate Emails
- Duplicate Phones
- Qualified Leads
- Invalid Leads
- Source Counts
- Status Counts
- Every percentage comparison

Comparison data should always be generated using the exact same filters as the current period.

---

## 3. Pakistani (+92) Data Handling
Phone numbers beginning with **+92** represent data-entry/testing records and must be excluded from business analytics.

### Rules
Do NOT include +92 records in:
- Total Leads
- Conversion Rate
- Duplicate Phone Count
- Duplicate Email Count
- Daily Trends
- Source Statistics
- Campaign Statistics
- Funnel Reports
- Charts
- KPIs
- Comparison Calculations

Instead:
- Detect numbers beginning with **+92**
- Display them separately
- Use a Pakistani green badge/color
- Label them as:

```
Pakistan / Test Data
```

Suggested UI
```
Real Leads
842

Pakistan/Test
54
```

If possible, place these records in their own section/group.

---

## 4. Source Filter Experience

When selecting a lead source, comparisons should remain scoped to that source.

Example:

User clicks

```
Ads
```

Dashboard should become

Active Filter

```
Source = Ads
```

Visible metrics

```
Ads Leads
Ads Conversion
Ads Duplicate Email
Ads Duplicate Phone
Ads Trends
Ads Charts
Ads Comparison
```

Comparison should be

```
Current:
Ads
2026-08-01 → 2026-08-04

vs

Previous:
Ads
2026-07-28 → 2026-07-31
```

NOT

```
Current Ads

vs

Previous All Sources
```

The same behavior should apply to every filter.

Examples:

- Source
- Campaign
- Status
- Medium
- Device
- Country
- Landing Page
- Date Range
- Any future filters

All dashboard widgets, charts, totals, and comparisons must respect the active filter state.

---

## General Principle

The dashboard should operate on a single filtered dataset.

All metrics—including totals, charts, duplicate calculations, comparisons, percentages, trends, and exports—must be calculated from the currently filtered dataset unless explicitly documented otherwise.

This ensures every KPI remains internally consistent and accurately reflects the user's selected filters.
## Forms (2026-11-30)

- The API (`../api/get_report.php`) adds `form_id` to every row; it is internal and hidden from the table.
- No Form card, filter or column (removed 2026-12-15): Contact Form 7 form titles got mixed up with page names
  and confused the team. Do not add them back.
- Several Healthray PPC forms reuse the `bed_size` field for another question. `HR_FORM_ANSWERS` in `js/report.js`
  maps those form IDs to what they ask (Software, Hospitals, Lab, Doctor, Scans). `hrNormalize()` turns `bed_size`
  into the **Size / Type** column (`qualifier`, e.g. "Software: Marg"), and the 100+ Beds badge only reads forms
  that ask for beds. **When a new form uses `bed_size` for something other than beds, add its form ID there.**
- PPC - Partner (82204): its first version sent the partner type in `speciality` and the hospital count in
  `bed_size`; `hrNormalize()` moves them to `partner_type` / `hospitals_count`.
- Copy-lead text (`copyFields`) and the phone cards (`mobileFields`) list fields by label / key - add new form
  fields there too.

## KPI comparison removed (2026-12-16)

- The period-over-period % badges (e.g. "▼ -38% vs prev.") are removed from every KPI box: Real Leads, unique people,
  Today (vs yesterday), 100+ Beds, Outside India and Dup. Email / Phone / Same Time. Management did not want a daily
  minus on the KPI row. Do not add them back, even though the older spec above (Lead Comparison, 2026-08-04 updates) asks for them.
- The breakdown cards' per-row ▲/▼ % badges are removed too (same reason). The previous-period data is still loaded,
  only for the Today hint ("N by this time yesterday").
- The "Loaded …" toast counts real leads (same as the Real Leads box) and names Pakistan / Test rows separately ("Loaded 209 leads + 1 test").

## Data accuracy + live updates (2026-12-16)

- **Dates are IST, and the API filters on each lead's IST time.** `created_date` is not always IST: Healthray logged
  it in IST (with `submit_time` in UTC) until lead id 18360 (16 Jun 2026 19:29 IST), then UTC (with `submit_time` IST).
  Botphonic is UTC throughout. Filtering on raw `created_date` shifted every range by 5½ h ("Today" missed 00:00–05:30
  IST). `get_report.php` computes `lead_ist` per row (`$UTC_FROM_ID`) and filters on that; Healthray rows from before
  the switch get `submit_time` = their IST time so the table shows the right time / day. If a site's clock changes
  again, add the first affected id there.
- The API returns up to 50,000 rows (6 months of Healthray is ~10,000; the old 10,000 cap cut off the oldest),
  gzipped, and reports `skipped` (rows with unreadable `form_data`) so the page can warn.
- Filters, search and sort stay on across Refresh and date changes (they used to show as chips but stop applying).
- The previous-period download is gone; only yesterday is fetched, and only when the range starts today (Today card hint).
- **Live:** while today is in the range, the page reloads silently every 2 minutes (not while a lead is open, a
  dropdown is open or the table is scrolled deep). New leads get a green fade, a "N new leads" note, and a count in
  the tab title while the tab is hidden.
- CSV export prefixes cells that start like a formula (`=`, `@`, `+`/`-` followed by text) with `'`; phone numbers stay as they are.
- Healthray Ads rule also counts a /ppc/ landing page (ads-only pages) and a ad click id as Ads - Google (gclid / gbraid / wbraid) or Facebook / Instagram (fbclid) - so an ad click whose UTM tags were lost isn't shown as Organic. fbclid counts by team decision (2026-12-16): Healthray doesn't post site links from its Facebook page.
- Real-lead overrides: `REAL_LEAD_IDS` in js/report.js lists log row ids (`lead_id`, sent by the API, hidden) that look like test data but are real - e.g. 26289 "Dr. viral test". They are counted as real leads, never Pakistan / Test.
- Country chips on the Outside India box are buttons: one filters the page to that country (`activeCountryFilter`, chip "Country: X"), clicking it again clears it. The chips themselves ignore that filter so every country stays listed.
- `phoneKey()` reads "+" + exactly 10 digits starting 6-9 (e.g. "+9584550985") as an Indian mobile missing its 91, not Myanmar (+95) / Pakistan (+92); Singapore (+65) and Malaysia (+60) 10-digit numbers are left alone. Call / WhatsApp links use the same reading.
- Asset versions are dates (since 2026-12-18): `css/report.css?v=YYYY-MM-DD` / `js/report.js?v=YYYY-MM-DD` = the day the file last changed; a second change the same day gets `-2`, `-3` (e.g. `?v=2026-12-18-2`). Don't go back to small numbers - old `?v=1…62` copies may still sit in teammates' browser caches.
- Click ID column (2026-12-29, Healthray), one column for both, "Google: …" / "Facebook: …" (`click_id`, built in `hrNormalize()`): the theme's `initUtmFieldFallback()` (stratusx-child js/script.js) sends `gclid` / `fbclid` with every form; for older leads `hrNormalize()` reads them from the landing URL. Hidden in the Standard view, shown in Full and in the lead popup.
- "test" in a business name is a real lead (2026-12-29): `TEST_BUSINESS_NAME` in js/report.js lets names like "Tru Test Diagnostic" (29835) through. For any other real lead with "test" in the name, add its `lead_id` to `REAL_LEAD_IDS`.
