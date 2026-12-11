
---

# HANDOFF — 2026-12-10 (Session 10) — v0.14.46 → v0.14.47 — campaign execution logs + the prisma-is-copied root bug

Supersedes Session 9 below. Read this first.

## v0.14.47 addendum — kvCORE automation share

Shipped the next unblocked Phase 3.1 gap: a single "how much of your business is
automated" metric. Definition is deliberately narrow and unit-tested
(`src/lib/campaigns/automation-share.ts`): completed `CampaignExecutionLog` vs
completed `Task` only. Activity/Communication have no `source` column — folding
them in would invent a split the schema does not record. `null` share (not 0%)
when nothing has completed.

- `GET /api/insights/automation?days=` (1–365 window)
- `AutomationShareCard` + Growth → Automation Share tab
- Browser-verified: card shows the same numbers as the API; CampaignManager
  Activity panel renders diagnosis (`WAITING_SCHEDULER` + `DELIVERY_MOCK`) and
  the execution table.

## P0 that recurred: empty SQLite under `.next/standalone`

**Symptom:** `/aicrm/api/health` returned `status:"degraded"`, `database:"ok"`,
`schema:"missing"`. Login `demo@aicrm.com` 500'd.

**Root cause (verified):** `next build` on this Next 15.5.27 + Prisma 7 pair **does
copy `prisma/` into `.next/standalone/`**. `projectRoot()` in `src/lib/db/prisma.ts`
walks up from cwd looking for `prisma/schema.prisma`. When the process is started as
`node server.js` from `.next/standalone`, that marker is on the first iteration, so
the function returned the deploy tree and `file:./dev.db` resolved to
`.next/standalone/dev.db` — a 0-byte file SQLite created on the spot. The real
430 KB DB at the repo root sat unused.

A prior comment in that function claimed `prisma/schema.prisma` is never copied into
standalone. **That claim was false and is exactly why this class came back** after a
previous `VERSION.md`-as-marker incident of the same shape.

**Fix (v0.14.46):** `isBuildArtifact(dir)` (normalized path contains `/.next/`) is
now checked before accepting the marker. Build output is never the project root, no
matter what markers it contains. After the fix: health `schema:"ok"`,
`status:"ok"` (v0.14.46), login 200, full authenticated API smoke green.

**Rule for the next agent:** if `/api/health` says `schema:"missing"`, look for a
second `dev.db` under `.next/standalone/` first. Do not "fix" the schema. And never
reintroduce a walk-up marker that `next build` copies (`VERSION.md` was one;
`prisma/schema.prisma` is now another).

## What shipped this session (v0.14.46)

Campaign **execution logs** — the "why did nothing happen?" surface. Previously
nothing ever created `CampaignExecutionLog` rows; the hourly scheduler only drained
them. `CampaignAgent.startCampaign` literally logged `Simulating enqueue...`.

| Piece | Where |
|---|---|
| Diagnosis | `src/lib/campaigns/execution-diagnosis.ts` + 10 unit tests |
| GET log + summary + reasons | `src/app/api/campaigns/[id]/executions/route.ts` |
| POST enroll (idempotent on lead+step) | `src/app/api/campaigns/[id]/enroll/route.ts` |
| Tenant-scoped lead picker | `src/app/api/leads/route.ts` |
| UI rewrite to the real schema contract | `src/components/CampaignManager.tsx` |
| Scheduler uses real `sendMessage` | `src/lib/inngest/functions/campaign-scheduler.ts` |
| `startCampaign` really enqueues | `src/lib/agents/campaigns.ts` |

**UI/API contract bugs fixed in the rewrite:** the old UI matched lowercase
`active`/`paused` while the scheduler and Prisma use `DRAFT`/`ACTIVE`/`PAUSED`; step
fields were `name/order/channel/subject/body` but the schema returns
`type/content/orderIndex/delayHours`; `type`/`channel` selects were silent no-ops.

