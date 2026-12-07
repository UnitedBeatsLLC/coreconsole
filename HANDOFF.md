# HANDOFF — 2026-12-06 (Session 6)

> **Successor models start here.** The previous handoff in this file described v0.4.0
> from 2026-08-12 and was roughly ten releases stale. This one reflects the tree as
> measured today (v0.14.1).

## The bug class that mattered most this session

Tenant scoping was implemented **three different ways** across the API surface, and
two of them were wrong — both **silently**. No exception, no 5xx, no failing test.
Only the data was wrong. That is the thing to carry forward: in a multi-tenant app,
scoping bugs do not announce themselves.

1. **Cross-tenant IDOR** — `/api/workflows`, `/api/funnels`, `/api/social/oauth`,
   `/api/social/posts` read `tenantId` from the query string or request body. Any
   authenticated caller could read or write another brokerage's data by editing one
   parameter.
2. **Wrong id space** — `/api/campaigns` and `/api/hypernexus/workflows` used
   `where: { tenantId: session.brokerageId }`. `Tenant.id` and `Brokerage.id` are
   different id spaces (`Brokerage.tenantId` is the FK). Those queries matched
   **nothing**, so campaigns and workflows looked permanently empty; the POST paths
   wrote orphans no query could find.

The correct chain — `session → brokerageId → brokerage.tenantId` — was already in
`/api/contacts`. It is now `src/lib/auth/tenant.ts`, the single source of truth, with
`tenantForRequest()` returning `403` when a request names a different tenant. 9
regression tests in `src/lib/auth/tenant.test.ts` assert *which* tenant is selected.

**Rule for the next agent:** when you see `session.brokerageId` assigned to a field
named `tenantId`, that is a bug. They are different id spaces.

## Other things that were wrong (all fixed)

1. **The service was dead.** `localhost:3010/aicrm` returned `000` while two Edge tabs
   pointed at it. Not a code bug — the working copy had **no `node_modules`, no
   `.next`, and no `.env`**. Check that first before assuming a regression.
2. **`npm install` could not complete** — `ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION`.
   Node's OpenSSL offers TLS 1.3 and something in this box's network path rejects it.
   TLS 1.2 is fine. **Workaround: `NODE_OPTIONS=--tls-max-v1.2`.**
3. **`npm run lint` was 100% broken** — `TypeError: nextVitals is not iterable`.
   `eslint-config-next` still publishes legacy eslintrc modules; fixed with `FlatCompat`.
4. **`GET /aicrm` served the dashboard shell unauthenticated** while every other
   protected route redirected. Next.js does not dispatch the regex middleware matcher
   to the bare basePath root. Fixed with a literal `'/'` matcher entry.

### Wrong hypothesis I burned time on, so you don't

The unauthenticated root looked like a static Full Route Cache problem —
`x-nextjs-cache: HIT`, `x-nextjs-prerender: 1`, `s-maxage=31536000`. It was not.
`export const dynamic = 'force-dynamic'` removed those headers and left the `200`
intact. The cache was a symptom. The cause is matcher dispatch.

## Runtime configuration

- **URL: `http://localhost:3010/aicrm`** — the `/aicrm` basePath is set in
  `next.config.ts` and applies in prod AND dev.
- **Port 3000 is RESERVED** for the original RealEstateCRM
  (`workspace/realestatecrm`). Do not bind it and do not kill that process.
- `.env` was regenerated this session (gitignored — a fresh clone needs its own).
- Demo login: `demo@aicrm.com` / `demo-password` (verified working this session).

## Verification baseline (all green, 2026-12-06, v0.14.1)

| Check | Result |
|-------|--------|
| `npx vitest run` | 59/59 tests, 8 files |
| `npx eslint` | 0 errors, 4 warnings (unused-var, benign) |
| `npx tsc --noEmit` | 0 errors |
| `npm run build` | 51 routes, middleware manifest populated |
| `scripts/qa-audit.mjs` | PASS — 7 pages + 27 API routes, 0 errors/exceptions/gaps |
| Cross-tenant probe | spoofed-tenant → 403 on all 4 previously-vulnerable routes |

