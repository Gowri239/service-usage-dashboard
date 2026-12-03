# Service Usage Dashboard

A full-stack operations dashboard built with **React, TypeScript, Tailwind CSS, Node.js, Express, Recharts, and Vitest**.

The dashboard helps operations teams monitor service usage, identify performance issues, track errors, and understand data-quality problems across eight services over 30 days.

The original `service-usage.json` file is maintained as a read-only source of truth.

## Features

- **Key Performance Indicators:** Monitor total requests, overall error rate, and highest observed p95 latency.
- **Service Filtering:** Filter dashboard metrics and visualizations by service.
- **Usage Trends:** Visualize daily request and error trends.
- **Service Performance:** Compare requests, errors, error rates, latency, and costs across services.
- **Operational Insights:** Highlight services showing increasing errors and latency.
- **Data Quality Monitoring:** Identify duplicate records, inconsistent service labels, missing latency values, and negative costs.
- **Responsive Design:** Access the dashboard across desktop, tablet, and mobile screens.

## Tech Stack

| Layer       | Technology        |
| ----------- | ----------------- |
| Frontend    | React, TypeScript |
| Styling     | Tailwind CSS      |
| Build Tool  | Vite              |
| Backend     | Node.js, Express  |
| Charts      | Recharts          |
| Testing     | Vitest            |
| Data Source | JSON              |

## Project Structure

```text
service-usage-dashboard/
├── .gitignore
├── package.json
├── package-lock.json
├── README.md
├── service-usage.json
├── client/
│   ├── package.json
│   ├── index.html
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── src/
│       ├── api/usage.ts
│       ├── App.tsx
│       ├── dashboardState.ts
│       ├── dashboardState.test.ts
│       ├── main.tsx
│       ├── style.css
│       ├── types.ts
│       └── vite-env.d.ts
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── data/loadUsage.ts
│       ├── routes/usage.ts
│       ├── routes/usage.test.ts
│       ├── services/processUsage.ts
│       ├── services/processUsage.test.ts
│       ├── services/summarizeUsage.ts
│       ├── index.ts
│       └── types.ts
```

- `client/` – React frontend, dashboard state handling, and client tests.
- `server/` – Express API, read-only data loading, calculations, and server tests.
- `service-usage.json` – Original read-only dataset.

## Getting Started

### Prerequisites

- Node.js 20 or later
- npm

### Installation

Clone the repository:

```bash
git clone https://github.com/Gowri239/service-usage-dashboard.git

cd service-usage-dashboard
```

Install dependencies:

```bash
npm install
```

### Run the application

Start the frontend and backend together using a single command:

```bash
npm run dev
```

Open the Vite URL displayed in the terminal, normally:

`http://localhost:5173`

The root development script starts both applications. Vite proxies `/api` requests to the Express server running on port 3001.

The backend reads `service-usage.json` directly from the project root.

## Production deployment

Build both applications with:

```bash
npm run build
```

The client build contains static files in `client/dist`; the compiled Express API is in `server/dist`. The API also needs access to the root `service-usage.json` file at runtime.

The client calls the API using relative `/api/...` paths. Vite's proxy to port 3001 is for local development only. In production, serve the client and API on the same origin and configure the hosting platform or web server to route `/api` requests to the Node API. The repository does not include production reverse-proxy configuration or Express static-file hosting. If the client and API are deployed on separate domains, the client would first need an API base URL setting and the API would need matching CORS configuration; separate-domain deployment is not configured out of the box.

## Available Commands

| Command         | Description                               |
| --------------- | ----------------------------------------- |
| `npm install`   | Install project dependencies              |
| `npm run dev`   | Start frontend and backend                |
| `npm test`      | Run Vitest tests                          |
| `npm run build` | Build frontend and backend for production |

## API Documentation

| Method | Endpoint              | Description                      |
| ------ | --------------------- | -------------------------------- |
| GET    | `/api/health`         | API health check                 |
| GET    | `/api/usage`          | Retrieve original usage records  |
| GET    | `/api/usage/summary`  | Retrieve usage summary and KPIs  |
| GET    | `/api/usage/trends`   | Retrieve daily usage trends      |
| GET    | `/api/usage/services` | Retrieve service-wise aggregates |
| GET    | `/api/usage/quality`  | Retrieve data-quality warnings   |
| GET    | `/api/usage/insights` | Retrieve operational insights    |

The usage endpoints support an optional `service` query parameter for filtering by the exact raw service label.

Example:

```text
/api/usage/summary?service=search
/api/usage/trends?service=search
/api/usage/services?service=search
/api/usage/insights?service=search
```

### API Response and Calculation Details

- `/api/usage` returns original parsed records with 1-based `sourceRecord` references, date range, and raw service labels.
- `/api/usage/summary` returns request, error, and cost totals, along with the highest observed non-null p95 value and its service, date, and source reference.
- `/api/usage/trends` returns daily requests, errors, error rate, cost, and maximum observed p95 for a selected service.
- `/api/usage/services` returns service aggregates, including requests, errors, error rate, maximum observed p95, cost, and regions.
- `/api/usage/quality` returns detected data-quality issues and affected source record references.
- `/api/usage/insights` reports observed changes between the first and last seven dates for a selected service. Without a filter, it reports the search service trend.

## Data Processing and Quality Handling

The dataset contains imperfect records. The application identifies and handles these issues without modifying the original source file.

### Data Quality Issues

| Issue                             | Handling                                                                         |
| --------------------------------- | -------------------------------------------------------------------------------- |
| Duplicate records                 | Identified and flagged using exact record matching                               |
| Inconsistent service labels       | Original labels are preserved without automatic correction                       |
| Missing p95 latency               | Null values remain unknown and are excluded from latency maxima                  |
| Negative costs                    | Preserved in recorded totals and excluded from separately labeled validated cost |
| Missing service/date combinations | Represented as missing data, not zero usage                                      |
| Invalid calendar dates            | Retained in source data and warnings; excluded from summaries and date aggregates |

### Calculation Policies

- **Raw totals:** Include every record with a valid calendar date, including duplicate records and negative costs. Rows with invalid calendar dates remain available in the source records and quality warnings but are excluded from summaries and service aggregates.
- **Adjusted totals:** Count each exact duplicate record once. Original records remain available.
- **Validated cost:** Excludes negative-cost records and is displayed separately from recorded cost.
- **Error rate:** Calculated as aggregate errors divided by aggregate requests.
- **p95 latency:** The dashboard uses the highest observed non-null p95 value. It does not average p95 values across services.
- **Missing data:** Missing service/date combinations remain null and are never automatically filled with zero.
- **Service labels:** `Payments-API` remains separate from `payments-api`. The application does not infer or automatically reassign suspicious records.
- **Operational insights:** Search service trends compare averages across the first and last seven observed dates. These insights indicate potential issues for investigation, not their underlying cause.

## Testing

Vitest is used to test data processing, calculations, and data-quality handling.

The test coverage includes:

- Raw and adjusted usage calculations.
- Validated cost calculations.
- Exact raw service-label preservation.
- Missing service/date handling.
- p95 aggregation rules.
- Data-quality issue detection and source references.
- Date validation.
- Operational insight calculations.

Run the tests using:

```bash
npm test
```

## Future Improvements

With additional development time, the dashboard could be extended with:

- Date-range filtering.
- Search functionality.
- More interactive chart visualizations.
- Frontend bundle optimization through code splitting.
- Additional API integration tests.

---

**Built as a Full-Stack Engineer take-home assignment.**