**Verified end-to-end (demo login):** create campaign with 2 steps → enroll Jessica
Williams → 2 rows `queued` → activate → GET executions returns
`summary: {total:2, queued:2, enrolledLeads:1}` and reasons
`WAITING_SCHEDULER` + `DELIVERY_MOCK` (no RESEND/Twilio keys). 57-route authenticated
crawl: **zero 5xx**. vitest **113/113**. `tsc --noEmit` clean.

## Standing traps restated (from Session 9, still true)

- Two codebases, cross-named: `workspace/aicrm/` = `real-estate-crm` (HOT, do not
  touch); `workspace/coreconsole/` = package `aicrm` (this repo).
- Probe under `basePath: '/aicrm'` only. Bare `/` 404s are expected; read the 404
  body's asset paths before calling it a defect.
- Never close user tabs / reset Edge profile. Fetch CDP `/json/list` raw.
- Prisma: never `where: {x: undefined}`; use `requireBrokerageSession()` /
  `sessionTenantId()`.
- Version strings only from `VERSION.md` (must match `package.json` + `CHANGELOG.md`).
- Archive, don't delete. Kill only own project PIDs (`start-standalone` / `npm start`
  tree). Builds BelowNormal. Non-destructive `[QA-AUDIT-TEST]` payloads only.
- `next build` hangs 15–30 min if the standalone server holds `.next/`. Kill the
  standalone tree first; then the build finishes in ~20s.
- PowerShell 5.1: no `&&`; quote paths; `& $env:MIMO_PYTHON`, `& $env:MIMO_RIPGREP_PATH`.
- "Registered ≠ working". Negative claims need positive evidence.

## Remaining blockers (unchanged)

- Resend / Twilio keys — delivery stays in console-mock mode until set (diagnosis
  surfaces this as `DELIVERY_MOCK`).
- Prototype SPA disposition (owner decision).
- Muse.ai thread identity confirmation for dual-agent QA posts.
- No deploy target (local-only; standalone artifact builds and serves).
- ~20 DRAFT-UNVERIFIED parity rows need competitor accounts.

## Git state at handoff

- v0.14.46 ready to commit: execution-log surface + prisma root fix + docs + version bump.
- Cron `319d3179` re-runs the MASTER DIRECTIVE every 30 minutes. On tick: resume from
  verification/close-out if something is unfinished; do **not** re-do T2 gap extraction
  or re-implement the execution-log surface.

---

# HANDOFF — 2026-12-08 (Session 9) — v0.14.31 → v0.14.41 + the two-codebase discovery

Supersedes Sessions 7 and 8 below. Read this first.

## The single most important thing to know

**There are two separate real-estate CRM codebases, and they are cross-named.**

| | `workspace/aicrm/` | `workspace/coreconsole/` (this repo) |
|---|---|---|
| package name | **`real-estate-crm`** | **`aicrm`** |
| version | 0.67.161 (moving — live lane) | 0.14.41 |
| remote | `UnitedBeatsLLC/aicrm` | `UnitedBeatsLLC/coreconsole` |
| deployed at | **`excellegacyrealtygroup.site`** | nowhere |
| dashboard | `/dashboard/*` | `/` (66-line shell over `DashboardShell`) |
| status | production | earlier engine |

The directory called `aicrm` holds `real-estate-crm`. The directory called
`coreconsole` holds `aicrm`. **Never assume directory name == package name ==
product.** This trap produced two committed errors this session (see below).

## The parity doctrine — already built, do not rebuild it

The user's ask ("customer-facing UI identical in layout and function to competing
products, everything better hidden behind a switch") **is already implemented and
tested in `aicrm`**:

- `src/lib/featureParity.ts` (279 lines) — tier classifier + registry, 31 features,
  `baseline` / `enhanced` tiers, each enhanced entry names WHY it exceeds baseline
- `src/lib/ui-mode.ts` — `UI_MODE` env resolver, `parity` / `innovation`
- `src/components/FeatureModeContext.tsx` — runtime flip without redeploy, deliberately
  session-scoped, safe fallback that never throws
