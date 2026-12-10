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

- [x] **Verify the authenticated happy path end-to-end** — done in v0.14.13–0.14.14.
      Logged in as `demo@aicrm.com` and drove the real browser: all 5 sections and 27
      sub-tabs render, lazy panels resolve (Vault, Audit Log, Help Center bodies
      verified), console clean. API sweep covers **54/54** routes including dynamic
      segments, and a safety-gated CRUD cycle (create→read→update→persist→delete→gone)
      ran against contacts/tasks/campaigns with zero test records left behind. Evidence
      in `QA.md`.
- [x] **Consolidate the remaining per-route session plumbing.** Done in
      v0.14.21–0.14.22. Migrated every route that filters on `brokerageId` to
      `requireBrokerageSession()`, whose narrowed type makes the undefined-filter
      hazard unrepresentable. This turned up a **live cross-tenant IDOR** on
      `/api/secrets/[id]` and `/api/properties/[id]` (see CHANGELOG). The two routes
      still using the raw session (`/api/campaigns`, `/api/contacts`) scope through
      `sessionTenantId()` and do not filter on `brokerageId`, so that hazard does not
      apply to them.
- [x] **Campaign scheduler** — done in v0.14.26. The fetch step was a stub returning
      `[]` and its dispatched event had **no handler**; both are now real. Atomic
      claim prevents double-sends, status is written honestly. Still needs real
      delivery providers before it can actually send (next item).
- [x] **Local model bridge** — done in v0.14.25. `src/lib/llm/local-bridge.ts`, an
      OpenAI-compatible HTTP adapter for Hermes Agent / OpenClaw, with a liveness
      probe. Explicit selection now works; auto-routing deliberately still avoids
      them (they are agents, not interchangeable completion endpoints).
- [ ] **Campaign / workflow execution-log visibility (GHL A4)** — the top unblocked
      competitor gap. `CampaignExecutionLog` rows already carry honest per-step
      outcomes (`queued/processing/completed/failed`, `error`, `executedAt`) written
      by the v0.14.26 scheduler. Missing is the surface: an API route + UI panel in
      `CampaignManager` (and a dashboard entry) that answers **"why did nothing
      happen?"** with concrete reasons — paused campaign, lead has no email/phone,
      delivery provider unconfigured, step skipped, claim lost to another worker.
      Non-destructive; schema is already in place.
- [ ] **SMS/Email delivery providers** — `src/lib/delivery/{resend,twilio}.ts` are
      placeholders. `resend`, `twilio` are already dependencies; wire the real clients.
      **This is now the only gap between the scheduler and real sends.** Blocked on
      credentials (API keys).

## 🟡 P2 — Quality & Polish

### Competitor-synthesis follow-ons (after execution logs)

- [ ] **kvCORE "automated vs manual actions" dashboard card** — single metric: what
      share of the business runs on automation. Cheap win once the execution-log
      query exists.
- [ ] **BoomTown-style operational reporting (R4/R5)** — agent accountability and
      follow-up compliance views.
- [ ] **Lead scoring (C10)** and **saved segments (C1)**.
- [ ] **Unified Inbox density verification vs Follow Up Boss** — measure first, then
      adjust only where a real information-density gap exists.
- [ ] **HubSpot-style craft pass** — empty states, contextual tooltips on icon
      buttons, first-run onboarding. Not new features; makes existing ones legible.

> **Advanced-toggle doctrine:** AI Avatar Video, Investment Calculators + Document
> Vault, AgentCore Console / Agent Studio, and Lead Map / Foreclosures / Objection
> Handling stay behind the `advanced` switch. Never delete them; never put them in
> the standard (parity) view.

