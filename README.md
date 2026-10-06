<div align="center">

# AgroTech

### Crop, warehouse and resource management for agricultural operations

_Track what you grow, where it is stored and what you have left, with usage forecasts and capacity alerts._

[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Convex](https://img.shields.io/badge/Convex-realtime-FF6B35)
![Clerk](https://img.shields.io/badge/Clerk-auth-6C47FF?logo=clerk&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright&logoColor=white)

[Quickstart](#quickstart) · [Features](#features) · [Architecture](#architecture) · [Methodology](./METHODOLOGY.md) · [Security](#security) · [Project status](#project-status) · [Report an issue](https://github.com/ArrinPaul/AgroTech/issues)

</div>

---

## About

AgroTech is a web app for running the stock side of a farm or agri business. You describe your **warehouses** (with a capacity), the **crops** you grow (planted, growing, harvested or stored) and the **resources** you use (fertilizers and pesticides, with stock levels). You then **allocate** a quantity of a crop to a warehouse. The app checks that there is room, checks that you have enough of every resource that crop needs, and updates both in one step. Dashboards, reports, an audit log and an insights page show what is happening and what is likely to run out.

Data is stored in [Convex](https://convex.dev), so every screen updates live, and sign-in is handled by [Clerk](https://clerk.com). Several organizations can share one deployment, each with ADMIN, MANAGER and OPERATOR users.

The "AI Insights" page is **statistics, not machine learning**: usage forecasts come from weighted averages and fixed seasonal multipliers. See [METHODOLOGY.md](./METHODOLOGY.md) for exactly how.

**Who it's for:** small agri businesses and cooperatives, and developers who want a reference for a Convex and Clerk multi-tenant app.

> Before using this with real data, read [Security](#security) and [Project status](#project-status). Access control is not enforced on the server in the current code.

## Table of Contents

1. [About](#about)
2. [Features](#features)
3. [Architecture](#architecture)
4. [Tech stack](#tech-stack)
5. [Quickstart](#quickstart)
6. [Configuration](#configuration)
7. [Data model](#data-model)
8. [Backend functions](#backend-functions)
9. [Security](#security)
10. [Testing](#testing)
11. [Scripts](#scripts)
12. [Project structure](#project-structure)
13. [Deployment](#deployment)
14. [Project status](#project-status)
15. [Troubleshooting](#troubleshooting)
16. [Documentation](#documentation)
17. [Contributing](#contributing)
18. [License](#license)

## Features

| Area | What it does |
| :--- | :--- |
| **Dashboard** | Totals, warehouse utilization and crop status distribution with charts |
| **Warehouses** | Create and edit warehouses with a total and used capacity, and a utilization heatmap |
| **Crops** | Crops with a status (`PLANTED`, `GROWING`, `HARVESTED`, `STORED`) and the resources each one needs per unit |
| **Resources** | Fertilizers and pesticides with stock levels, manual stock adjustment and crop links |
| **Allocations** | Put a quantity of a crop into a warehouse. Capacity and resource stock are checked and updated together, and deallocating restores both. |
| **AI Insights** | Warehouse redistribution suggestions, resource depletion forecasts and six-month crop demand forecasts, based on recent allocations |
| **Alerts** | A notification panel with read, dismiss and clear actions |
| **Audit log** | A record of who changed what |
| **Reports** | Warehouse, allocation, resource-usage and crop reports, with PDF export |
| **Bulk tools** | Bulk import and bulk actions, search, sorting and pagination |
| **Organizations and roles** | Multiple organizations, with ADMIN, MANAGER and OPERATOR roles shown in the UI |
| **Experience** | Light and dark theme, skeleton loaders, an error boundary and toast messages |

## Architecture

```mermaid
flowchart LR
    B[React app<br/>Vite · Tailwind · Recharts] -->|sign-in| CL[Clerk]
    B <-->|live queries and mutations| CV[(Convex<br/>database + functions)]
    CL -.->|webhook /clerk-webhook| CV
    CV --> F[Forecast and optimization<br/>queries]
```

- **Frontend** (`frontend/`): React 19 with React Router. `ConvexDataContext` wraps Convex queries and mutations so pages read live data.
- **Backend** (`convex/`): TypeScript functions grouped by domain (warehouses, crops, resources, allocations, alerts, reports, audit logs, forecasts). Convex stores the data and pushes changes to every open page.
- **Auth:** Clerk issues a JWT that Convex can verify, and a webhook endpoint handles `user.created`, `user.updated` and `user.deleted`.

The allocation, forecast and alert logic is described in [METHODOLOGY.md](./METHODOLOGY.md).

## Tech stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React 19, React Router 7, TypeScript 5.9, Vite 7, Tailwind CSS 4 |
| Charts and documents | Recharts 3, jsPDF with jspdf-autotable |
| Backend and database | Convex |
| Auth | Clerk |
| Testing | Playwright (end-to-end), ESLint |
| Hosting config | Vercel (`vercel.json`) |

## Quickstart

Prerequisites: Node.js 18 or newer, a [Convex](https://convex.dev) account and a [Clerk](https://clerk.com) application (both have free tiers).

```bash
git clone https://github.com/ArrinPaul/AgroTech.git
cd AgroTech

npm install                              # root install; its postinstall also installs frontend/
cp frontend/.env.example frontend/.env.local
cp .env.local.example .env.local         # Convex CLI settings
```

Always install from the repository root. The Convex functions in `convex/` use the packages installed there, and the frontend type-check fails without them.

1. **Start Convex.** In one terminal run `npx convex dev`. It creates a deployment, prints its URL and keeps your functions in sync. Put the URL in `frontend/.env.local` as `VITE_CONVEX_URL`.
2. **Connect Clerk to Convex.** In the Clerk dashboard open **JWT Templates**, create a template from the **Convex** preset and copy its issuer URL. Then create `convex/auth.config.ts`:

   ```ts
   export default {
     providers: [{ domain: "https://YOUR-CLERK-DOMAIN.clerk.accounts.dev", applicationID: "convex" }],
   };
   ```

3. **Add your Clerk key.** Set `VITE_CLERK_PUBLISHABLE_KEY` in `frontend/.env.local`.
4. **Start the app.** In a second terminal:

   ```bash
   cd frontend
   npm run dev          # http://localhost:5173
   ```

5. **Add a Clerk webhook** pointing at your Convex site URL (`/clerk-webhook`) for user events, so signed-up users get a record. See [Troubleshooting](#troubleshooting) if pages stay empty.

`convex/seed.ts` has three functions you can run from the Convex dashboard to fill a new deployment: `createDefaultOrganization`, `seedData` and `setupTestEnvironment`.

## Configuration

| Variable | Where | Purpose |
| :--- | :--- | :--- |
| `VITE_CLERK_PUBLISHABLE_KEY` | `frontend/.env.local` | Clerk publishable key (public) |
| `VITE_CONVEX_URL` | `frontend/.env.local` | Your Convex deployment URL (public) |
| `CONVEX_DEPLOYMENT` | `.env.local` (root) | Used by the Convex CLI to pick a deployment |
| `CLERK_SECRET_KEY` | `.env.local` (root) | Clerk secret key. Keep it private. |

Never commit `.env.local` files.

## Data model

Convex tables are defined in `convex/schema.ts`.

| Table | Purpose |
| :--- | :--- |
| `organizations` | A tenant that owns all other records |
| `users` | Linked to a Clerk user, with a role (`ADMIN`, `MANAGER`, `OPERATOR`) and an organization |
| `warehouses` | Name, total capacity and used capacity |
| `crops` | Name and a status |
| `resources` | A `FERTILIZER` or `PESTICIDE` with a stock quantity |
| `cropResources` | How much of a resource one unit of a crop needs |
| `allocations` | A quantity of a crop placed in a warehouse |
| `resourceUsageHistory` | Resource consumption over time, linked to allocations |
| `alerts` | Notifications of type `CAPACITY_WARNING`, `DEPLETION_ALERT`, `ALLOCATION_COMPLETE`, `CROP_STATUS_CHANGE`, `SYSTEM_ALERT` or `AI_RECOMMENDATION`, with a severity (`info`, `warning`, `critical`) |
| `auditLogs` | Who did what to which record |
| `aiCache` | Storage for cached insight results |
| `rateLimits` | Counters for the rate-limit helper |

## Backend functions

Convex functions live in `convex/`, one file per domain: `warehouses`, `crops`, `resources`, `allocations`, `organizations`, `users`, `alerts`, `auditLogs`, `reports`, `resourceTracking` and `aiCache`. `http.ts` exposes the Clerk webhook, and `seed.ts` creates sample data. The frontend calls them through `convex/react`.

## Security

What exists:

- Clerk sign-in and protected routes in the frontend, with role-aware UI.
- Every table carries an `organizationId`, and the functions filter by it.
- Standard response headers on Vercel (`X-Frame-Options`, `X-Content-Type-Options`).

**Known gaps. Do not use this with real or sensitive data until they are fixed.**

- **Server-side access control is optional.** The helpers in `convex/lib/auth.ts` return early when there is no signed-in user, so unauthenticated calls pass the role checks. Functions take the `organizationId` from the caller, so anyone who knows the deployment URL (it is public in the frontend bundle) could read or change another organization's data.
- **Some mutations fall back to "any user".** For example `allocateCropToWarehouse` picks the first user in the organization, or any user at all, when no one is signed in.
- **The Clerk webhook does not verify its signature.** `convex/http.ts` accepts any POST (a comment says to verify in production).
- **Rate limiting is not wired in.** `checkRateLimit` exists in `convex/rateLimiting.ts` but nothing calls it.
- **`convex/auth.config.ts` is not in the repository.** You create it yourself (see [Quickstart](#quickstart)).

## Testing

```bash
cd frontend
npm run lint            # ESLint: 0 errors, 38 warnings at the time of writing
npm run build           # type-check and production build
npm run test:e2e        # Playwright (needs the app running and valid Clerk and Convex settings)
```

`frontend/e2e/` has three Playwright specs (public pages, accessibility and performance, and an authenticated flow). They need a running app wired to real Clerk and Convex projects. The repository contains the output of a failed run (`frontend/test-results/`, four failing tests), so treat the e2e suite as unmaintained. There are no unit tests.

## Scripts

| Command | Where | What it does |
| :--- | :--- | :--- |
| `npm install` | root | Installs root and `frontend/` dependencies |
| `npm run build` | root | Builds the frontend (`frontend/dist`) |
| `npx convex dev` | root | Runs and syncs the Convex backend |
| `npx convex deploy` | root | Deploys the backend to production |
| `npm run dev` | `frontend/` | Vite dev server on port 5173 |
| `npm run build` | `frontend/` | Type-check and bundle |
| `npm run preview` | `frontend/` | Preview the production build |
| `npm run lint` | `frontend/` | ESLint |
| `npm run test:e2e`, `test:e2e:ui` | `frontend/` | Playwright |

## Project structure

```text
AgroTech/
├── convex/                  Backend: schema, functions, webhook, seed data
│   ├── schema.ts
│   ├── allocations.ts       Allocation and deallocation transactions
│   ├── aiCache.ts           Insight and forecast queries
│   ├── resourceTracking.ts  Usage history and depletion prediction
│   ├── alerts.ts, reports.ts, auditLogs.ts, ...
│   └── lib/                 Role helpers and error types
├── frontend/
│   ├── src/pages/           Dashboard, warehouses, crops, resources, allocations, insights, reports, audit log
│   ├── src/components/      Tables, charts, modals, notifications, role guard
│   ├── src/contexts/        Auth, organization, data and theme providers
│   └── e2e/                 Playwright specs
├── METHODOLOGY.md
├── TODO.md                  Original task tracker
├── PROJECT_ANALYSIS_REPORT.md  Early analysis report
├── vercel.json              Hosting config
└── LICENSE
```

## Deployment

The repo includes `vercel.json`, which builds the frontend and serves `frontend/dist` as a single-page app. Deploy the backend first with `npx convex deploy`, then set `VITE_CONVEX_URL` and `VITE_CLERK_PUBLISHABLE_KEY` in the host's environment settings. Create the Clerk JWT template and `convex/auth.config.ts` for the production Clerk instance as well. The demo URL listed on the repository currently returns 404.

## Project status

The frontend type-checks and builds when installed from the root, and lint reports no errors. These parts are unfinished:

- **Access control is not enforced on the server** (see [Security](#security)).
- **Alerts are never generated automatically.** `checkAndGenerateAlerts` exists but nothing calls it and there is no scheduled job, so only manually created alerts appear.
- **The insight cache is never filled.** The cache helpers exist, but nothing writes to the table, so every insights query recomputes from scratch.
- **Two different seasonal tables.** The demand forecast and the seasonal forecast use different multipliers for the same crops (see [METHODOLOGY.md](./METHODOLOGY.md)).
- **The "AI" is statistics.** There is no machine-learning model or LLM.
- **The e2e tests are failing** and no CI is configured.
- Two example pages (`EXAMPLE_AdminPage.tsx`, `EXAMPLE_RoleBasedUI.tsx`) are leftover samples.

## Troubleshooting

| Symptom | Likely cause | Fix |
| :--- | :--- | :--- |
| `npm run build` in `frontend/` fails with hundreds of "implicitly has an any type" errors | Root dependencies are missing | Run `npm install` from the repository root. |
| Pages load but show no data | `VITE_CONVEX_URL` is missing or `npx convex dev` is not running | Set the URL and keep `npx convex dev` running. |
| Signed in but the app says there is no user or organization | The Clerk webhook did not create your user record | Add the webhook, or create the user and organization from the Convex dashboard (`createDefaultOrganization`). |
| Convex rejects requests as unauthenticated | `convex/auth.config.ts` is missing or the issuer is wrong | Create it from your Clerk JWT template. |
| Allocation fails with "Insufficient warehouse capacity" or "Insufficient resources" | Working as designed | Add capacity or stock, or allocate a smaller quantity. |
| The insights page shows "insufficient data" for a crop | Fewer than 2 allocations exist for it | Create more allocations. |

## Documentation

| Document | Purpose |
| :--- | :--- |
| [METHODOLOGY.md](METHODOLOGY.md) | Allocation transaction, forecasts, alert thresholds and their limits |
| [convex/README.md](convex/README.md) | Notes on the Convex functions |
| [TODO.md](TODO.md) | Original task tracker |
| [PROJECT_ANALYSIS_REPORT.md](PROJECT_ANALYSIS_REPORT.md) | Early analysis of the project |

## Contributing

Issues and pull requests are welcome. Run `npm run lint` and `npm run build` in `frontend/` before opening a PR, and never commit `.env.local` files or keys.

## License

Released under the MIT License. See [LICENSE](LICENSE).
