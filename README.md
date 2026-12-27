# 24-Hour Time Ledger

A responsive, local-first 24-hour time and focus tracker with a live resilient stopwatch, midnight-crossing interval splitting, unlogged gap detection, weekly analytics, and side-by-side 2-day comparisons.

## Features
- **Live Stopwatch**: Timestamp-based (`Date.now() - startTime`) and persisted in `localStorage` so elapsed time survives refreshes and tab closes.
- **24-Hour Daily Timeline**: Spatial 24-hour ruler and chronological vertical ledger with previous/next day navigation, date picker, manual entry modal, and overlap prevention with one-click trim suggestions.
- **Unlogged Gap Detection**: Flags intervals strictly greater than 5 minutes inside each day's window (`00:00–23:59` for past days; `00:00–now` for Today) with a dismissible top alert banner and one-click gap fill.
- **Midnight Crossing**: Stores continuous overnight sessions once and automatically splits them at `00:00` boundaries for display, totals, gap detection, and charts.
- **Analytics & 2-Day Comparison**: 7-day stacked bar chart, flat KPI readouts, hairline day breakdown bars, signed delta table, and grouped comparison bar chart (Recharts).
- **Settings & Backup**: Light/Dark theme toggle, category management with inline reassignment before deleting in-use categories, validated JSON export/import, and sample seed reset controls.

## Local Development

```bash
npm install
npm run dev
```

Build and run unit tests:

```bash
npm run build
npm test
```

## GitHub Pages Deployment

This repository includes `.github/workflows/deploy.yml` to build, test, and publish `dist/` to GitHub Pages on every push to `main`.

To enable it once on GitHub:
1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Push to `main` (or manually run **Deploy to GitHub Pages** in the **Actions** tab).

*(Note: Because data is stored in browser `localStorage` per origin, use Settings → Export JSON / Import JSON when moving logs between localhost and the live GitHub Pages URL.)*
