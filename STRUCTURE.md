# Project Structure Map

> Last updated: 2026-12-06 | Version: 0.14.0
> Counts below were measured from the working tree this session, not carried forward.

## Repository

| Property | Value |
|----------|-------|
| **Remote URL** | `https://github.com/UnitedBeatsLLC/coreconsole.git` |
| **Default Branch** | `main` |
| **Parent** | Submodule of `github.com/robertpelloni/workspace` (gitdir `../.git/modules/coreconsole`) |
| **Framework** | Next.js 15.5.27 + TypeScript 5 + Tailwind CSS 4 |
| **Base path** | `/aicrm` (prod AND dev — see `next.config.ts`) |
| **Runtime URL** | `http://localhost:3010/aicrm` |
| **Reserved** | Port **3000** belongs to the original RealEstateCRM — never bind or kill it |

> **Correction (2026-12-06):** earlier revisions of this file recorded the remote as
> `RealEstateCRMLLC/aicrm` and a dev port of `3001`/`3007`. The actual `origin` is
> `UnitedBeatsLLC/coreconsole`, and the app is served on **3010**.
>
> **Correction (2026-12-08):** the note above that `package.json`'s `-p 3007` "disagrees"
> with DEPLOY.md's 3010 was wrong — they are two different ports for two different
> contexts, not drift. **3007 is the dev port** (moved off 3001 in v0.13.1 to avoid
> colliding with LeadG); **3010 is production** (`APP_URL`). Both are now labelled in
> `DEPLOY.md`. Do not merge them.

## Branch Inventory

| Branch | Status |
|--------|--------|
| `main` | **Active** — v0.14.0, in sync with `origin/main` (0 ahead / 0 behind) |
| `origin/jules-3434254056450392757-d9850c0f` | Fully merged into `main` — 0 commits ahead, empty diff. Nothing left to reconcile. |

No other remote branches carry unmerged work.

## Submodules

- **None** (this repo is itself a submodule of the parent workspace).

## Measured Inventory (2026-12-06)

| Artifact | Count | (STRUCTURE.md previously claimed) |
|----------|-------|-----------------------------------|
| React components | **33** | 8 |
| API routes (`route.ts`) | **51** | 30 |
| Pages (`page.tsx`) | **7** | — |
| `src/lib` modules | **32** | 8 |
| Prisma models | **38** | 17 |
| Test files / tests | **7** / **50** | — / 42 |

## File Layout (v0.14.0)

```
coreconsole/
├── .env / .env.example          # Env config (DB, secrets, email, OAuth) — .env NOT tracked
├── VERSION.md                   # ⭐ SINGLE SOURCE OF TRUTH for the version string
├── VERSION                      # Mirror of VERSION.md
├── package.json                 # Mirror of VERSION.md (version field)
├── prisma.config.ts             # Prisma 7 datasource wiring (driver adapters)
├── next.config.ts               # basePath /aicrm, output:standalone, turbopack root pin
├── eslint.config.mjs            # ESLint 9 flat config via FlatCompat bridge
├── vitest.config.mts
├── scripts/
│   ├── qa-audit.mjs             # ⭐ CDP route/console/network/auth-guard audit
│   ├── demo-prewarm.mjs         # T-60 demo pre-flight (GO/NO-GO)
│   ├── seed-demo.mjs            # Idempotent demo dataset reset
│   └── demo-screenshots.mjs     # Headless capture for deck fallback
├── prisma/
│   ├── schema.prisma            # 38 models
│   ├── seed.ts
│   └── migrations/
├── src/
│   ├── middleware.ts            # ⭐ JWT auth gate (src/middleware.ts, NOT proxy.ts)
│   ├── instrumentation.client.ts# fetch basePath shim, loaded in root layout
│   ├── app/
│   │   ├── page.tsx             # Root dashboard (5 managers) — see P1 tenant TODO
│   │   ├── layout.tsx / globals.css
│   │   ├── (auth)/              # login, register, forgot-password, reset-password
│   │   ├── contacts/            # list + [id] detail
│   │   └── api/                 # 51 route handlers
│   ├── components/              # 33 components
│   └── lib/
│       ├── auth/                # jwt.ts, password.ts + tests
│       ├── db/prisma.ts         # driver adapter auto-select (libsql/pg)
│       ├── encryption.ts        # AES-256-GCM vault crypto
│       ├── rate-limit.ts        # in-memory limiter
│       ├── mailer.ts / delivery/{resend,twilio}.ts
│       ├── llm/providers.ts     # OpenAI/Anthropic/Gemini/DeepSeek/Qwen
│       ├── hypernexus/          # engine, swarm, tools, workflows, client
│       ├── mcp/server.ts        # MCP tool surface for external agents
│       ├── agents/              # campaigns, contentCreator, enrichment, swarm-coordinator
│       ├── ai/engine.ts / assistant.ts
│       ├── inngest/             # client + campaign-scheduler, agent-scraper
│       ├── social/oauth.ts
│       └── listing-{providers,status,sync}.ts
└── .next/                       # Build output (standalone server in .next/standalone)
```

## API Surface (51 routes)

- **Auth (7):** login, register, logout, me, verify-email, forgot-password, reset-password
- **CRM (5):** contacts, contacts/[id], contacts/import, contacts/export, leads/[id]
- **Ops (4):** tasks, tasks/[id], properties, properties/[id]
- **Team (3):** team, team/[id], team/invite
- **Pipeline (2):** pipelines, pipelines/board
- **Marketing (3):** campaigns, campaigns/[id], funnels
- **AI (8):** router, vault, secrets, secrets/[id], assistant, ai/engines, hypernexus, hypernexus/tools
- **HyperNexus deep (5):** kernel, kernel/chat, kernel/memory, swarm, workflows, workflows/[id]
- **Social (5):** social, social/connect, social/oauth, social/posts, social/callback/[platform]
- **Integrations (4):** mcp, inngest, webhooks, webhooks/mls
- **Other (2):** communications, help, listings/sync, workflows

## Architecture Notes

- **Framework:** Next.js App Router + React 19 + SWR for client data
- **Database:** Prisma 7 + libsql (SQLite dev) / pg (PostgreSQL prod), auto-selected by `DATABASE_URL`
- **Auth:** Custom JWT (jose) + bcrypt, gated in `src/middleware.ts`, rate-limited
- **AI:** HyperNexus router (tiered routing + real LLM execution) + NL workflow engine
- **Testing:** Vitest — 50 tests across 7 files (encryption, password, JWT, rate-limit,
  HyperNexus intents, LLM factory, MCP server)

## Security Posture (verified 2026-12-06)

Run `node scripts/qa-audit.mjs --base http://localhost:3010/aicrm` to reproduce.

| Check | Result |
|-------|--------|
| Protected APIs reject unauthenticated callers | ✅ 21/21 return 401 |
| Public auth routes reachable without a session | ✅ 405/400 as designed |
| Page routes redirect to login when logged out | ✅ all, **including `/aicrm` root as of 0.14.0** |
| Console errors on unauthenticated sweep | ✅ 0 |
| Uncaught exceptions | ✅ 0 |