- `src/components/FeatureModeToggle.tsx` — the switch UI
- Wired into `SidebarNav.tsx:347-359` (filters enhanced links in parity mode, collapses
  empty groups) and `dashboard/layout.tsx` (`FeatureModeProvider`)
- **7/7 tests pass** (`tests/*parity*.mts`), including the `UI_MODE=innovation` alias
  bridge pin

**Spec:** `aicrm/docs/PARITY.md` (2026-12-09, owner directive) — seven competitors
(**Follow Up Boss, kvCORE, GoHighLevel, HubSpot, BoomTown, Wise Agent, LionDesk**),
element method = meaning · purpose · appearance · description · function · parity
status · variation notes, matrices for nav shell / Leads / Deals / Campaigns / Inbox /
Transactions / Marketing studio / Reporting / White-label, `DRAFT-UNVERIFIED` markers
with an honesty note, live-tenant CDP baseline, companion charter `docs/UI_PARITY.md`.

**Lofty is NOT in the owner's competitor set.** It came from this repo's old
`VISION.md`. Do not build against Lofty.

### What this repo's `docs/parity/` and `src/lib/ui/parity.ts` are

A **third, narrower parallel implementation** with a **wrong competitor set**. Both are
marked SUPERSEDED (v0.14.41). Keep for one thing only: the explicit **we-copy /
we-do-not-copy** boundary — parity matches layout conventions, information
architecture, terminology and capability, **never** a competitor's logo, icon art,
typeface pairing or decorative treatment. `aicrm/docs/PARITY.md` does not state this,
and it should.

