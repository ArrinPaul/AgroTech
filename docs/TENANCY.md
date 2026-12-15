# Multi-Tenancy & Authorization Architecture

StockLedger enforces strict organization-level isolation across every Convex table and public function.

## 1. Schema Rules

Every business table in `convex/schema.ts` must carry:
- `organizationId` (`v.id("organizations")`)
- `.index("by_organization", ["organizationId"])`

**Allowlist** (enforced by `convex/tenancyGuard.test.ts`):
- `users`: root user directory (`organizationId` is optional during initial Clerk sign-up onboarding; indexed by `by_organization`).
- `organizations`: root tenant table.
- `rateLimits`: global per-user/action rate-limit buckets (`by_key`).

## 2. Function Wrappers (`convex/lib/orgFunctions.ts`)

All business Convex queries and mutations use `orgQuery` and `orgMutation` instead of raw `query` / `mutation`.

Before any handler executes, the wrapper:
1. Verifies the Clerk JWT via `requireUser(ctx)` (rejects unauthenticated callers).
2. Verifies `user.organizationId` is present (rejects users without an organization).
3. If `args.organizationId` is supplied, verifies `args.organizationId === user.organizationId` (never trusts client-supplied `organizationId` alone).
4. Checks `roles` (default `ALL_ROLES`, or `MANAGE_ROLES` / `["ADMIN"]`).
5. Loads `warehousePermissions` once for non-`ADMIN` users and attaches:
   - `ctx.orgId`, `ctx.user`, `ctx.role`
   - `ctx.getOrgDoc(table, id, label)` — loads a document and verifies `doc.organizationId === ctx.orgId`
   - `ctx.canAccessWarehouse(warehouseId, mode)` / `ctx.requireWarehouse(warehouseId, mode)`

**Allowlist for raw `query`/`mutation`:**
- `convex/auth.ts` (Clerk sign-in & onboarding `createOrGetUser`)
- `convex/organizations.ts` (`createOrganization`, `listOrganizations`)
- `convex/rateLimiting.ts` (`getRateLimitStatus`)
- `convex/http.ts` (Svix-signed Clerk webhook & Bearer API key HTTP endpoints)

## 3. Automated Verification

`convex/tenancyGuard.test.ts` and `convex/tenancy.test.ts` verify:
- Every non-allowlisted table has `organizationId` and `by_organization`.
- Every business module uses `orgQuery` / `orgMutation`.
- Unauthenticated and no-org callers are rejected.
- Cross-organization `get`, `list`, `update`, and `delete` calls never leak data or counts.
- Warehouse-restricted users cannot read or write unauthorized warehouses.