```bash
NODE_OPTIONS=--tls-max-v1.2 node scripts/qa-audit.mjs --base http://localhost:3010/aicrm
```

## Things deliberately NOT verified yet

- **The authenticated happy path.** The audit is intentionally unauthenticated — it
  proves the gate holds. It does not prove the 33 components and 51 API routes work
  with a real session and real data. Next session: log in and re-run with a cookie.
- **`next start` vs `output: 'standalone'`.** Mismatched; it serves correctly but
  `node .next/standalone/server.js` is the supported path for deploys.
- **Delivery providers.** `src/lib/delivery/{resend,twilio}.ts` are stubs.

## Landmines

- `next.config.ts` sets `typescript.ignoreBuildErrors: true` and
  `eslint.ignoreDuringBuilds: true`, so **`next build` neither type-checks nor lints**.
  Both are clean right now, but run `npx tsc --noEmit` explicitly.
- Build races on a busy box can fail `collect page data` with EPERM. Retry serially.
  This machine runs many agent processes.

## Git state at handoff

- `main` == `origin/main`, pushed. Parent workspace submodule pointer clean.
- `origin/jules-3434254056450392757-d9850c0f` is fully merged (0 ahead, empty diff).
- Commits this session:
  - `8ec3248` fix(lint): ESLint 9 flat-config bridge + version governance → 0.14.0
  - `6d55159` fix(auth): close unauthenticated access to dashboard root + CDP audit
  - `60d5ff6` docs(governance): reconcile every doc against the measured tree
  - `8fd5989` fix(security): close cross-tenant IDOR + wrong-id-space lookups → 0.14.1
  - `c430238` chore(version): bump to 0.14.1

## State for next session

- **Version:** 0.14.1 (`VERSION.md` is the single source of truth)
- **Next priorities (see TODO.md):** authenticated end-to-end sweep (P1), consolidate
  the ~35 routes that still hand-roll `getSession()` (P1), wire real delivery providers
  (P1), re-enable build type-checking (P2), dashboard consolidation (P2).

> **Successor models start here.** The previous handoff in this file described v0.4.0
> from 2026-08-12 and was roughly ten releases stale. This one reflects the tree as
> measured today.

## What was actually wrong when this session started

Three things were broken that the repo looked fine for:

1. **The service was dead.** `localhost:3010/aicrm` returned `000` while two Edge tabs
   were pointed at it. Not a code bug — the working copy had **no `node_modules`, no
   `.next`, and no `.env`**. Anyone resuming this project should check that first
   before assuming a regression.
2. **`npm install` could not complete.** It failed with
   `ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION`. Characterized rather than guessed: Node's
   OpenSSL offers TLS 1.3 and something in this box's network path rejects it with a
   protocol-version alert. TLS 1.2 is fine (curl returns 200; `tls.connect` forced to
   `TLSv1.2` succeeds; the default handshake fails). **Workaround:
   `NODE_OPTIONS=--tls-max-v1.2`** for any npm/Next command here.
3. **`npm run lint` was 100% broken** — `TypeError: nextVitals is not iterable` before
   ESLint read a single file.

## Security finding worth remembering (P0, fixed)

`GET /aicrm` served the full 24 KB dashboard shell to **unauthenticated** visitors,
while every other protected route correctly redirected to login.

The mechanism is genuinely non-obvious and the obvious answer is wrong:

- The middleware matcher `/((?!_next/static|_next/image|.*\..*).*)` compiles to a
  pattern whose post-basePath segment is **optional**, and Next.js does not dispatch
  that matcher to the bare basePath root. Verified against a running build:
  `/aicrm/contacts`, `/aicrm/dashboard`, and even `/aicrm/nonexistent-page` all `307`'d
  to login, while `/aicrm` exactly returned `200`.
- The matcher regexp **does** match `/aicrm` when tested standalone in Node. So this is
  Next's matcher dispatch, not an exclusion written into the pattern.