- [ ] **Decide what to do with the prototype SPA in `public/`.** Verified 2026-12-08:
      `public/` contains a complete second CRM interface — `index.html` (116 lines),
      `app.js` (20 KB, includes its own agent roster and business logic), `styles.css`
      (4.6 KB) — plus `server.js`, a 19-line static server that serves them on port 4173
      and prints `AICRM running at http://localhost:4173` as though it were the product.

      **Confirmed reachable through the real app:** `GET /aicrm/app.js`,
      `/aicrm/styles.css`, `/aicrm/index.html` all return **200** from the running Next
      server. `public/` is Next's static asset directory, so a leftover prototype UI is
      publicly reachable in any deployment of the real thing.

      **Not** present in `.next/standalone/public/`, so it does not ship via
      `scripts/start-standalone.mjs` — only via `next dev` / `next start`.

      Deliberately NOT archived: commit `5e27002` says "Retain WIP", so keeping it was
      an explicit decision and is not mine to reverse silently. The open question is
      whether a second, competing CRM UI should be publicly reachable at all. Options:
      move to `archive/prototype-spa/` (and drop `start:proto`), or relocate outside
      `public/` so it stops being served while staying in-tree.

- [ ] **Do NOT delete `KernelHealth` / `MemoryEntry` in `src/lib/hypernexus/client.ts`**
      despite tooling flagging them as unused exports. Investigated 2026-12-08 and
      they are **load-bearing**: `KernelHealth` is the return type of
      `hypernexusHealth()` and the target of its `isKernelHealth` type guard;
      `MemoryEntry` is the parameter type of `hypernexusMemoryAdd()`. Both must be
      exported so callers can name them — removing them forces `any` or inline types,
      a regression. If a cleanup pass ever touches this file, verify against the
      signatures first.

      **Why this signal keeps recurring (root cause, found 2026-12-08):** Knip is not
      a dependency of this project at all — not in `dependencies`, not in
      `devDependencies`, not in `node_modules`, and there is no `knip.json` or `knip`
      key in `package.json`. The `knip:export` advisories come from the editor's
      bundled analysis tooling running with **default** config, which does not model
      Next.js file-based routing. Anything exported from a module and referenced only
      through a Next convention (an Inngest function registered in `route.ts`, an API
      route handler) reads as "unused" to it. `campaignStepExecutor` is correctly
      registered at `src/app/api/inngest/route.ts` and has been flagged repeatedly.

      Do **not** add a `knip.json` to "fix" this — the project does not run Knip, so
      that would be unused config. The correct response to this signal is to verify
      against the signatures and the registration site, then move on.

- [x] **Build validation is ON** — this item was stale. `next.config.ts` has those
      lines **commented out**, so `next build` does type-check and lint (every build in
      0.14.14–0.14.19 logged "Linting and checking validity of types ..."). The
      original disable was justified by `prisma/seed.ts` drift; that no longer holds.
      Keep it on — if `seed.ts` drifts again, fix or exclude THAT file.
- [x] **Silence the `jose` Edge-Runtime build warnings.** Resolved. Verified
      2026-12-08 against a full `next build`: **zero** `jose` / Edge-Runtime warnings
      in the output (`grep -icE "jose" buildR.log` → 0). Not re-fixed here — the
      underlying issue was already addressed and only this line lagged behind.
- [x] **`next start` vs `output: standalone`** — decided. **`npm start`** runs
      `scripts/start-standalone.mjs`, which stages `.next/static` + `public/` and serves
      `.next/standalone/server.js`. That staging is load-bearing: `next build` copies
      neither tree into the standalone output, so raw `server.js` serves an unstyled
      skeleton while its logs look healthy. `npm run start:next` is kept only for parity.
- [x] **4 unused-var lint warnings** — `prisma/seed.ts` (`tags`, `city`, `state`) and
      `src/app/api/contacts/[id]/route.ts` (`tags`). Resolved. Verified 2026-12-08:
      `npx eslint src prisma` exits **0 with zero output** across the whole project,
      not just these files.
- [x] **Dashboard consolidation** — done in v0.14.10. `src/app/page.tsx` is now a
      66-line shell delegating to `DashboardShell`, which unites all 23 previously
      unreachable components across 5 value-ranked sections (27 sub-tabs), code-split
      per tab. Verified rendering in a real browser (v0.14.13).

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
