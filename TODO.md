# Short-Term TODOs

> Refreshed 2026-12-06 from the running build (v0.14.0), not from memory.
> Anything marked ✅ was verified this session against a live server or a green test run.

## 🔴 P0 — Done This Session (v0.14.0)

- [x] **Restore the service** — `:3010` was dead (no `node_modules`, no `.next`, no `.env`).
      Rebuilt and verified live; all `_next` chunks resolve 200.
- [x] **Fix `npm install`** — `ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION`. Node's OpenSSL
      offers TLS 1.3 and the network path rejects it; TLS 1.2 works. Workaround:
      `NODE_OPTIONS=--tls-max-v1.2`.
- [x] **Fix `npm run lint`** — `TypeError: nextVitals is not iterable`. `eslint-config-next`
      publishes legacy eslintrc modules; migrated `eslint.config.mjs` to `FlatCompat`.
- [x] **Close unauthenticated access to `/aicrm`** — the dashboard root bypassed the
      middleware gate (Next does not dispatch the regex matcher for the bare basePath
      root). Fixed with an explicit `'/'` matcher.

## 🟠 P1 — Next Up

- [ ] **Remove the hardcoded `dummyTenantId` from `src/app/page.tsx`.** It is
      `"tenant-123"` and it reaches the shipped dashboard. Every child component
      (`WorkflowManager`, `FunnelBuilder`, `SocialStudio`) scopes its queries by it, so
      it must come from the verified JWT instead. This is a tenant-isolation correctness
      bug, not just cosmetics — the auth guard is the only thing keeping it harmless.
- [ ] **Verify the authenticated happy path end-to-end.** This session's audit is
      deliberately unauthenticated (it asserts the guard). Log in with
      `demo@aicrm.com` / `demo-password` and re-run `scripts/qa-audit.mjs` with a
      session cookie so the 33 components and 51 API routes are exercised with data
      flowing, not just gated.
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

## Verification Baseline (2026-12-06)

| Check | Result |
|-------|--------|
| `npx vitest run` | ✅ 50/50 tests, 7 files |
| `npx eslint` | ✅ 0 errors, 4 warnings |
| `npx tsc --noEmit` | ✅ 0 errors |
| `npm run build` | ✅ 51 routes, middleware manifest populated |
| `scripts/qa-audit.mjs` | ✅ PASS — 7 pages + 27 API routes |

## Telephony & Verification Backlog

- [ ] Implement database tables for telephony states, call logs, and transcriptions.
- [ ] Open WebRTC websocket endpoints for bi-directional audio streams.
- [ ] Connect the upcoming LEADG AI voice dialer architecture.
- [ ] Complete frontend visual verification using Playwright.