`aicrm`'s own doc names the hazard: *"The doctrine shipped twice in parallel lanes…
Both are kept (the directive's overlap rule), with one source of truth for behavior."*
It already reconciled two lanes. Do **not** add a third.

## Live-lane guardrail — `aicrm` is HOT, do not push to it casually

Its version advanced 0.67.156 → 0.67.157 → **0.67.161** during this session, with an
uncommitted `.pi/tasks/*.json` present. Per `workspace/AGENTS.md` (added after two repo
wipes): *"a staged rename … or any uncommitted operation means another lane is
mid-flight: hands-off."* Four bumps mid-session = active lane. I deliberately did NOT
commit the boundary note there for this reason.

## The recurring failure mode — nine catches this session

**A negative claim built from an incomplete search.** Three had already been committed:

1. v0.14.37 — claimed `excellegacyrealtygroup.site` ships from this repo. Wrong; route
   names from a browser were matched against the wrong repository.
2. v0.14.40 — claimed 5 shell elements absent from `aicrm`. Wrong; I searched
   `SidebarNav.tsx` when the shell lives in `dashboard/layout.tsx`.
3. v0.14.41 — built `parity.ts` and recommended "porting" it to `aicrm`, where
   `featureParity.ts` already runs in production.

Two rules, both learned by breaking them:

> **Before writing "absent", name the file where it would be.**
> **Before building something new, name where it would already live.**

Note the third case still happened *after* the first rule was written. The rules need
to be a check, not a reminder.

## Tools shipped

`tools/cdp-audit/` — raw CDP client (`cdp.mjs`), route discovery, telemetry sweep.
Attaches to the user's live Edge on `:9222` rather than launching a browser, opens its
own tab, closes only what it created. Swept 18 routes on the deployed site: **0 console
errors, 0 uncaught exceptions, 0 failed requests**, 1 HTTP 404 from a mangled Windows
path (`/Program%20Files/Git/dashboard/settings`).

Two probe corrections documented in `docs/audit/CDP-AUDIT-2026-12-08.md`:
`rootChildCount` was a false blank-shell alarm (matched an empty wrapper), and
framework detection used `#__NEXT_DATA__` (Pages Router) on a Next 15 App Router app.

## Blocked on the user

| blocker | unlocks |
|---|---|
| **Competitor account access** (FUB, kvCORE, GHL, HubSpot, BoomTown, Wise Agent, LionDesk) | turns `aicrm/docs/PARITY.md`'s ~20 `DRAFT-UNVERIFIED` rows into `DONE` — the real remaining parity work |
| **Resend + Twilio API keys** | the only P1 left in this repo; campaign scheduler -> real sends |
| Muse.ai logged in with the project thread open | the dual-agent CDP cross-check (currently the tab is on Muse's login page) |
| Whether `aicrm` + `coreconsole` converge or stay split | where the parity switch should ultimately live |

## Minor open defect (deliberately not fixed)

`aicrm` emits `MODULE_TYPELESS_PACKAGE_JSON` for `featureParity.ts` — Node reparses it
as ESM with a performance overhead. The suggested fix (`"type": "module"` in
`package.json`) is a global change to a live repo with a hot lane, so it needs a
deliberate decision, not an autopilot edit.

# HANDOFF — 2026-12-08 (Session 8) — v0.14.21 → v0.14.29

> **Successor models start here.** This supersedes Session 7 below it (v0.14.20).
> Read this first, then the older sections for the tenant-scoping history.

## The one-line summary

Nine releases this session: two real security holes closed, two features that looked
wired but weren't made real, CI supply-chain hardened, and the roadmap corrected to
match reality. **Nothing is deployed anywhere** — that is now the single biggest gap.

## What shipped (all pushed, `main` in sync)

| v | commit | what |
|---|---|---|
| 0.14.21 | `7f2636e` | **Live cross-tenant IDOR closed** on `/api/secrets/[id]`, `/api/properties/[id]` |
| 0.14.22 | `1a7f144` | 5 more handlers migrated to `requireBrokerageSession()` |
| 0.14.23 | `ab431de` | Deduped `sessionTenantId()` — one canonical impl |
| 0.14.24 | `a84debd` | CI: SHA-pinned actions + `persist-credentials: false` |
| 0.14.25 | `5171084` | **Local model bridge** (Hermes/OpenClaw) made real |
| 0.14.26 | `6751725` | **Campaign scheduler** made real |
| 0.14.27 | `e6fb436` | TODO reconciled with shipped work |
| 0.14.28 | `0d2300e` | 3 more P2 items closed (already done) |
| 0.14.29 | `5ba42c4` | Root-caused the recurring false "unused export" signal |

## Things that were NOT obvious at session start — read these

### 1. Prisma silently drops `undefined` filters (this caused a live security hole)

`/api/secrets/[id]` and `/api/properties/[id]` queried
`where: { id, brokerageId: session.brokerageId }` using the **raw** session, where
`brokerageId` is `brokerageId?: string`. **Prisma treats `undefined` as "no filter at
all"**, so if that field were ever absent the query degrades to `where: { id }` — a
lookup by id alone. One brokerage could read another's stored secrets. Completely
silent; it looks like a working feature.

Fix pattern (used across all migrated routes): `requireBrokerageSession()` returns a
`BrokerageSession` whose `brokerageId` is **non-optional**, narrowed by rebuilding the
object rather than an `as` cast, so the compiler rejects the unsafe shape. Migration
binds `const { session } = auth` so existing `session.userId` / `session.role` usages
are untouched. See `src/lib/auth/session-guard.ts`.

### 2. "Registered" does not mean "working" — two features were hollow

Both had the shape of code that existed, was imported, and was called, but whose body
did nothing:

- **Local model bridge**: the UI offered "Hermes Agent" / "OpenClaw" and the router
  listed them in `LOCAL_MODELS`, but selecting either returned 400
  *"must be called directly, not via the router."* Nothing ever talked to them. Now
  `src/lib/llm/local-bridge.ts` speaks OpenAI-compatible `/v1/chat/completions`.
  **Deliberate boundary kept:** they are NOT auto-routed (they are agents with their
  own tools/session state, not interchangeable completion endpoints), but explicit
  selection now works and returns the same response shape as the cloud path.
- **Campaign scheduler**: had a cron, was registered, returned `{ processed: N }` —
  but its fetch step was a stub (`// Prisma call would go here`, returning `[]`) and
  its dispatched `campaign/execute.step` event **had no handler**. Ran hourly, did
  nothing. Now real, with an atomic claim (`updateMany` filtered on `status: "queued"`)
  so overlapping ticks cannot double-send.

### 3. A lint signal is evidence, not a verdict — three times tooling asked me to break working code

- `KernelHealth` / `MemoryEntry` in `src/lib/hypernexus/client.ts` flagged as unused
  exports. **Both load-bearing**: return type of `hypernexusHealth()` / param type of
  `hypernexusMemoryAdd()`. Deleting forces `any`.
- `campaignStepExecutor` flagged repeatedly as unused. It is registered at
  `src/app/api/inngest/route.ts` lines 6 and 18.
- An ESLint "stale config" flag described a migration already complete.

**Root cause of the recurring false signal (found v0.14.29):** Knip is **not a
dependency of this project** — not in `package.json`, not in `node_modules`, no
`knip.json`. The advisories come from the editor's bundled analysis tooling on default
config, which does not model Next.js file-based routing. So an Inngest function
registered by name, an API route handler, or a type in its own module's public
signature all read as "unused". **Do not add a `knip.json` to "fix" this** — the
project does not run Knip, so that config would itself be unused. Verify against
signatures and registration sites, then move on.

### 4. Build slowness is environmental, not a defect

`next build` needs roughly **9 minutes** on this box under load. A run reporting
`worker exited with code 143` was my own harness timeout sending SIGTERM during
`Collecting page data` — not a build bug. Re-running with a realistic budget exits 0.
Do not chase this as a regression.

### 5. Inngest API shape in this version

`createFunction(config, handler)` — the trigger goes **inside** the config
(`triggers: [{ event: "..." }]` / `triggers: [{ cron: "..." }]`), not as a third
argument. `tsc` caught this before it shipped.

## Verification baseline (as of v0.14.29)

- `tsc --noEmit` → clean
- `npx eslint src prisma` → **exit 0, zero output**
- `npx vitest run` → **81 tests, 11 files, all pass**
- `next build` → exit 0, **54/54 pages**
- `main` in sync with `origin/main` (0/0 divergence)

Test count grew 59 → 81 this session (22 new for `local-bridge`, split across three
suites to match the repo's small-suite convention, shared stubs in
`local-bridge.testkit.ts`).

## Open work — everything remaining is genuinely gated

| work | needs | notes |
|---|---|---|
| **SMS/Email delivery** | **Resend + Twilio API keys** | The ONLY real P1. `src/lib/delivery/{resend,twilio}.ts` are stubs. This is the last mile between the scheduler and working outreach. |
| **Deploy** | a target | Nothing is deployed anywhere. Standalone artifact builds; `npm start` runs `scripts/start-standalone.mjs` which stages `.next/static` + `public/` (load-bearing — raw `server.js` serves an unstyled skeleton while logging as healthy). |
| **CDP dual-agent audit** | Edge with `--remote-debugging-port=9222` | User's browser must be relaunched with the flag. Do NOT kill their tabs. |
| **Muse.ai coordination** | which thread is this project's | Needed before posting anything. |

Lower priority: browser CRUD across the 27 dashboard sub-tabs (QA covered navigation
and lazy-load, not create/edit/delete), and the longer-horizon dashboard consolidation
(`knip` suggested 33 components need per-component mount-or-archive decisions).

## Things to keep doing

- **Comment the *why*, not the what.** This repo's convention is deep rationale
  comments covering structural side effects and alternatives rejected. Match it.
- **Every version bump: `VERSION.md` is the source of truth**, mirrored to `VERSION`
  and `package.json`, named explicitly in the commit subject.
- **80-column lines** are enforced. Long prose lines in markdown are fine; code lines
  are not.
- **Verify before deleting.** See section 3 above.


## Addendum — v0.14.30 → v0.14.33 (post-handoff work)

Four documentation-and-verification releases after the main handoff above. No
production code changed in any of them; each corrected or documented something that
would otherwise mislead the next person.

| v | what |
|---|---|
| 0.14.30 | Session 8 handoff written (the section above). |
| 0.14.31 | **`MEMORY.md` corrected.** It claimed "Next.js 16" (actually **15.5.27**) and "PostgreSQL" (actually **dual-mode**: `PrismaPg` when `DATABASE_URL` is `postgresql://`, else `PrismaLibSql` defaulting to `file:./dev.db`). Added a Critical Gotchas section. |
| 0.14.32 | **`DEPLOY.md` env reference.** The code reads **21** environment variables; the guide documented **3**. Added all of them with purpose, default, and behaviour-when-missing. |
| 0.14.33 | **Prototype SPA in `public/`** documented (see below). |

### The prototype SPA — a second CRM UI, publicly reachable

`public/` holds a complete prototype interface: `index.html` (116 lines), `app.js`
(20 KB with its own agent roster and business logic), `styles.css`. Because `public/`
is Next's static asset directory, it is reachable through the real product — verified
live, not inferred:

```
GET /aicrm/app.js      -> 200
GET /aicrm/styles.css  -> 200
GET /aicrm/index.html  -> 200
```

`npm run start:proto` runs `server.js`, a 19-line static file server for those files,
and prints `AICRM running at http://localhost:4173` as though it were the product.

**Not archived on purpose.** Commit `5e27002` is titled "Retain WIP", so keeping it was
an explicit decision. The open question for the owner: should a second, competing CRM
UI be publicly reachable at all? Options are in `TODO.md` — archive and drop
`start:proto`, or move it out of `public/` so it stays in-tree but stops being served.

### A recurring lesson worth carrying forward

**Three times in this session, checking before acting caught me about to ship a wrong
claim.** Specifically: `KernelHealth`/`MemoryEntry` were flagged as dead but are
load-bearing; the Prisma `url` claim looked false but was true (`PropertyImage.url` is
a model field, not the datasource property); and the prototype SPA looked like it
shipped in every deployment but does not (absent from `.next/standalone/public/`).

The pattern: tooling output and first impressions are *evidence*. Every one of these
would have been a confident, wrong "fix" if I had acted on the signal instead of
verifying it. Verify against the signatures, the registration site, or a live request
— then act.

### Still gated (unchanged)

| work | needs |
|---|---|
| SMS/Email delivery — the only real P1 | Resend + Twilio API keys |
| Deploy | a target; nothing is deployed anywhere |
| CDP dual-agent audit | Edge with `--remote-debugging-port=9222` |
| Muse.ai coordination | which thread is this project's |
| Prototype SPA disposition | an owner decision |
| Upstream tracking | is `coreconsole` a fork or the root repo? (`origin` is the only remote) |

# HANDOFF — 2026-12-08 (Session 7) — v0.14.20

> **Successor models start here.** This supersedes the Session 6 handoff below it,
> which covers v0.14.1. Read this section first, then the older one for the tenant-
> scoping history.

## Where things stand

`main` in sync with `origin/main` at **v0.14.20**. Build green (21.6s, 54/54 pages),
`tsc` clean, `eslint` clean, **59/59 tests** passing. CI now enforces all of it on
every PR (`.github/workflows/ci.yml`).

## The two bugs that mattered most this session — both were invisible to reason

**1. The build hung, and it was not the code.** `next build` AND `next dev` froze
deterministically right after `Environments: .env` with idle CPU and flat memory. It
looked exactly like our regression: deterministic, survived priority changes and cache
clears, and began right after our database work.

Root cause: **Windows Search (`SearchHost.exe`) held an open handle on
`.next/standalone/dev.db`** — a 0-byte artifact of an earlier DB-path bug. Windows
Search indexes `.db` files. Every build blocked trying to clean `.next`.

How it was isolated (each a measurement, not a hunch):
- identical stall at BelowNormal AND Normal priority -> not CPU starvation
- a scratch Next app carrying our **real `src/`** compiled in 3.5s -> not our source
- `.env`, `tsconfig.json`, `src/app` layout each added to scratch, all fine
- **THE TELL: `mv .next` failed with "Permission denied"** = a locked file, not a hang

**Lesson: when a build "hangs", check for a locked file in the output directory before
suspecting code.** Hardened afterwards: `.gitignore` covers `/.next*/` and eslint
ignores `.next*/**` (linting generated bundles produced false findings on minified
code with no counterpart in `src/`).

**2. The OAuth callback redirected users to a 404.** Closing a test-coverage gap found
it. The callback builds redirects with `new URL('/...', request.url)`, and **Next.js
`basePath` does not rewrite hand-built absolute URLs**. Every social-connect outcome
sent the user to `/?socialError=...`, outside the mounted app. `GET /` answers 404.
Fixed with `withBasePath()` from the new `src/lib/base-path.ts` — the middleware had
already been bitten by this and kept a *private* copy of `BASE_PATH`, which is exactly
how the next occurrence got missed.

## Corrections to earlier reporting (carry these forward)

- **3007 vs 3010 is NOT drift.** I reported it as drift twice. 3007 is the dev port
  (moved off 3001 to avoid LeadG); 3010 is production. They are labelled in
  `DEPLOY.md`. Do not merge them.
- **Build validation was already ON.** I repeated "turn it back on" from the roadmap
  without checking `next.config.ts`, where the answer sat in a comment block I had
  already read. `git log -S` and reading the file beat trusting a note.
- **`git ls-files -v` is verbose, not "verify".** My first CI guard used `-vi`, which
  *fails* (`-i` needs `-o`/`-c`) and emits empty output — so the check reported OK
  unconditionally. A guard that cannot fail manufactures confidence. Verified the fix
  with a **positive control** (created a real violation, saw it detected, removed it).

## Real findings worth keeping

- `/api/inngest` 500'd on fresh install: Inngest SDK defaults to **cloud mode** and
  needs `INNGEST_DEV=1` (local) or `INNGEST_SIGNING_KEY` (prod). Now in `.env.example`.
- `verifySessionToken` did `payload as unknown as SessionPayload` — trusting arbitrary
  JWT claims. Replaced with a type guard; malformed claims now fail like a forged
  signature. Same class fixed in `hypernexus/client.ts`.
- `GET /api/tasks/[id]` was missing while every other `[id]` route had the full trio.
- `DEPLOY.md` pointed at `prisma/dev.db`, **which does not exist** (real DB is `dev.db`
  at project root). That stale path is how you re-create the empty-database bug.
- An upstream merge carried a `.gitignore` listing `dev.db`, which would have silently
  untracked the seeded database while `git status` stayed clean. Caught on inspection.

## Still open

- **~35 routes hand-roll `getSession()`** — consolidate onto `requireSession()`
  (`src/lib/auth/session-guard.ts`). The largest remaining consistency gap.
- **SHA-pin the GitHub Actions** in `.github/workflows/ci.yml` (zizmor `unpinned-uses`).
  Needs a real lookup — do not guess SHAs.
- **Browser-driven CRUD across all 27 dashboard sub-tabs** (rendering is verified,
  create/update/delete per sub-tab is not). See `QA.md` for exact remaining gaps.
- **4 benign `as unknown as` casts** remain (window global, mock data,
  `hypernexus/workflows.ts`).
- **Delivery providers** (`src/lib/delivery/{resend,twilio}.ts`) are stubs — need creds.
- **Edge CDP `:9222` unavailable** — the user's Edge runs without the debug flag. The
  directive's dual-agent Muse.ai audit has therefore NOT been run. Do not post into a
  Muse.ai thread without being told which one is this project's.

## Things a successor will trip over

- npm needs `NODE_OPTIONS=--tls-max-v1.2` **on this workstation only** (its network
  rejects TLS 1.3). Deliberately absent from CI — do not add it there.
- Long builds run at **BelowNormal** priority to keep the workstation responsive.
- `dev.db` is **deliberately tracked** (project directive). Only `dev.db-journal`,
  `-shm`, `-wal` are ignored.
- Demo login: `demo@aicrm.com` / `demo-password`. The script's own password is
  `demo-password`, not `Demo1234!`.
- Port 3000 and 3106 are **RealEstateCRM, not this project** — never touch them.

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
