# StockLedger — Universal Inventory & Warehouse Platform

[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

A multi-tenant, industry-configurable inventory and warehouse management platform. Organizations choose an industry profile (**Agriculture / AgroTech**, **General**, **Retail**, **Manufacturing**, or **Cold Chain**) to track items (`items`) through their lifecycle, manage warehouses and storage bins (`warehouses`, `storageBins`), allocate inventory, record immutable stock ledger movements (`stockMovements`), transfer stock between facilities, manage suppliers, purchase orders, sales orders, cycle counts, and work orders/BOM, and receive automated capacity/expiry/depletion alerts.

The platform is multi-tenant. Every signed-in user belongs to an organization, and all business data (warehouses, storage bins, items, supplies/resources, allocations, stock movements, transfers, purchase orders, sales orders, cycle counts, work orders, lots, suppliers, alerts, audit logs) is scoped to that organization. Users never see another organization's data.

## Stack

- **Frontend:** React 19, Vite 7, Tailwind CSS 4, React Router, Recharts, jsPDF
- **Backend:** Convex (database, server functions, HTTP actions)
- **Auth:** Clerk (sign-in, JWT tokens that Convex verifies)
- **Tests:** Vitest with convex-test (backend), ESLint and TypeScript (static checks), Playwright (end-to-end)

## Prerequisites

- Node.js and npm
- A Convex account and a Clerk account (both created by you; the project does not create them)

## Setup

1. **Install dependencies.** Run `npm install` in the repo root. The root `postinstall` script also installs the frontend dependencies.

   ```bash
   npm install
   ```

2. **Create the Convex deployment.** Run `npx convex dev`. This creates the deployment and regenerates `convex/_generated`. Leave it running while you develop.

3. **Create the Clerk JWT template.** In the Clerk dashboard, go to JWT Templates, create a new template using the Convex preset, and name it exactly `convex`. The frontend requests a token with that name. Copy the template's Issuer URL.

4. **Set the Clerk issuer in Convex.** In the Convex dashboard, open Settings, then Environment Variables, and set `CLERK_JWT_ISSUER_DOMAIN` to the Issuer URL from step 3. Restart `npx convex dev` if it was already running.

5. **(Optional) Enable the Clerk webhook.** To sync user changes from Clerk, add a Clerk webhook that sends `POST` requests to the Convex HTTP route `/clerk-webhook` (the route is defined in `convex/http.ts`). Copy the webhook's signing secret (it starts with `whsec_`) and set it as `CLERK_WEBHOOK_SECRET` in the Convex dashboard environment variables. Users are also synced when they sign in, so the webhook is optional.

6. **Configure the frontend.** Create `frontend/.env.local` (see `frontend/.env.example`) with:

   ```
   VITE_CLERK_PUBLISHABLE_KEY=
   VITE_CONVEX_URL=
   ```

   Use your own Clerk publishable key and the Convex deployment URL. Do not commit this file.

7. **Start the app.** From the `frontend/` folder, run:

   ```bash
   cd frontend
   npm run dev
   ```

If the Clerk JWT template is missing or `CLERK_JWT_ISSUER_DOMAIN` is not set, the app shows an "auth setup" screen after about 8 seconds instead of loading.

## Environment variables

No real values belong in this repository. The root `.env.example` and `frontend/.env.example` list the names with empty values.

| Name | Where it is set | Required | Purpose |
| --- | --- | --- | --- |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex dashboard environment variables | Required | Clerk issuer URL. `convex/auth.config.ts` uses it to trust Clerk JWTs. |
| `CLERK_WEBHOOK_SECRET` | Convex dashboard environment variables | Optional | Svix signing secret (`whsec_...`). `convex/http.ts` uses it to verify `/clerk-webhook` requests. |
| `CONVEX_DEPLOYMENT` | Root `.env.local`, written by `npx convex dev` | Optional (CLI) | Identifies the Convex deployment for the CLI. |
| `CONVEX_URL` | Root `.env.local` | Optional (CLI) | Convex deployment URL for CLI tooling. |
| `VITE_CONVEX_URL` | `frontend/.env.local` | Required | Convex deployment URL used by the React app. |
| `VITE_CLERK_PUBLISHABLE_KEY` | `frontend/.env.local` | Required | Clerk publishable key used by the React app. |
| `CLERK_TEST_EMAIL` | `frontend/.env.local` | Optional (e2e only) | Email of a Clerk test user for Playwright specs. |
| `CLERK_TEST_PASSWORD` | `frontend/.env.local` | Optional (e2e only) | Password of that Clerk test user. |

## Architecture

```
convex/            Backend: schema, server functions, auth helpers, HTTP routes, tests
  schema.ts        All tables (every business table has organizationId)
  auth.config.ts   Clerk JWT provider configuration
  http.ts          HTTP routes (Clerk webhook + /api/v1/* API key endpoints)
  lib/auth.ts      Identity, organization isolation, warehouse access, and role checks
  lib/activity.ts  Audit log, alerts, AI cache invalidation
  lib/stockLedger.ts  Transactional stock movement ledger & bin capacity checks
  *.test.ts        Backend tests
frontend/src/      React app (pages, components, contexts, hooks)
```

**Frontend context layers.** Data flows through three layers:

1. `OrganizationContext` tracks the signed-in user's current organization.
2. `ConvexDataContext` wraps the raw Convex queries and mutations.
3. `DataContext` is the null-safe layer the pages use. Its mutations return `string | null` (an error message, or `null` on success).

**Tenant isolation.** Every business table has an `organizationId`. Every Convex function authenticates through the helpers in `convex/lib/auth.ts` (`requireOrganization`, `requireOrgDoc`, `requireWarehouseAccess`, or `requireRole`). These helpers throw if the caller is not signed in, has no user record, belongs to a different organization, or lacks the required role.

## Roles

| Role | Permissions |
| --- | --- |
| `ADMIN` | Everything, including managing members on the Team page (`/team`), roles, API keys, webhooks, and org governance. |
| `MANAGER` | Create, edit and delete master data (warehouses, items, resources), approve cycle counts, and manage allocations. |
| `OPERATOR` | Read all data, update item status, allocate and deallocate items, transfer stock, pick/ship orders, and adjust resource stock. |

Every new user gets their own organization and is its `ADMIN`. An `ADMIN` can add an existing user to their organization by email on the Team page. Only users who are alone in an unused organization can be added this way.

## Scripts

Run from the repo root unless noted.

| Command | What it does |
| --- | --- |
| `npm run verify` | Full check: Convex typecheck, frontend lint, `tsc -b`, `vite build`, and Vitest. Run this before calling a change done. |
| `npm test` | Runs the Vitest backend tests (`vitest run`). |
| `npx playwright test` | Runs the end-to-end specs. Run from `frontend/`. Needs `CLERK_TEST_EMAIL` and `CLERK_TEST_PASSWORD`. |
| `npm run dev` | Starts the Vite dev server. Run from `frontend/`. |

Backend tests live in `convex/*.test.ts` (29 files, 488 tests) and cover auth, tenancy isolation, role & per-warehouse permissions, stock ledger conservation, migrations, custom fields, categories/units, lots/serials, barcodes, allocations, transfers, sales orders, cycle counts, PO workflows, work orders/BOM, valuation, integrations, notifications, governance, rate limiting, reports, and forecasting.

## Rebranding & design system

- **Brand configuration:** Edit `frontend/src/config/brand.ts` to change the application name, short name, tagline, support email, or accent color.
- **Design tokens:** See [docs/DESIGN.md](docs/DESIGN.md) and `frontend/src/index.css` for the Tailwind 4 `@theme` palette, typography (`Plus Jakarta Sans` + `IBM Plex Mono`), spacing, and light/dark mode variables.
- **Tenancy & security:** See [docs/TENANCY.md](docs/TENANCY.md) for organization isolation, `orgQuery`/`orgMutation` wrappers, and automated tenancy tests.
- **Extensibility:** See [docs/EXTENDING.md](docs/EXTENDING.md) for metadata-driven custom fields across entities and Convex schema limits.
- **Methodology:** See [METHODOLOGY.md](./METHODOLOGY.md) for details on allocation transactions, forecasts, and alert thresholds.

## Known limitations

- **Rate limits are fixed per-user quotas** (for example 60 allocations and 30 warehouse creations per minute, see `convex/lib/rateLimit.ts`). They are not configurable per organization.
- **End-to-end specs:** Public Playwright specs (`public-pages.spec.ts`, `accessibility-perf.spec.ts`) run against `npm run dev`. Authenticated specs (`authenticated.spec.ts`, `operations-and-admin.spec.ts`) require `CLERK_TEST_EMAIL` and `CLERK_TEST_PASSWORD`.

## Deploying to production

Development and production use separate Convex deployments and separate Clerk instances. Do not reuse dev keys or issuer URLs.

1. **Convex production deployment.** Run `npx convex deploy` (or use the Vercel build command below). Set `CLERK_JWT_ISSUER_DOMAIN` (and optionally `CLERK_WEBHOOK_SECRET`) on the production deployment in the Convex dashboard; environment variables are per deployment.
2. **Clerk production instance.** Create or promote a production instance in Clerk, add your domain, and create the JWT template named exactly `convex` again in that instance. Its issuer URL is different from the development one. Use its publishable key (`pk_live_...`) in the frontend. If you use the webhook, point the production Clerk webhook at `https://<your-deployment>.convex.site/clerk-webhook`.
3. **Frontend on Vercel.** Set `VITE_CONVEX_URL` (production deployment URL) and `VITE_CLERK_PUBLISHABLE_KEY` in the Vercel project's environment variables. The root `vercel.json` builds `frontend/` and serves `frontend/dist` with a single-page-app rewrite and long-lived caching for `/assets`. If you set the Vercel project root to `frontend/`, `frontend/vercel.json` is used instead.
4. **Optional: deploy backend and frontend together.** Create a Convex deploy key for the production deployment, add it to Vercel as `CONVEX_DEPLOY_KEY`, and set the Vercel build command to `npx convex deploy --cmd "npm run build"`. Convex then injects the production `VITE_CONVEX_URL` at build time.
5. **After deploying,** sign in once and confirm the app does not show the "auth setup" screen (that screen means the JWT template or issuer is wrong), then run through allocate and deallocate once.

Not covered yet: uptime monitoring and backups beyond Convex's own.

## License

Released under the MIT License. See [LICENSE](LICENSE).
