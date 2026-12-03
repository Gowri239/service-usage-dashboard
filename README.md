# Service Usage Dashboard

A small full-stack operations dashboard built with React, TypeScript, Tailwind CSS, Express, Recharts, and Vitest. The original `service-usage.json` at the repository root is the read-only source of truth.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). The root dev script starts the client and API together; Vite proxies `/api` requests to Express on port 3001. The API reads `service-usage.json` relative to the project root.

Other commands:

```bash
npm test
npm run build
```

## API

- `GET /api/health` — health check.
- `GET /api/usage` — original parsed records with 1-based `sourceRecord` references, date range, and raw service labels.
- `GET /api/usage/summary?service=<exact-label>` — request/error/cost totals and highest observed non-null p95 with service, date, and source reference. Raw totals are primary; `adjusted` removes exact duplicate rows once, and `validatedCostUsd` excludes negative-cost rows.
- `GET /api/usage/trends?service=<exact-label>` — daily requests, errors, error rate, cost, and (only for one selected service) maximum observed p95. Missing service/date combinations have null metrics and `recordCount: 0`; they are never filled with zero.
- `GET /api/usage/services?service=<exact-label>` — service aggregates including requests, errors, error rate, maximum observed p95, cost, and regions.
- `GET /api/usage/quality` — detected source-data warnings and affected 1-based record references.
- `GET /api/usage/insights?service=<exact-label>` — observed change between the first and last seven dates for the selected service; without a filter, reports the search service trend.

Service filters match exact raw labels. `Payments-API` remains distinct from `payments-api`; the application does not infer that it belongs to another service.

## Calculation and data-quality policy

- The source file is only read. Each array entry receives a 1-based reference in API output; the source rows and labels are not rewritten.
- Raw totals include every record, including exact duplicates and negative costs. The dashboard KPIs and table use these recorded values.
- `adjusted` totals count each exact duplicate row once. The original rows remain available, and duplicate issue warnings list their record references.
- Recorded cost retains negative values. `validatedCostUsd` is a separately labeled figure that excludes negative-cost rows; the recorded raw cost is still available.
- Null p95 values remain unknown and are excluded from latency maxima. No p95 value is averaged across services. The latency KPI identifies the single highest observed non-null value, service, date, and source record.
- Missing service/date combinations stay missing. For a filtered service, trend points on missing dates have null metrics rather than zero usage.
- Error rate is aggregate errors divided by aggregate requests. The search insight compares averages over its first and last seven observed dates and is a signal for investigation, not a causal diagnosis.

## Tests

Vitest covers raw and adjusted calculations, validated costs, exact raw service labels, missing-date handling, p95 aggregation rules, quality issue references, date validation, and insight calculations.