- **Wrong hypothesis I burned time on, recorded so you don't:** the static Full Route
  Cache serving ahead of the gate. `x-nextjs-cache: HIT` looked damning. But
  `export const dynamic = 'force-dynamic'` removed that header and left the `200`
  intact. The cache was a symptom, not the cause.

Fix: add the literal `'/'` to `matcher` alongside the regex. No data was ever exposed —
every API that page calls returns `401` unauthenticated — the leak was the shell.

## Runtime configuration

- **URL: `http://localhost:3010/aicrm`** — the `/aicrm` basePath is set in
  `next.config.ts` and applies in prod AND dev.
- **Port 3000 is RESERVED** for the original RealEstateCRM
  (`workspace/realestatecrm`). Do not bind it and do not kill PID on it.
- `.env` was regenerated this session from `.env.example` (fresh random
  `ENCRYPTION_SECRET`, `JWT_SECRET`, `MCP_TOKEN`; `APP_URL=http://localhost:3010`).
  It is gitignored — a fresh clone needs its own.
- Demo login: `demo@aicrm.com` / `demo-password`
- HyperNexus kernel expected at `http://127.0.0.1:7778` (was live this session).

## Verification baseline (all green, 2026-12-06)

| Check | Result |
|-------|--------|
| `npx vitest run` | 50/50 tests, 7 files |
| `npx eslint` | 0 errors, 4 warnings (unused-var, benign) |
| `npx tsc --noEmit` | 0 errors |
| `npm run build` | 51 routes, middleware manifest populated |
| `scripts/qa-audit.mjs` | PASS — 7 pages + 27 API routes, 0 errors/exceptions/gaps |

Reproduce the security sweep any time:

```bash
NODE_OPTIONS=--tls-max-v1.2 node scripts/qa-audit.mjs --base http://localhost:3010/aicrm
```

## Things that are deliberately NOT verified yet

Be honest about this rather than assuming coverage:

- **The authenticated happy path.** The audit is intentionally unauthenticated — it
  proves the gate holds. It does **not** prove the 33 components and 51 API routes work
  with a real session and real data. Next session should log in and re-run the sweep
  with a session cookie.
- **`next start` vs `output: 'standalone'`.** The server warns these are mismatched.
  It does serve correctly (pages + chunks 200), but `node .next/standalone/server.js`
  is the supported path and is what a container deploy should copy.
- **Delivery providers.** `src/lib/delivery/{resend,twilio}.ts` are stubs. The
  campaign scheduler exists but has nothing to send through.

## Landmines for the next agent

- `next.config.ts` sets `typescript.ignoreBuildErrors: true` and
  `eslint.ignoreDuringBuilds: true`, so **`npm run build` neither type-checks nor
  lints**. Both are clean right now, but the build will silently ship a type error if
  one is introduced. Run `npx tsc --noEmit` explicitly.
- `prisma/seed.ts` is the file that motivated the above (older schema shape). tsconfig
  includes `**/*.ts` so it *is* type-checked when you run `tsc` directly — and it
  currently passes.
- The `dummyTenantId = "tenant-123"` in `src/app/page.tsx` is a leftover from local MVP
  testing that reaches production. Every child component scopes queries by it. P1.
- Build races on a busy box can fail `collect page data` with EPERM. Retry serially;
  the code is fine. This machine runs many agent processes.

## Git state at handoff

- `main` == `origin/main`, pushed. Submodule pointer in the parent workspace is clean.
- `origin/jules-3434254056450392757-d9850c0f` is **fully merged** (0 commits ahead,
  empty diff) — no feature branches carry unmerged work.
- Commits this session (all pushed):
  - `8ec3248` fix(lint): ESLint 9 flat-config bridge + version governance → 0.14.0
  - `6d55159` fix(auth): close unauthenticated access to dashboard root + CDP audit
  - (docs commit) v0.14.0 documentation governance

## State for next session

- **Version:** 0.14.0 (`VERSION.md` is the single source of truth)
- **Next priorities (see TODO.md):** kill the hardcoded tenant (P1), authenticated
  end-to-end sweep (P1), wire real delivery providers (P1), re-enable build
  type-checking (P2), dashboard consolidation (P2).
