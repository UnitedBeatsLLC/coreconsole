# Short-Term TODOs

> Refreshed 2026-12-06 from the running build (v0.14.1), not from memory.
> Anything marked ✅ was verified this session against a live server or a green test run.

## 🔴 P0 — Done This Session

### v0.14.1
- [x] **Cross-tenant IDOR closed** — `/api/workflows`, `/api/funnels`,
      `/api/social/oauth`, `/api/social/posts` took `tenantId` from query/body, so any
      authenticated caller could read/write another brokerage's data. Now derived
      from the verified session; a mismatched client tenant is `403`. Live-proven.
- [x] **Wrong-id-space tenant lookups fixed** — `/api/campaigns` and
      `/api/hypernexus/workflows` used `tenantId: session.brokerageId` (Tenant.id vs
      Brokerage.id), so those lists were silently always empty and the write paths
      created orphans. Both now use the shared resolver.
- [x] **`src/lib/auth/tenant.ts`** — one canonical tenant-resolution path for every
      route, plus 9 regression tests that assert *which* tenant gets selected.
- [x] **Hardcoded `tenant-123` removed from `src/app/page.tsx`** (was P1) — resolved
      server-side from the JWT now.

### v0.14.0
- [x] **Restore the service** — `:3010` was dead (no `node_modules`, no `.next`, no `.env`).
- [x] **Fix `npm install`** — `ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION`; TLS 1.2 workaround.
- [x] **Fix `npm run lint`** — `TypeError: nextVitals is not iterable`; FlatCompat bridge.
- [x] **Close unauthenticated access to `/aicrm`** — middleware matcher skipped the bare
      basePath root. Fixed with an explicit `'/'` matcher.

## 🟠 P1 — Next Up

- [ ] **Verify the authenticated happy path end-to-end.** The audit is deliberately
      unauthenticated (it asserts the guard). Log in with `demo@aicrm.com` /
      `demo-password` and re-run `scripts/qa-audit.mjs` with a session cookie so the
      33 components and 51 API routes are exercised with data flowing, not just gated.
- [ ] **Consolidate the remaining per-route session plumbing.** `src/lib/auth/tenant.ts`
      now covers tenant resolution, but ~35 route files still hand-roll
      `getSession()` + brokerage lookups. One `requireSession()` helper would remove a
      whole class of half-guarded handlers (see the pi-lens note that some routes use
      `getSession` without a uniform guard pattern).
- [ ] **Campaign scheduler** — `src/lib/inngest/functions/campaign-scheduler.ts` exists
      but the delivery providers are stubs. Needs a real send path before it is useful.
- [ ] **SMS/Email delivery providers** — `src/lib/delivery/{resend,twilio}.ts` are
      placeholders. `resend`, `twilio` are already dependencies; wire the real clients.
- [ ] **Local model bridge** — HTTP adapter for Hermes Agent / OpenClaw (UI present).

## 🟡 P2 — Quality & Polish

- [ ] **Turn build validation back on.** `next.config.ts` sets
      `typescript.ignoreBuildErrors: true` and `eslint.ignoreDuringBuilds: true`, so
      `next build` neither type-checks nor lints. Currently clean (`tsc --noEmit` = 0
      errors, `npx eslint` = 0 errors) — so the training wheels can come off. The
      stated reason was `prisma/seed.ts` type drift; fix or exclude that file
      explicitly rather than silencing the whole build.
- [ ] **Silence the `jose` Edge-Runtime build warnings.** Build emits
      "A Node.js API is used (CompressionStream) which is not supported in the Edge
      Runtime" from `jose/dist/webapi/lib/deflate.js`. Non-fatal, but it is noise that
      trains people to ignore build output.
- [ ] **`next start` vs `output: standalone`** — the server warns that
      `next start` does not work with `output: 'standalone'`. It does serve correctly
      (verified: pages + chunks 200), but `node .next/standalone/server.js` is the
      supported path and is what a container/systemd deploy should use. Pick one and
      make `npm start` match it.
- [ ] **4 unused-var lint warnings** — `prisma/seed.ts` (`tags`, `city`, `state`) and
      `src/app/api/contacts/[id]/route.ts` (`tags`). Harmless, cheap to clear.
- [ ] **Dashboard consolidation.** `src/app/page.tsx` renders 5 top-level managers
      while 33 components exist. Rank by value and fold the low-traffic ones into
      grouped tabs so the highest-value capability is the easiest to reach.

## ✅ Completed (Session 2026-08-13, v0.5.0)

- [x] **MCP server** — `/api/mcp` exposes 10 CRM tools to external AI agents (JSON-RPC 2.0, MCP spec)
- [x] **Workflow engine** — conditional if/then automation (5 triggers, 5 actions)
- [x] **Workflow Builder UI** + **HyperNexus Guide UI**
- [x] Inbound communications endpoint (fires `communication_received` workflows)
- [x] Expanded NL intents (list_properties, list_tasks, get_contact)
- [x] MCP_TOKEN auth for external agents

## ✅ Completed (Session 2026-08-12, v0.4.0)

- [x] Expand Prisma schema + migration
- [x] Authentication (JWT + bcrypt, login/register/logout/me)
- [x] Contact management (CRUD + search + filters + pagination + detail page)
- [x] CSV import/export
- [x] Router vault integration + tiered fallbacks
- [x] **Actual LLM execution** (OpenAI/Anthropic/Gemini/DeepSeek/Qwen)
- [x] **HyperNexus workflow engine** (NL commands → CRM actions)
- [x] **Pipeline kanban** (drag-and-drop)
- [x] **Task management** (CRUD + priorities + completion)
- [x] **Property management** (MLS CRUD + UI)
- [x] **Team management** (invites + commission + roles)
- [x] **Campaign management** (drip steps + activate/pause)
- [x] **Email verification** (token-based)
- [x] **Password reset** (forgot/reset flows)
- [x] **Social OAuth** (connect/callback for 5 platforms)
- [x] **Rate limiting** (auth, router, HyperNexus)
- [x] **PostgreSQL support** (adapter auto-select)

## Verification Baseline (2026-12-06, v0.14.1)

| Check | Result |
|-------|--------|
| `npx vitest run` | ✅ 59/59 tests, 8 files |
| `npx eslint` | ✅ 0 errors, 4 warnings |
| `npx tsc --noEmit` | ✅ 0 errors |
| `npm run build` | ✅ 51 routes, middleware manifest populated |
| `scripts/qa-audit.mjs` | ✅ PASS — 7 pages + 27 API routes |
| Cross-tenant IDOR probe | ✅ spoofed-tenant → 403 on all 4 previously-vulnerable routes |

## Telephony & Verification Backlog

- [ ] Implement database tables for telephony states, call logs, and transcriptions.
- [ ] Open WebRTC websocket endpoints for bi-directional audio streams.
- [ ] Connect the upcoming LEADG AI voice dialer architecture.
- [ ] Complete frontend visual verification using Playwright.

## Dashboard Consolidation (quantified 2026-12-08 via `knip`)

The dashboard fragmentation noted in ROADMAP is now **measured**, not estimated:
`knip` reports **28 unused files**, of which **24 are `src/components/*.tsx`** out of
33 on disk. These are components that exist and compile but are never imported by any
page — features built and then never wired into the UI.

Representative orphans (see `npx knip` for the full list):
`AgentAuditPanel`, `ApprovalQueue`, `AssistantPanel`, `CampaignManager`, `ContactList`,
`CoworkDashboard`, `EngineSelector`, `HelpCenter`, `HelpChat`, `HyperNexusConsole`,
`HyperNexusDashboard`, `HyperNexusGuide`, `ListingStatusPanel`, `OnboardingTour`,
`PipelineBoard`, `PropertyManager`, `SegmentsPage`, `SwarmConsole`, `TaskManager`.

Decision for now: **do not delete them.** The directive is nondestructive cleanup, and
these represent real feature work. The task is to either mount them in a consolidated
dashboard or archive them with a note saying what they were for — not to silently drop
work.

- [ ] Decide per component: mount in the unified dashboard, or archive with intent notes.
- [ ] Reduce the 33 → the set that is genuinely reachable from navigation.
- [ ] Add a `knip` check to CI so a component that stops being imported is noticed
      immediately, not months later.

## Dependency hygiene (2026-12-08)

Two phantom dependencies found — imported but never declared, working only via hoisting
from another package's transitive tree. Both fixed (`@eslint/eslintrc`, `dotenv`).

- [ ] Wire `resend` / `twilio` for real delivery (the stubs are ready; the packages are
      pre-declared so this is a code edit, not a deploy-time install).
- [ ] Keep `knip` exemptions in `knip.jsonc` commented. A bare `ignoreDependencies`
      list is what a future maintainer will "clean up" into a broken build.
