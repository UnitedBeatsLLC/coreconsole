# Changelog

All notable changes to the AiCRM project will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

> **Backfill note (2026-12-06):** 0.14.2 through 0.14.4 shipped before their changelog
> entries were written. Reconstructed here from the commit messages and the
> verification runs recorded at the time, so the log is complete rather than
> quietly skipping three releases.

## [0.14.47] — 2026-12-11

### kvCORE automation-share dashboard card

Single at-a-glance metric answering "how much of your business is automated":
share of **completed** work the campaign scheduler finished versus work a human
marked complete. Definition is unit-tested in `src/lib/campaigns/automation-share.ts`
and deliberately narrow — completed `CampaignExecutionLog` vs completed `Task` only.
Activity/Communication have no `source` column, so folding them in would invent a
split the schema does not record.

- `src/lib/campaigns/automation-share.ts` + 8 tests
- `GET /api/insights/automation?days=` (session-tenant scoped, window 1–365)
- `AutomationShareCard` + Growth → Automation Share tab in `DashboardShell`
- Empty state reports `null` share (not 0%) when nothing has completed

## [0.14.46] — 2026-12-10

### Campaign execution logs (GHL parity gap A4) — "why did nothing happen?"

The scheduler (v0.14.26) wrote honest per-step outcomes into `CampaignExecutionLog`,
but nothing could read them and — worse — **nothing ever created them**.
`CampaignAgent.startCampaign` only logged `Simulating enqueue...`, so campaigns
looked active while the queue stayed empty. That is the exact failure mode the
GoHighLevel execution-log surface exists to explain.

**What shipped**

- `GET /api/campaigns/[id]/executions` — log rows (lead + step + status + error +
  timestamps) plus a structured diagnosis: `CAMPAIGN_NOT_ACTIVE`, `NO_STEPS`,
  `NO_ENROLLMENTS`, `WAITING_SCHEDULER`, `RECENT_FAILURES`, `DELIVERY_MOCK`,
  `ALL_CLEAR`. Each reason names cause and remedy.
- `POST /api/campaigns/[id]/enroll` — creates queued `CampaignExecutionLog` rows
  (one per step) for a lead. Idempotent on (lead, step).
- `GET /api/leads` — tenant-scoped lead picker so enrollment is not a UUID paste.
- `CampaignManager` Activity panel: diagnosis banner, summary chips, execution
  table, enroll control.
- `CampaignAgent.startCampaign` now really enqueues instead of pretending to.

**Honesty fixes found on the way (registered ≠ working)**

- `CampaignManager` spoke a different contract than Prisma: it asked for
  `name/order/channel/subject/body` and sent lowercase `active`/`paused`, so
  steps rendered blank and **Activate wrote a status the scheduler never
  matched** (`campaign.status === "ACTIVE"`). UI now uses the schema.
- The form's `type`/`channel` selects were silent no-ops (fields do not exist on
  `Campaign`). Replaced with a real optional first step (`EMAIL`/`SMS`/`TASK`).
- Scheduler used `lib/delivery/{resend,twilio}.ts` mocks that always returned
  success with no credentials. Switched to `lib/delivery.ts` (`sendMessage`) and
  it now records provider failures in the log instead of marking them completed.

**Verification:** `tsc --noEmit` clean; `eslint` clean on touched files;
`vitest` **113/113** (10 new diagnosis tests).

## [0.14.45] — 2026-12-08

### `basePath: '/aicrm'` — a false defect that would have cost someone a day

Ran the interactive-pass prelude: started the standalone build locally (legitimate,
`coreconsole` is deployed nowhere) throttled to **BelowNormal** per the directive.

`GET /` returned **404** — as did `/login`, `/contacts`, `/api/health`, `/favicon.ico`.
Looked like a homepage-breaking defect. **It was the probe, not the app.**
`next.config.ts:8` sets `basePath: '/aicrm'`; every app route is served under that
prefix by design.

| probe | result |
|---|---|
| `/aicrm/login` | 200 |
| `/aicrm/api/health` | 200 |
| `/aicrm/favicon.ico` | 200 |
| `/aicrm` -> `/aicrm/` | 307 -> 308 canonical |
| `/aicrm/contacts` | 307 (auth redirect) |

Server healthy: `✓ Ready in 35.1s`, responds in 0.05s.

### Why it is written down

Any successor probing `/` hits the identical false alarm and may "fix" a working app.
The signature is distinctive once known: **404s everywhere, but the 404 body's own asset
URLs are prefixed `/aicrm/_next/static/...`** — the build stating its own base path.

> **Before treating a 404 as a defect, read the asset paths in the 404 body.**

Same lesson as the whole session, in another form: verify the probe before trusting its
result. This is the tenth catch.

### Operational notes

- Started throttled to BelowNormal (PID 75612 -> standalone PID 66888).
- **Port is 3010, not 3000** — `scripts/start-standalone.mjs:79` uses
  `process.env.PORT || '3010'`. Worth knowing before probing.
- Nothing outside my own process was touched; the server is left running so the
  interactive affordance pass can continue next.

## [0.14.44] — 2026-12-08

### Zero-ambiguity affordance audit — `coreconsole` passes

The revised master directive adds a testable rule: *"every button, link, and toggle
must execute truthfully (no dead links, stub handlers, or silent no-ops)."* Audited
`src/` statically.

| check | count |
|---|---|
| dead links (`href="#"`, `href={""}`) | **0** |
| no-op handlers (`onClick={() => {}}`) | **0** |
| empty buttons | **0** |
| stub handlers | **1** — and it is honest |

The one hit, `src/lib/mcp/server.ts:567`, returns `code: -32601` ("Tool not
implemented") — the correct JSON-RPC response for an unknown tool. Refusing loudly is
right; the failure mode this rule targets is *silently succeeding*.

### Limits, stated rather than implied

This is a **static** audit. It proves no such patterns exist in source. It does **not**
prove every rendered control wires to a *working* handler — a button can call a real
function that still fails at runtime, which only shows under exercise.

The full rule needs the interactive pass: build, then drive every control via CDP and
assert each produces a visible, truthful effect. `coreconsole` is not deployed anywhere
(unlike `aicrm`), so running it locally is legitimate under the directive's server
rules — but it was not done this pass. Recorded so the gap is explicit.

### Naming drift across the parity modes

The revised directive names the modes **`standard`** / **`advanced`**. `aicrm`'s live
system uses `parity` / `enhanced` (canonical `UI_FEATURE_MODE`) plus `parity` /
`innovation` (the `UI_MODE` alias). **Three naming schemes for one concept across two
repos.** Same semantics.

Worth converging before the vocabulary spreads — but that is a change to a hot lane
(`aicrm` moved four versions during this session) and needs coordination, not an
autopilot edit. Noted for the next pass.

## [0.14.43] — 2026-12-08

### Fixed the SOURCE of the Lofty error — `VISION.md` + `ROADMAP.md`

My wrong competitor set (v0.14.41) did not come from nowhere. It was baked into this
repo's own core docs:

- `VISION.md:4` — "matches … platforms like **Lofty** with the elite marketing
  automation of GoHighLevel"
- `VISION.md:9` — "**Lofty Parity (Real Estate Core):**"
- `ROADMAP.md:89` — "Full **Lofty** feature parity"
- `ROADMAP.md:47` — "Scaffold **Next.js 16** app" (also wrong; it is 15.5.27)

Leaving those in place guarantees a successor re-derives the same wrong set. Fixed at
the source rather than only at the point of use.

| was | now |
|---|---|
| Lofty as primary benchmark | **the seven-product set**: Follow Up Boss, kvCORE, GoHighLevel, HubSpot, BoomTown, Wise Agent, LionDesk |
| "Lofty Parity (Real Estate Core)" | "Real-Estate Core (vs. Follow Up Boss / kvCORE)" |
| "Full Lofty feature parity" | "Full competitor feature parity across the seven-product set", pointing at `aicrm/docs/PARITY.md` |
| "Scaffold Next.js 16 app" | "Scaffold Next.js 15 app", annotated |

GoHighLevel survives the correction — it *is* in the set, as competitor #3. Called out
explicitly so the fix doesn't over-correct into deleting a valid benchmark.

Both files now also carry a pointer that the parity doctrine is **already implemented
and tested in `workspace/aicrm/`** (7/7 tests) and that this repo's `src/lib/ui/parity.ts`
is a superseded third lane.

### Why this fix and not another

The pattern this session has been: I catch a wrong claim, correct it at the point it
surfaced, and the source keeps producing it. v0.14.41 corrected the spec. This corrects
what generated the spec.

This is the same lesson as v0.14.42, applied one level up:

> A rule you have to remember is not a control.
> **Neither is a correction at the point of use.**

## [0.14.42] — 2026-12-08

### Session 9 handoff — and a live-lane guardrail call

`HANDOFF.md` extended with the Session 9 entry covering v0.14.31 → v0.14.41 and the
two-codebase discovery, so a successor gets the whole picture rather than stopping at
Session 8.

### `aicrm` is a HOT lane — deliberately did not push there

`aicrm`'s version advanced **0.67.156 → 0.67.157 → 0.67.161 during this session**, with
an uncommitted `.pi/tasks/*.json` present. Four bumps mid-session is exactly
"checkout advancing between runs = active lane, not stale drift."

`workspace/AGENTS.md` carries the guardrail (added after two repo wipes): *"a staged
rename … or any uncommitted operation means another lane is mid-flight: hands-off …
Racing a live operation corrupts their work and the pin chain both."*

There was one small additive change worth making to `aicrm/docs/PARITY.md` — the
**we-copy / we-do-not-copy** boundary, confirmed absent there. It is left as a
recommendation in the handoff instead of pushed, because racing a live lane is exactly
the failure that guardrail exists to prevent. Correct call: the doc change can wait a
cycle; corrupted concurrent work cannot be undone.

### The failure mode, now with nine catches

Three of them had already been committed (v0.14.37 wrong-repo route provenance,
v0.14.40 five "absent" shell elements, v0.14.41 a third parallel implementation). Two
rules now sit in the handoff:

> **Before writing "absent", name the file where it would be.**
> **Before building something new, name where it would already live.**

Worth noting the third failure happened *after* the first rule was written down. A rule
you have to remember is not a control. The useful form is a check performed before the
claim, not a maxim recalled after it.

### Blocked on the user (unchanged, plus one)

| blocker | unlocks |
|---|---|
| **Competitor account access** (7 vendors) | the ~20 `DRAFT-UNVERIFIED` rows in `aicrm/docs/PARITY.md` — the real remaining parity work |
| **Resend + Twilio keys** | only P1 left in this repo |
| Muse.ai logged in with the project thread | the dual-agent CDP cross-check |
| converge-or-stay-split decision | where the parity switch should live |

## [0.14.41] — 2026-12-08

### ⚠ `docs/parity/PARITY.md` SUPERSEDED by `aicrm/docs/PARITY.md` — and my competitor set was wrong

Reading `aicrm/docs/PARITY.md` before writing anything there showed this session has
been building a **third, narrower** parallel of a spec that already exists in far more
complete form in the sibling repo.

| | `coreconsole/docs/parity/PARITY.md` | `aicrm/docs/PARITY.md` |
|---|---|---|
| competitors | 4 — Lofty, GHL, kvCORE, Follow Up Boss | **7** — FUB, kvCORE, GHL, HubSpot, BoomTown, Wise Agent, LionDesk |
| Lofty | treated as primary | **not in the owner's set** |
| verification | asserted from product knowledge | **`DRAFT-UNVERIFIED` markers + honesty note** |
| live baseline | none | captured from a deployed tenant via CDP |
| companion | none | `docs/UI_PARITY.md` (mechanism charter) |

**The competitor set in this repo is wrong.** It was derived from `coreconsole`'s old
`VISION.md`, which names Lofty. The owner's current directive (`aicrm/docs/PARITY.md`,
2026-12-09) names seven competitors and **excludes Lofty**. Stale input, stale spec.

`aicrm`'s version also already covers the element inventory method using exactly the
owner's words — meaning · purpose · appearance · description · function · parity
status · variation notes — with matrices for nav shell, Leads, Deals, Campaigns,
Inbox, Transactions, Marketing studio, Reporting and White-label.

### `src/lib/ui/parity.ts` is a third parallel implementation

`aicrm` already runs the mode switch in production: `src/lib/featureParity.ts` +
`src/lib/ui-mode.ts`, 31 features, wired to `SidebarNav.tsx` and `FeatureModeToggle`,
with `FeatureModeProvider` in `dashboard/layout.tsx`. Verified live, not just
registered.

`aicrm/docs/PARITY.md` documents this exact hazard: *"The doctrine shipped twice in
parallel lanes… Both are kept (the directive's overlap rule), with one source of truth
for behavior."* It already reconciled those two lanes (canonical `UI_FEATURE_MODE`,
alias `UI_MODE`). This session would have added a third.

The intent of the overlap rule is to avoid losing a lane's work — **not** to accumulate
lanes.

### What this repo's draft still has that `aicrm`'s lacks

The explicit **we-copy / we-do-not-copy** line: parity matches layout conventions,
information architecture, terminology and capability — never a competitor's logo, icon
art, typeface pairing or decorative treatment. Worth carrying across to `aicrm`.

### The recurring lesson, now with a sharper rule

Eighth verification catch this session, fourth that had already been committed. The
rule from v0.14.40 — *before writing "absent", name the file where it would be* — needs
a companion for this failure mode, which is the inverse:

> **Before building something new, name where it would already live.**

I searched `coreconsole` for a parity system and found none, then built one. The search
was complete — for the wrong repository. A thorough negative search is not the same as
a complete one.

## [0.14.40] — 2026-12-08

### Correction — the `aicrm` shell is at parity; five gap-map claims were wrong

Verified `aicrm/src/app/dashboard/layout.tsx` against the "unverified / absent" list in
`AICRM-GAP-MAP.md` (v0.14.39). **All five shell elements exist.**

| element | v0.14.39 claimed | verified as |
|---|---|---|
| S2 global search / ⌘K | "not visible in nav" | `CommandPalette` (line 136) |
| S5 notifications bell | "not visible in nav" | `NotificationDropdown` (line 152) |
| S6 account/avatar menu | "not visible in nav" | `UserProfileDropdown` |
| S7 role/scope switcher | "not visible in nav" | `WorkspaceSwitcher` (line 153) |
| S8 onboarding checklist | **"absent entirely"** | `OnboardingTour` |

The layout also renders `ThemeToggle`, `LeadAlertListener`, `DashboardHeaderActions`,
`CommunicationsHub`, `AIChat`, `MobileNav` — a fuller shell than any of the four
competitors ship.

**S1–S8 are all present. The shell is effectively at parity already.**

### Root cause — I checked the wrong file

Absence was inferred from `SidebarNav.tsx`, but the shell lives in `dashboard/layout.tsx`.
**"Not present in the file I looked at" is not "absent."**

This is the seventh time this session that verification caught a wrong claim — and the
third that had already been committed (v0.14.37's route-provenance error, and now
this). The distinguishing failure mode is the same one: **a negative claim built from
an incomplete search.** A positive claim ("X exists") is cheap to prove. A negative
claim ("X is absent") requires the search to have covered where X would live.

Worth stating as a rule: *before writing "absent", name the file where it would be.*

### What remains

Six **page-scoped** elements across four pages — nothing shell-level is missing:

| element | page |
|---|---|
| C10 lead score + trend | `Leads & Contacts` |
| A4 execution logs | `Workflows` |
| M4 reputation/reviews | `Outreach & Marketing` |
| R3 attribution reporting | `Reporting & Analytics` |
| R6 custom report builder | `Reporting & Analytics` |
| W4 permissions/roles | `Settings` |

A small, cheap audit. With the shell confirmed at parity, **porting `parity.ts` to
`aicrm` is now the highest-value build step** — it lets the 14 superior surfaces go
behind the switch without being deleted.

## [0.14.39] — 2026-12-08

### `docs/parity/AICRM-GAP-MAP.md` — competitor inventory mapped against the deployed product

Read `aicrm/src/components/dashboard/SidebarNav.tsx` (435 lines) and mapped all 62
competitor elements onto what actually ships. This turns the parity programme from a
spec into a work list.

### What `aicrm`'s shell already does well

`SidebarNav.tsx` is already **value-ordered** — its own comment says "Ordered by
business value: the highest-frequency, highest-impact groups first" — and every group
header carries an info badge explaining its purpose. That is *better* than the
competitor default: Lofty and GHL organise by module taxonomy, not operator priority.
**Keep it.** This is an existing advantage, not parity debt.

Six groups: Today's Work (6 items), Outreach & Marketing (12), Properties & Data (7),
Intelligence (3), Automation & AI (8), Platform (10).

### The shape of the gap

**Covered already:** S1, S3, C1–C18, P1–P6, A1–A3, M1–M3, M7, L1, L4, L5, L6,
R1, R2, R4, W2, W5.

**Unverified — and every one is a global-shell or detail-page element:**
S2 global search / ⌘K, S5 notifications bell, S6 account menu, S7 role/scope switcher,
S8 onboarding checklist, C10 lead score, A4 execution logs, M4 reputation/reviews,
R3 attribution, R6 custom report builder, W4 permissions.

That pattern is the useful finding: **the nav is strong; what is unverified is
everything above or inside it.** One pass over `dashboard/layout.tsx` (187 lines) plus
three detail pages closes most of it.

**Absent entirely:** S8 onboarding checklist, M4 reputation/reviews, R6 custom report
builder.

### Beyond parity — 14 surfaces the competitors do not have

`AgentCore Console`, `AI Avatar Video`, `AI Content Gen`, `Media Studio`, `Lead Map`,
`Foreclosures`, `Data Quality`, `Objection Handling`, `Live Portal View`,
`Trust Funding Course`, `TSF Master Bundle`, `Investment Calculators`,
`Document Vault`, `Sync Queue`.

**L5 calculators and L6 documents are both beyond parity** — calculators exist only at
kvCORE among the four competitors, documents likewise. Both already ship in `aicrm`.

These 14 are exactly what the "hide by default, flip to reveal" switch is for.

### Next pass, in order

1. Verify shell elements (S2, S5, S6, S7) in `dashboard/layout.tsx` — cheapest
   high-value parity adds, because they are what makes a product feel familiar before
   the user clicks anything.
2. Check `Workflows` for execution logs (A4) — GHL's least-known, most useful feature.
3. Then C10 lead score and R3/R6 reporting.
4. Leave all 14 superior surfaces alone; wire them to the flag system instead.

`coreconsole/src/lib/ui/parity.ts` needs porting to `aicrm` once the shell inventory
is confirmed, so those 14 can go behind the switch without being deleted.

## [0.14.38] — 2026-12-08

### RESOLVED — the second codebase is `workspace/aicrm/`, and it is the deployed product

Closes the owner question opened in v0.14.37. Found by scanning the parent workspace
for package names rather than directory names — which is what made the answer
click: **the two are cross-named.**

| | `workspace/aicrm/` | `workspace/coreconsole/` (this repo) |
|---|---|---|
| package name | `real-estate-crm` | `aicrm` |
| version | **0.67.156** | 0.14.37 |
| git remote | `UnitedBeatsLLC/aicrm` | `UnitedBeatsLLC/coreconsole` |
| deployed at | **`excellegacyrealtygroup.site`** | nowhere |
| dashboard | `/dashboard/*` | `/` (shell over `DashboardShell`) |
| maturity | production: white-label sites per domain, billing, MLS scrub cron, voice, client portals | earlier engine: HyperNexus, Inngest, MCP, pipelines/funnels |

Verified: `aicrm/` contains every deployed route name — `calculators` (9 files),
`contracts` (9), `legacyleads` (6), `text-codes` (7), `trust-course` (9),
`tab=voice` (2), `tab=integrations` (2). Its route tree includes
`/(websites)/[domain]/` + `/blog/[slug]`, `/api/billing/{checkout,webhook}`,
`/api/cron/mls-scrub`, `/api/chat/voice`, `/api/client-portal` — surfaces this repo
has no equivalent of.

### The naming trap (root cause of the v0.14.37 error)

The directory called `aicrm` holds `real-estate-crm`. The directory called
`coreconsole` holds `aicrm`. **Never assume directory name == package name ==
product.** This is precisely what produced the wrong claim corrected in v0.14.37:
route names seen in a browser were matched against the wrong repository.

### Where the parity programme applies

The mandate is **customer-facing technology** — web interface, web client, mobile
app, white-labelled branded pages. That is `aicrm` (v0.67.x, deployed, white-label).

- **Parity layer work belongs in `aicrm`**, next to the surfaces already there
  (calculators L5, documents L6, voice, integrations W5, portals).
- **This repo's gaps are not product gaps.** `TODO.md`'s "calculators is a known
  broken demo" and "voice training has no UI" describe *this* repo; the deployed
  product ships both. Do not treat those as parity debt.
- **This repo's unique strengths** — HyperNexus kernel integration, Inngest, MCP
  routes, pipelines/funnels, the local model bridge — are exactly the *superior
  layer* the parity switch exists to hide and reveal.

### The synthesis

**`coreconsole` is not the product to parity-align; it is the source of the superior
layer.** The two-repo split is not a problem to merge away — it maps almost exactly
onto the two faces of the parity architecture: `aicrm` is what the competitor sees,
`coreconsole` is what the switch reveals.

## [0.14.37] — 2026-12-08

### Correction — `excellegacyrealtygroup.site` is NOT deployed from this repo

`docs/parity/PARITY.md` §4 (shipped in v0.14.36) claimed the deployed instance
"already ships routes this repo's `TODO.md` lists as incomplete" and made reconciling
the two the first task of the parity programme. **That claim was wrong.** Corrected.

Verified by searching this repo for every deployed route name. Results: `legacyleads`,
`OmniLead`, `text-codes`, `tab=voice`, `tab=integrations`, `dashboard/calculators`,
`dashboard/contracts`, `dashboard/campaigns`, `dashboard/deals`, `trust-course`,
`trust-services` — **zero matching files in all cases.** The only `calculators` and
`contracts` hits anywhere in this repo were my own `src/lib/ui/parity.ts` (a feature
id, and a "Type contracts" comment).

The route trees do not even overlap in shape:

| | this repo (AiCRM) | excellegacyrealtygroup.site (RealEstateCRM) |
|---|---|---|
| dashboard home | `/` — 66-line shell over `DashboardShell`, 5 sections / 27 sub-tabs | `/dashboard/*` |
| entity routes | `/contacts`, `/(auth)/*`, `/api/*` (54 routes) | `/dashboard/{leads,deals,campaigns,calculators,contracts,settings}` |
| unique | HyperNexus, Inngest, MCP, pipelines, funnels | `legacyleads`, voice + integrations tabs, trust pages |

This repo's `src/app/` is `(auth)`, `api`, `contacts`, `page.tsx` — there is **no
`/dashboard/*` route tree here at all**.

**Two distinct codebases serving the same industry.** No shared source, no submodule
relationship, no route overlap to reconcile.

### What replaces the reconciliation task

An owner question, and it is the highest-value thing to resolve before more parity
elements are built, because it changes which codebase the programme applies to:

1. Are both meant to be **one product**? If RealEstateCRM is the customer-facing
   deployment and AiCRM is the engine, parity should target the *deployed* surface —
   which already has `calculators`, `contracts`, `deals`, voice and integrations this
   repo lacks entirely.
2. Or are they **separate products**? Then this repo needs those surfaces built as
   parity elements (L4–L6, W5, plus voice/omnichannel), and the deployed site is a
   reference implementation to learn from rather than merge with.
3. Either way: **do not rebuild what the deployed site already proves works.**

### Why this keeps happening

Sixth time this session that verifying caught a wrong claim before it hardened — and
this one had *already been committed*. The other five were caught pre-ship. The
lesson is not "be more careful"; it is that a claim derived from two separate
observations (route names seen in a browser, and route names believed to exist in a
repo) needs the join to be tested, not inferred. Route-name resemblance is not
provenance.

## [0.14.36] — 2026-12-08

### Feature — parity architecture (competitor-aligned UI + superior layer behind a switch)

The product has two faces. `parity` shows exactly what a Lofty, GoHighLevel, kvCORE
or Follow Up Boss user expects, in the place they expect it. `enhanced` additionally
reveals everything we do better or that nobody else has. Superior work is always
built and maintained — never deleted — just hidden by default.

Why hide good work rather than lead with it:

1. **Sales credibility.** A broker switching from Lofty can only judge us on whether
   *their* workflow exists in *their* place. If the first screen is novel they cannot
   evaluate it; they just feel lost.
2. **An organising principle.** Every UI change now answers one question: "which
   parity element is this, or which improvement does this unlock?" Work that answers
   neither is not UI work.
3. **A laboratory.** The same element can be implemented more than once, assigned to
   different tenants or users, and compared — so we learn which ordering actually
   wins instead of arguing about it.

### `docs/parity/PARITY.md` — competitor element inventory

**62 elements** catalogued across the shell, contacts, pipelines, automation,
marketing, sales ops, reporting, and white-label. Each recorded as
**meaning → appearance → function**, which is the unit the parity layer keys on, with
per-competitor coverage across Lofty, GoHighLevel, kvCORE and Follow Up Boss.

Notable asymmetries the inventory surfaced:

- **Execution logs (A4)** are GoHighLevel's least-known and most useful feature — the
  answer to "why did nothing happen?". Only GHL and kvCORE ship it well.
- **Calculators (L5)** and **documents (L6)** are a kvCORE differentiator; neither
  Lofty nor Follow Up Boss has them.
- **Onboarding checklists (S8)** are near-universal except Lofty.
- **Lead score (C10)** and **direct mail (M6)** are Lofty-specific strengths.

### The line drawn from the start

Parity matches **layout conventions, information architecture, terminology and
capability** — not a competitor's logo, icon art, illustration set, exact typeface
pairing, or decorative treatment. White-labeling already swaps the brand layer per
brokerage, so cloning those assets buys nothing and only adds exposure. Structure and
function are what make a product feel identical. Written into the spec as an explicit
we-copy / we-do-not-copy table.

### `src/lib/ui/parity.ts` — the switch

Server-authoritative resolution (a client-only flag is trivially inspectable and
inconsistent across a white-labelled deployment). Resolution order:

```
explicit per-feature override
  -> experimental is OFF unless explicitly on
  -> enhanced shows everything
  -> parity shows parity-tier only
```

Three tiers: `parity` (competitors have it), `superior` (ours), `experimental`
(variants under comparison). Unknown feature ids resolve to *hidden* with a
`reason: 'unknown'`, so a typo fails visibly rather than silently showing an element
it should not.

`resolveVariant()` implements the laboratory: named alternative implementations of
the same element (`contactToolbar` has `loft`/`fub` orderings; `shellSidebar` has
`grouped`/`flat`). An invalid preference degrades to a working default, never to a
blank element.

### Reconciliation task discovered — act on this first

The deployed instance at `excellegacyrealtygroup.site` already ships routes this
repo's `TODO.md` lists as incomplete: `calculators`, `contracts`, `campaigns`,
`deals`, `settings?tab=voice`, `settings?tab=integrations`, `marketing/text-codes`,
and `legacyleads` (OmniLead Nexus). Work that is already done must not be rebuilt,
and gaps `TODO.md` believes exist may already be closed. Recorded in `PARITY.md` §4.

### Tests

22 new tests covering every resolution rule, variant fallback, and a coverage
assertion that the catalogue declares all 62 competitor elements. **103 tests
passing** (was 81).

## [0.14.35] — 2026-12-08

### Tooling — real CDP browser audit harness (`tools/cdp-audit/`)

The QA blocker is cleared: Edge is now exposing CDP on `127.0.0.1:9222`, so the
browser audit can actually run.

Built a raw CDP client (`cdp.mjs`), a route discovery pass (`discover-routes.mjs`),
and a full telemetry sweep (`sweep-routes.mjs`). Raw protocol rather than
Puppeteer/Playwright because those **launch** a browser, and the requirement is to
**attach** to the user's running Edge without touching their profile or open tabs.
The harness opens its own tab per sweep and closes only what it created.

### Audit result — `excellegacyrealtygroup.site` (RealEstateCRM)

18 routes swept. **Zero console errors, zero uncaught exceptions, zero failed
network requests.** One HTTP 404. The application is clean at the route level.

| signal | count |
|---|---|
| console errors | 0 |
| uncaught exceptions | 0 |
| failed network requests | 0 |
| HTTP 4xx/5xx | 1 |

Two findings beyond the totals:

- **Route inventory is wider than the landing page reveals.** DOM discovery from `/`
  found 8 links; the true inventory is 18. Eight routes are live and working with no
  link from the public page — including `calculators`, `contracts`, `campaigns`,
  `settings?tab=voice`, `settings?tab=integrations`, and `legacyleads` (OmniLead
  Nexus). Several of these correspond to items `TODO.md` still lists as incomplete in
  this repo, which is worth reconciling.
- **A mangled Windows path shipped as a route.** `/Program%20Files/Git/dashboard/settings`
  is `C:\Program Files\Git\...` URL-encoded into a URL. It 404s and renders nothing.

### Two methodology corrections — verify before reporting

Both were my own probe's signals, caught by checking instead of trusting:

1. `rootChildCount` reported `root=0` on healthy routes and would have been a fleet
   of false "blank shell" defects. The selector matched an anonymous empty wrapper;
   one such route had 13k characters of text and 152 links. Replaced with a
   `rendered` signal (text length + control count).
2. Framework detection reported `isNext: false` on a Next.js app. The probe looked
   for `#__NEXT_DATA__` (Pages Router); this is **Next 15 App Router** — evidenced by
   `next-route-announcer` and `script[id^="_R_"]`.

Fourth and fifth times this session that verification caught a signal about to
become a wrong claim. The pattern is now documented in the audit report itself.

### Coordination with Muse.ai — blocked, not faked

The Muse.ai tab is on the product **login/landing page** ("Log in or create an
account"), exposing 1 input and 3 buttons, with no transcript and no composer. There
is no project chat thread to coordinate with. No authentication was attempted. The
dual-agent cross-check needs the user to log in and open this project's thread.

## [0.14.34] — 2026-12-08

### Docs — handoff addendum for v0.14.30 → v0.14.33

Extended `HANDOFF.md` to cover the four releases that landed after the main handoff
was written, so a successor gets the full picture rather than stopping at v0.14.29.

Records the `MEMORY.md` version/database corrections, the `DEPLOY.md` environment
reference (21 variables read, 3 documented), and the prototype SPA finding.

### The lesson worth carrying out of this session

Stated explicitly in the handoff because it recurred: **three times, checking before
acting caught me about to ship a wrong claim.**

- `KernelHealth` / `MemoryEntry` were flagged as dead exports. They are load-bearing.
- The Prisma `url` documentation claim looked false. It was true — `PropertyImage.url`
  is a model field, not the datasource property.
- The prototype SPA looked like it shipped in every deployment. It does not; it is
  absent from `.next/standalone/public/`.

Each would have been a confident, wrong "fix" if I had acted on the signal instead of
verifying it. Tooling output is evidence, not a verdict. Written down so the pattern
outlives the session.

No code changed.

## [0.14.33] — 2026-12-08

### Docs — a second CRM UI is publicly reachable in `public/`

Investigated the `npm run start:proto` entrypoint flagged last pass. It is not a
second application in the way I first assumed — `server.js` is only a 19-line static
file server — but what it serves turned out to be more interesting.

`public/` contains a **complete prototype CRM interface**: `index.html` (116 lines),
`app.js` (20 KB, carrying its own agent roster and business logic), and `styles.css`
(4.6 KB). Because `public/` is Next's static asset directory, those are reachable
through the real product:

```
GET /aicrm/app.js      -> 200
GET /aicrm/styles.css  -> 200
GET /aicrm/index.html  -> 200
```

Verified against the running server, not inferred. `server.js` additionally prints
`AICRM running at http://localhost:4173`, which presents a static file server as
though it were the product.

**Two corrections to what I expected going in**, both caught by checking first:

- These files are **not** in `.next/standalone/public/`, so they do *not* ship via
  `scripts/start-standalone.mjs`. My initial claim that they ship in every deployment
  was wrong; they reach production only through `next dev` / `next start`.
- `server.js` is not the merged Express CRM app I expected — it is 19 lines of static
  file serving.

**Deliberately not archived.** Commit `5e27002` is titled "Retain WIP", so keeping this
was an explicit decision and not mine to reverse quietly. Recorded as an open question
instead: should a second, competing CRM UI be publicly reachable at all? The options
are laid out in `TODO.md` — archive it and drop `start:proto`, or move it out of
`public/` so it stays in-tree but stops being served.

No code changed.

## [0.14.32] — 2026-12-08

### Docs — complete environment variable reference in `DEPLOY.md`

Scanned `process.env` across `src/` and diffed against `DEPLOY.md`. The code reads
**21** environment variables; the deploy guide documented **3**. A deploy following
its own instructions would start and then silently fall back on most features.

Added a full reference covering every variable, grouped by what it gates:

- **Required** — `DATABASE_URL`, `ENCRYPTION_SECRET`, `JWT_SECRET`, with the
  consequences of rotating each (changing the encryption secret orphans every stored
  vault key; rotating JWT logs everyone out).
- **Database modes** — the runtime choice between `PrismaPg` and `PrismaLibSql`, and
  the note that SQLite paths resolve against the **project root**, which is
  load-bearing for the standalone deploy.
- **Delivery providers** — all six, marked as stubs, with the explicit note that until
  they are set, campaign sends record **failed** with a reason rather than claiming a
  lead was contacted.
- **Local orchestrators** — the four variables added in v0.14.25 (`HERMES_AGENT_URL`,
  `OPENCLAW_URL`, plus `_PATH` overrides), which had never been documented anywhere.
- **HyperNexus**, **MLS**, and **misc**, including which values are secrets and which
  fail closed when absent (`MCP_TOKEN`, `MLS_WEBHOOK_SECRET`).

Each entry carries purpose, default and behaviour-when-missing, so an operator can
reason about a partial configuration instead of guessing. Closing note in the section:
if you add a variable to the code, add it here in the same change.

No code changed.

## [0.14.31] — 2026-12-08

### Docs — `MEMORY.md` corrected against reality

Audited the required doc set (Section 4). `VISION.md`, `MEMORY.md` and `IDEAS.md`
looked like stubs by line count — they are not; they are dense and complete. But
`MEMORY.md` predated this session and carried **two factual errors** that would
mislead a successor.

**Corrected:**

- `Next.js 16` → **15.5.27**. Wrong major version. Now tells the reader to verify
  against `node_modules/next/package.json` rather than trusting the line.
- `Database: PostgreSQL` → **dual-mode**. `src/lib/db/prisma.ts` picks the adapter at
  runtime from `DATABASE_URL`: `postgresql://` → `PrismaPg`, anything else →
  `PrismaLibSql` defaulting to `file:./dev.db`. Calling this project "PostgreSQL" is
  misleading about the out-of-the-box default, which is what the dev and demo paths
  actually use.

**Verified, not assumed:** the Prisma-v7 claim that `url` is gone from
`prisma/schema.prisma` is **correct**. I suspected it was wrong because `url` appears
at line 378 — checked, and that is `PropertyImage.url`, a model field, not the
datasource property. The datasource block carries only `provider`. Checking kept me
from shipping a false correction.

**Added**, so the next model inherits it rather than rediscovering it:

- A **Critical Gotchas** section: Prisma's silent `undefined`-filter drop (the live
  IDOR), "registered ≠ working", lint-signals-are-not-verdicts, and the ~9-minute
  build that fakes a failure at `code 143`.
- SQLite path anchoring to project root — load-bearing for the standalone deploy.
- `requireBrokerageSession()`'s narrowed-type defence, and that there must be exactly
  one `sessionTenantId()`.
- Codebase traits for everything added this session: `local-bridge.ts`,
  `campaign-scheduler.ts`, `session-guard.ts`, `start-standalone.mjs`, and an explicit
  note that `lib/delivery/{resend,twilio}.ts` are still stubs.

No code changed.

## [0.14.30] — 2026-12-08

### Docs — Session 8 handoff for successor models

Prepended a full handoff to `HANDOFF.md` covering v0.14.21 → v0.14.29, written for a
model that has none of this context. It records the nine releases, the verification
baseline, and — more importantly — the four things that were **not** obvious at the
start of the session and would otherwise have to be rediscovered the hard way:

1. **Prisma silently drops `undefined` filters.** That single behaviour produced the
   live cross-tenant IDOR on secrets/properties, and it is invisible until it leaks
   data. The guard pattern that closes it is documented with the reason it narrows by
   rebuilding the object rather than casting.
2. **"Registered" does not mean "working."** Both the local model bridge and the
   campaign scheduler had the shape of finished code — imported, called, returning a
   result — while doing nothing. Named as a pattern to keep hunting, not just two bugs.
3. **A lint signal is evidence, not a verdict.** Tooling asked three times this session
   for the removal of working code. Root-caused: Knip is not a dependency of this
   project, and the editor's bundled copy does not model Next.js routing, so anything
   referenced through a Next convention reads as unused. Explicit instruction not to
   "fix" it with a config the project would not run.
4. **Build slowness is environmental.** A `code 143` build failure was my own harness
   timeout, not a regression. Recorded so the next model does not chase it.

Also recorded the Inngest `createFunction(config, handler)` trigger shape, the
standalone-asset staging that is load-bearing for deploys, and the gate table for
remaining work (delivery credentials, deploy target, Edge CDP flag, Muse.ai thread).

No code changed.

## [0.14.29] — 2026-12-08

### Docs — root cause of the recurring "unused export" signal

Those `knip:export` advisories have now fired several times this session, each time
pointing at code that is demonstrably in use. Traced it to the bottom this time
instead of just re-verifying.

**Knip is not a dependency of this project at all** — not in `dependencies`, not in
`devDependencies`, not present in `node_modules`, and there is no `knip.json` or
`knip` key in `package.json`. The advisories come from the editor's bundled analysis
tooling running on **default** config, which does not model Next.js file-based
routing. So anything exported from a module and referenced only through a Next
convention reads as "unused":

- an Inngest function registered by name in `src/app/api/inngest/route.ts`
- an API route handler discovered by the filesystem
- a type that appears in its own module's public signature

`campaignStepExecutor` is correctly registered and has been flagged repeatedly for
exactly this reason.

**The tempting fix is wrong.** Adding a `knip.json` would look like addressing the
lint, but the project does not run Knip, so that config would itself be unused. The
right response is to verify against the signatures and the registration site, then
move on. Documented in `TODO.md` next to the exports themselves so the next pass does
not "tidy" working code.

No code changed. This is the difference between a signal and a verdict.

## [0.14.28] — 2026-12-08

### Docs — three more "open" items were already done

Continued the roadmap reconciliation from v0.14.27 and found the same drift in the P2
list. All three were verified against a real run rather than assumed:

| item | actual state | evidence |
|---|---|---|
| `jose` Edge-Runtime build warnings | resolved | full `next build` → **0** matches for `jose` |
| 4 unused-var lint warnings | resolved | `npx eslint src prisma` → **exit 0, zero output** |
| ESLint flat-config migration | complete | `eslint.config.mjs` present, `.eslintrc.json` gone, no deprecation warning |

The `jose` entry is worth a note: it described a real warning ("a Node.js API is used
(CompressionStream)…") that trained people to ignore build output. That is a genuine
harm, and it is now gone — but the fix landed without the checklist being updated, so
it kept appearing as future work.

No code changed in this release. Each item is marked done with the command that proves
it, so anyone can re-run the check instead of trusting the checkbox.

**Remaining open work is now accurate:** the only real P1 is SMS/Email delivery
(blocked on credentials), plus the recorded "do not delete these exports" trap and the
longer-horizon dashboard consolidation.

## [0.14.27] — 2026-12-08

### Docs — roadmap reconciled with reality, and a false positive recorded

Updated `TODO.md` to match what actually shipped this session rather than leaving
three items listed as open that were closed days ago:

- **Session-plumbing consolidation** — closed in v0.14.21–0.14.22. Every route that
  filters on `brokerageId` now goes through `requireBrokerageSession()`.
- **Campaign scheduler** — closed in v0.14.26 (its fetch step was a stub and its
  dispatched event had no handler).
- **Local model bridge** — closed in v0.14.25.

**SMS/Email delivery remains the one open P1**, and it is now clearly the only thing
between the scheduler and real sends — previously that dependency was spread across
two vague bullets.

### Recorded: a "delete this dead code" trap

A tool flagged `KernelHealth` and `MemoryEntry` in `src/lib/hypernexus/client.ts` as
unused exports. Investigated rather than acted on it, and they are **load-bearing**:
`KernelHealth` is the return type of `hypernexusHealth()` and the target of its
`isKernelHealth` type guard; `MemoryEntry` is the parameter type of
`hypernexusMemoryAdd()`. Both must stay exported so callers can name them — removing
them forces `any` or inline types, a regression.

The flag is a false positive: it tracks *cross-module* imports, while these types sit
in their own module's public surface. Wrote it into `TODO.md` explicitly so a future
cleanup pass does not "tidy" working code. Verifying before deleting is the whole
lesson; a lint signal is evidence, not a verdict.

No code changed in this release. `tsc` clean.

## [0.14.26] — 2026-12-08

### Feature — the campaign scheduler actually schedules

The hourly `campaign-scheduler` Inngest function looked finished: it was registered,
it had a cron, it returned `{ processed: N }`. It was not. Its fetch step was a stub —
`// Prisma call would go here`, returning `[]` — and the `campaign/execute.step` event
it dispatched **had no handler at all**. So it ran every hour, reported `processed: 0`,
and no campaign ever moved. Another "looks wired, isn't" gap of the same family as the
local model bridge.

**Fetch step is now real.** Queries `CampaignExecutionLog` rows with `status: "queued"`
on campaigns whose `status` is `ACTIVE`, oldest first, capped at 50 per tick. Scoping
to `ACTIVE` is deliberate: a DRAFT campaign has not launched and a PAUSED one was
stopped on purpose, so neither should have its queue drained just because rows exist —
those rows wait and run when the campaign is activated.

**New `campaignStepExecutor`** consumes the dispatched events, and is registered in
`/api/inngest` — without that registration the tick would fan out events nothing
consumes, which is exactly the half-wired state being closed here.

Two correctness properties this leans on:

- **No double-sending.** A step is *claimed* atomically before any side effect, via
  `updateMany` filtered on `status: "queued"`. The returned count is the race
  resolution: 0 means someone else owns it, so we do nothing. A read-then-write would
  let two overlapping events both see `queued` and both send.
- **Honest status.** `status` is the only record of what happened to a lead. A row is
  marked `completed` only once the thing it describes really happened; an unconfigured
  delivery provider is recorded as `failed` with the reason, never as contacted. A
  thrown error still lands on a terminal status so no row is stranded in `processing`,
  which is indistinguishable from work in flight.

Also fixed while wiring it: the trigger belongs *inside* the `createFunction` config in
this Inngest version (matching the cron function above it), not as a third argument —
caught by `tsc` before it could ship.

`tsc` clean, `eslint` clean, **all 81 tests pass**, `next build` exits 0 (54/54).

## [0.14.25] — 2026-12-08

### Feature — local model bridge: Hermes Agent / OpenClaw actually work now

The dashboard let a user pick "Hermes Agent" or "OpenClaw" as a provider
(`src/components/ModelManager.tsx`), and the router listed them in `LOCAL_MODELS` —
but **nothing ever talked to them**. Selecting either returned 400 "must be called
directly, not via the router", so the feature was UI-only: it looked configured and
did nothing. This closes the "UI present, backend missing" gap.

**New: `src/lib/llm/local-bridge.ts`.** An HTTP adapter speaking OpenAI-compatible
`POST /v1/chat/completions`, the lowest-friction contract both orchestrators accept.
Everything is env-overridable (`HERMES_AGENT_URL`, `OPENCLAW_URL`, plus `_PATH`
overrides) so nothing is hardwired to a developer's machine. Defaults target a
same-host install.

**Design decision kept, made explicit:** local orchestrators are still *not*
auto-routed. They are agents carrying their own tools, memory and session state, not
interchangeable completion endpoints — folding them into the router's cost-based
chooser would be wrong even if it were easy. But naming one by hand is an
*instruction*, not a routing guess, so explicit selection now dispatches through the
bridge and answers in the **same response shape** as the cloud path, so a caller
cannot tell the two apart.

**Failure modes are deliberately kept distinct.** An unreachable host, a non-2xx, and
a 200 carrying no completion text are three different operational problems, so all
three raise `LocalBridgeError` rather than collapsing into an empty success. The
silent-empty option is the dangerous one: an agent that believed Hermes answered would
act on nothing. Local runs have no per-token price and no vault key, so those fields
hold honest placeholders (`'N/A (local)'`) rather than invented numbers.

**Also added:** `probeLocalProvider()` so the settings UI can show a real
connected/not-connected state instead of trusting a saved URL. It confirms
reachability only — a green result means "answering", not "fully working".

### Tests — 22 new (81 total, up from 59)
Split across three suites to match the repo's small-suite convention:
`local-bridge.test.ts` (request/response shaping), `local-bridge.errors.test.ts`
(the failure modes above), `local-bridge.probe.test.ts` (probe + guards), with shared
stubs in `local-bridge.testkit.ts` so the hand-rolled `Response` cast exists once.

`tsc` clean, `eslint` clean, **all 81 tests pass**, `next build` exits 0 (54/54).

## [0.14.24] — 2026-12-08

### Security — CI supply-chain hardening (`.github/workflows/ci.yml`)

Three changes to the pipeline, all in the "nobody can re-point what runs with our
secrets" category.

**1. Pinned every action to an immutable commit SHA.** `actions/checkout@v4` and
`actions/setup-node@v4` were floating major tags. A tag is **mutable** — anyone who can
push to it controls what code runs in our CI with our `GITHUB_TOKEN`. A commit SHA
cannot be moved, so the ref is now fixed. The readable version is kept as a comment
directly above each ref so humans and dependency bots can still tell what it is.

Resolved from the official repos (both tags are lightweight, so the tag SHA *is* the
commit SHA):

| action | SHA | version |
|---|---|---|
| `actions/checkout` | `11d5960a326750d5838078e36cf38b85af677262` | v4.4.0 |
| `actions/setup-node` | `49933ea5288caeca8642d1e84afbd3f7d6820020` | v4.4.0 |

**2. `persist-credentials: false` on both checkout steps** (zizmor `artipacked`).
`actions/checkout` writes the `GITHUB_TOKEN` into `.git/config` by default, which means
any later step — or a compromised build tool invoked by one — can read it and push to
the repo. We only ever need checkout to *read*. This keeps the token out of the git
config entirely.

**3. Formatting:** version comments moved onto their own lines so every action ref line
stays well under the 80-column lint limit. Verified: no line exceeds 80, and the
workflow parses cleanly as YAML.

### Verified
- All three action refs are full 40-hex SHAs (checked programmatically, not by eye).
- Every pin retains a readable `# vX.Y.Z` version comment.
- `js-yaml` parses the workflow with no errors.

## [0.14.23] — 2026-12-08

### Maintenance — removed a duplicated tenant-resolution helper

`/api/contacts` carried a **private copy** of `sessionTenantId()` that was
behaviorally identical to the canonical one in `src/lib/auth/tenant.ts`. Deleted the
copy and imported the shared implementation.

Why this is not cosmetic: tenant resolution is the single routine that stands between a
query and a cross-tenant read. Two copies of it means one can drift while the other is
fixed — and the copy that drifts reintroduces exactly the leak the helper exists to
prevent, without any test failing. There is now one implementation.

`tsc` clean, `eslint` clean, **all 59 tests pass**, `next build` exits 0 (54/54 pages).
Verified live: `/api/contacts`, `/api/campaigns`, `/api/audit` all return **200**
authenticated and **401** unauthenticated.

### Consolidation status
The auth-guard sweep is now complete for every route that filters on `brokerageId`.
`/api/campaigns` and `/api/contacts` still use the raw session, but both scope through
`sessionTenantId()` and do not filter on `brokerageId`, so the undefined-filter hazard
does not apply to them.

## [0.14.22] — 2026-12-08

### Security — continued the session-guard consolidation (5 more handlers)

Migrated the remaining tenant-scoped routes off the raw `getSession()` pattern:

| route | handlers | prior risk |
|---|---|---|
| `/api/pipelines/board` | 1 | `where: { brokerageId: session.brokerageId }` |
| `/api/team/[id]` | 2 | `where: { id, brokerageId: ... }` — id-alone IDOR |
| `/api/team/invite` | 1 | `where: { id: session.brokerageId }` |
| `/api/contacts/import` | 1 | `where: { brokerageId: ..., isDefault: true }` |

Same root cause as v0.14.21: `brokerageId` is optional on the raw session, and Prisma
**drops an undefined filter**, silently widening a scoped query to every tenant. Each
handler now gets a narrowed `BrokerageSession` from `requireBrokerageSession()`.

The migration deliberately binds `const { session } = auth` rather than destructuring
only `brokerageId`, so existing `session.userId` / `session.role` usages are untouched
while `session.brokerageId` becomes non-optional. Much less invasive, and the compiler
still verifies every use.

Verified live against `next start`:
- authenticated: `pipelines/board` 200, `team` 200, `campaigns` 200;
  `contacts/import` and `team/[id]` return **405** to GET, which is correct — they are
  POST/PUT-only handlers, not a regression.
- unauthenticated: **all five return 401**.

`tsc` clean, `eslint` clean, **all 59 tests pass**, `next build` completes 54/54 pages.

### Build note
A build run reported "worker exited with code 143" — that was my own harness timeout
sending SIGTERM during `Collecting page data`, not a build defect. Re-running with a
realistic budget exits **0**. Worth knowing before anyone chases a phantom regression.

### Remaining
`/api/campaigns` and `/api/contacts` still use the raw session, but both scope through
`sessionTenantId()` rather than filtering on `brokerageId`, so they are a lower and
*different* risk. `/api/contacts` also carries a private copy of `sessionTenantId()`
duplicating `lib/auth/tenant.ts` — a cleanup candidate, not a security hole.

## [0.14.21] — 2026-12-08

### Security — closed a live cross-tenant IDOR shape on secrets and properties

Started the `requireSession()` consolidation and immediately found the bug class it
exists to prevent. `/api/secrets/[id]` and `/api/properties/[id]` both queried with
`where: { id, brokerageId: session.brokerageId }` using the **raw** session, where
`brokerageId` is optional (`brokerageId?: string`).

That is not a theoretical concern. **Prisma silently drops an `undefined` filter**, so
if that field were ever absent the query degrades to `where: { id }` — and a single
record lookup by id alone is a textbook IDOR: one brokerage reading another's stored
secrets. The failure is completely silent; it looks like a working feature.

Both routes now use `requireBrokerageSession()`, which returns a `BrokerageSession`
whose `brokerageId` is a **non-optional string**. The narrowing is done by rebuilding
the object, not with an `as` cast, so the compiler rejects any handler that reaches for
an unverified `brokerageId` — the type system now enforces what a comment used to ask
for. 6 handlers migrated in total (3 per file).

Verified live: authenticated `GET /api/secrets` and `/api/properties` return **200**;
all four unauthenticated variants (including the `[id]` paths) return **401**. `tsc`
clean, `eslint` clean, **all 59 tests pass**.

### Progress on the consolidation
24 routes still hand-roll `getSession()`; 15 already use the guard. This pass migrated
the highest-risk subset — those filtering on `brokerageId` — rather than doing a
mechanical sweep. The remaining routes mostly scope through `sessionTenantId()` or do
not filter on brokerage at all, so they need individual reading, not a regex.

## [0.14.20] — 2026-12-08

### Docs — cleared stale backlog, so the roadmap stops lying

`TODO.md` and `ROADMAP.md` still listed four items as open that have been finished for
several releases. A roadmap that claims done work is pending is worse than no roadmap:
it sends the next person (or agent) to redo finished work, or to re-solve a decision
that was already made.

| Item | Actually resolved in |
|---|---|
| Build validation "needs re-enabling" | Already **on** — those `next.config.ts` lines are commented out, and every build since 0.14.14 logs "Linting and checking validity of types ..." |
| Authenticated end-to-end sweep | v0.14.13–0.14.14 (`QA.md`) |
| `next start` vs `output: standalone` | Decided — `npm start` runs `scripts/start-standalone.mjs` |
| Dashboard consolidation | v0.14.10 |

Two of these are corrections to my own earlier reporting as well: I repeated the "turn
build validation back on" line without checking `next.config.ts`, where the answer was
in a comment block I had already read.

### Resolved — the blessed server entrypoint

Recorded the decision rather than re-deciding it: **`npm start`** runs
`scripts/start-standalone.mjs`, which stages `.next/static` and `public/` before serving
`.next/standalone/server.js`. That staging is load-bearing — `next build` copies neither
tree into the standalone output, so the raw `server.js` serves an unstyled skeleton
while its logs look perfectly healthy. `npm run start:next` exists only for parity and
warns that it does not support `output: 'standalone'`.

### Verified
No behavioural change — documentation only. `tsc` clean, all 59 tests pass, build green
(unchanged from 0.14.19).

## [0.14.19] — 2026-12-08

### Added — CI (`.github/workflows/ci.yml`)

Nothing enforced the gates we have been running by hand. `eslint`, `tsc --noEmit`,
`vitest run` and `next build` only ran when someone remembered to run them.

Two jobs:

**`checks`** — install, `prisma generate`, lint, type-check, tests, build. Prisma
generation runs first on purpose: without the generated client, `tsc` fails for reasons
unrelated to the diff under review.

**`repo-hygiene`** — repository invariants that a build gate cannot see:
- *No tracked file is silently ignored.* This is the exact v0.14.18 bug: an upstream
  `.gitignore` listed `dev.db`, which would have dropped the seeded database from
  future commits while `git status` stayed green.
- *Version strings agree* across `VERSION.md`, `package.json` and `CHANGELOG.md`.

`NODE_OPTIONS=--tls-max-v1.2` is deliberately **not** in the workflow. It is a property
of this workstation's network path, not the project; encoding it in CI would turn a
local workaround into an apparent project requirement.

### Caught my own broken check before it shipped

My first draft used `git ls-files -vi --exclude-standard`. That command **fails** —
`-i` requires `-o` or `-c` — with `fatal: ls-files -i must be used with either -o or
-c`, and it emits empty output. The guard therefore reported "OK" unconditionally.
A check that cannot fail is worse than no check, because it manufactures confidence.

Two things are worth recording:
- `git ls-files -v` is *verbose*, not "verify"; `-i` is the **invert/ignored** filter.
  The correct form for tracked-but-ignored files is `git ls-files -ci`.
- The error surfaced in my own test harness as a passing result. It only became visible
  because I read the command output instead of the summary line.

The fix is verified with a **positive control**: created a real violation (a file both
tracked and ignored), confirmed the check reports it, then removed it and confirmed the
repo is clean. An unproven guard is not a guard.

Also hardened per zizmor: explicit `permissions: contents: read` so the workflow does
not inherit the default token scope.

## [0.14.18] — 2026-12-08

### Merged upstream WIP, and caught it untracking the database

`origin/main` had moved ahead with a retained WIP: a small standalone SPA prototype
(`server.js` + `public/`), a `start:proto` script, and `BUSINESS_PLAN.md`. Merged in
full — it is additive and opt-in (`npm run start:proto` on its own port), so it does
not touch the Next.js app. `public/` is Next's static-asset directory; the prototype's
`index.html` lands at `/aicrm/index.html` and never shadows the app's own routes.

**The `.gitignore` it carried would have silently untracked `dev.db`.** It listed
`dev.db` alongside the SQLite sidecars. That contradicts the standing rule that
databases stay in git, and it would not have failed loudly: `git status` stays clean
because the file is already in the index, so the seeded demo database would simply stop
appearing in future commits. Discovered on inspection before it could do damage.

Corrected so that only the genuinely volatile files are ignored:
- **`dev.db` — tracked** (430 KB seeded demo database), as the directive requires.
- `dev.db-journal` / `dev.db-shm` / `dev.db-wal` — still ignored, and should be: the
  journal is a rollback log and the sidecars are meaningless outside a running process
  and can corrupt a fresh checkout.

Verified after the merge: `dev.db` still tracked, `tsc` clean, **all 59 tests pass**,
build green (21.6 s, 54/54 pages).

## [0.14.17] — 2026-12-08

### Corrected — I was about to "fix" a deliberate choice

`ROADMAP.md` and `STRUCTURE.md` both recorded the port story as *drift*:
"`package.json` says 3007, `DEPLOY.md` says 3010 — reconcile them." I had repeated that
framing in two status reports. **It is wrong.** They are two ports for two contexts:

| Context | Port | Defined in |
|---|---|---|
| `npm run dev` | **3007** | `package.json` |
| Production | **3010** | `APP_URL` in `.env` |

3007 is not an oversight — v0.13.1 moved the dev port off 3001 specifically to avoid
colliding with the LeadG project. "Reconciling" them into one number would have
re-introduced that collision. The fix is to **label both**, not merge them, so the next
person (or agent) does not repeat the same mistake.

`DEPLOY.md` now carries the table and the reasoning; `STRUCTURE.md` carries a correction
rescinding its own earlier note. `ROADMAP.md`'s item is narrowed to the part that is
genuinely still open — choosing one blessed server entrypoint between `next start` and
`node .next/standalone/server.js`.

### Fixed — DEPLOY.md pointed at a database that does not exist

The deployment notes said local dev uses `prisma/dev.db`. **There is no `prisma/dev.db`**
— the database is `dev.db` at the project root. This is the same area as the
standalone-path bug fixed in 0.14.10, and the stale path is exactly how someone
re-creates it: follow the doc, make `prisma/dev.db`, and you have a second empty
database that SQLite created silently.

The entry now names the real path, explains why `prisma.ts` anchors relative `file:`
URLs to the project root (so `node .next/standalone/server.js`, which runs with cwd
`.next/standalone`, opens the same file), and points at `GET /api/health`'s
`checks.schema` as the way to catch a mis-resolved path.

Also updated the base-path entry to name `withBasePath()` from `src/lib/base-path.ts` as
the single source of truth, replacing the reference to the middleware's private copy.

### Housekeeping
- `ROADMAP.md`: marked tenant isolation complete — the hardcoded `tenant-123` in
  `src/app/page.tsx` is gone and the tenant resolves from the verified JWT claim via
  `src/lib/auth/tenant.ts` (fixed in v0.14.1). It was still listed as open.

## [0.14.16] — 2026-12-08

### Added — `GET /api/tasks/[id]` was missing

Every other `[id]` route (contacts, campaigns, properties, secrets) exposes the full
GET/PATCH/DELETE trio. Tasks did not: a task could be created, updated and deleted but
never fetched by id, so any consumer needing one record had to pull the whole list and
filter client-side. Now consistent with the rest of the API.

Scoped by `agentId` exactly like its PATCH/DELETE siblings — another agent's task id
returns 404 rather than leaking across the brokerage.

Verified live: 200 for a real task, **404** for an unknown id, **401** unauthenticated.

### Fixed — the HyperNexus health response was asserted, not validated

`hypernexusHealth()` did `res.data as unknown as KernelHealth` — the same class of trust
gap as the session-token cast removed in 0.14.15, and the same thing the README bans.
`kernelFetch`'s error path already returns `{ error: string }` in `data`, so the cast
could hand the caller an object with `ok: undefined` and let it report a healthy kernel
from a **failed** request. A type guard now rejects malformed responses to `null`, the
same signal as unreachable.

This leaves 4 remaining `as unknown as` occurrences, all benign and local (window-global
extension, a mock-data type, and one in `hypernexus/workflows.ts` with its own safety
rationale documented inline).

### Verified
- `tsc` clean, `eslint` clean, **all 59 tests pass** (8 files).
- Build green (19.5 s, 54/54 pages).

## [0.14.15] — 2026-12-08

### Fixed — session tokens were trusted without validation

The project README bans `as unknown as` outright ("a type error you wrote on purpose").
`verifySessionToken` used one anyway: `return payload as unknown as SessionPayload`.
That was worse than a rule violation. `jwtVerify` hands back **arbitrary claims**, and
a double cast declares them to be whatever we wish they were. A token carrying
`userId: 42` or `role: ["admin"]` would have been believed and flowed into every tenant
lookup downstream.

Replaced with a real type guard. A malformed claim now fails the same way a forged
signature does — `null`, unauthenticated — instead of half-working. Unknown extra
claims are deliberately tolerated so that adding a claim does not invalidate existing
sessions.

Verified: `tsc` clean, `eslint` clean, **all 59 tests pass** (8 files), and end-to-end
login → authenticated dashboard → API access still works while unauthenticated requests
still 307 to login.

### CRUD pass completed (safety-gated)
Ran create → read → update → verify-persisted → delete → verify-gone against contacts,
tasks and campaigns using `[QA-AUDIT-TEST]` records. **Zero test records left behind**
(confirmed by re-query). Contacts complete the full cycle; campaigns likewise.

Two findings, and I want to separate my own error from the product's:
- The `PATCH → 400` results were **my harness's broken shell quoting**, not the API.
  Re-tested cleanly: campaign PATCH returns 200 and the change persists.
- **`/api/tasks/[id]` genuinely lacks GET** — it exports only PATCH and DELETE, while
  `contacts/[id]`, `campaigns/[id]`, `properties/[id]` and `secrets/[id]` all support
  the full GET/PATCH/DELETE. Reading a single task by id is not possible through the
  API. Recorded as an API-completeness gap.

### Known gap — remaining `as unknown as` casts
Removing the auth-path cast leaves **5 real occurrences** (two further grep hits are
comment text quoting the pattern). All are pre-existing and outside the auth path:
`FetchBasePathShim.tsx` (window global), `agents/enrichment.ts` (mock → Prisma JSON),
`hypernexus/client.ts` (external response → `KernelHealth`), `hypernexus/workflows.ts`.
The `hypernexus/client.ts` one is the same *class* of trust gap — an external response
asserted without validation — and should get a type guard next. Not swept up here so
this release carries exactly one behavioural change.

## [0.14.14] — 2026-12-08

### Fixed — social OAuth callback redirected users to a 404

Closing the `[platform]` coverage gap found a real bug rather than just filling a
checkbox. The OAuth callback builds its redirects by hand with `new URL('/...',
request.url)` — and **Next.js `basePath` does not rewrite hand-built absolute URLs**.
So every outcome of connecting a social account (success *and* each failure) sent the
user to `/?socialError=...`, outside the mounted app. `GET /` answers **404**. A user
connecting Facebook or Instagram landed on a dead page and their OAuth result was
never surfaced.

All six redirects in the route now carry the prefix. Verified against a running
server: they land at `/aicrm/?socialError=access_denied` and
`/aicrm/?socialConnected=...`, and that destination now renders instead of 404.

### One source of truth for the URL prefix
`src/middleware.ts` had already been bitten by exactly this bug and documented it in a
comment — then carried its own private copy of `BASE_PATH`. The callback didn't know
the prefix existed. That is how the next occurrence gets missed: duplicated knowledge
of a mount point. Both now import from the new `src/lib/base-path.ts`, which also
exports `withBasePath()` so the next hand-built redirect can't silently drop it.

### Coverage now genuinely complete
The route sweep exercises dynamic segments properly (`[platform]` as well as `[id]`):
**54/54 routes acceptable.** The callback's own 307 is correct behaviour — it is a
redirect endpoint.

## [0.14.13] — 2026-12-08

### Verified — the unified dashboard in a real browser

Ran the UI sweep through a real browser against `next start`, not sampled from source.
Full evidence in `QA.md`.

- **Login flow**: labelled form, session established, and unauthenticated `GET /aicrm`
  still 307s to `/aicrm/login` — no dashboard leak.
- **All 5 sections and 27 sub-tabs switch correctly**: CRM Core (6), Growth (6),
  AI & Automation (7), Team & Security (4), Help & Onboarding (4). Every tab carries a
  description, per the UI standard.
- **The lazy-loaded panels genuinely resolve** — the point of the code-split check is
  that rendering a tab label is not proof the panel works. Verified bodies for Vault
  ("Secure Vault", Add Secret, and the note that keys are write-only and never echoed),
  Audit Log (append-only, "Agent Chain of Thought"), and Help Center (FAQ with
  numbered onboarding steps).
- **Browser console is clean** — zero errors, zero uncaught exceptions across the whole
  click-through.

### Added — `QA.md`
Evidence file recording how to reproduce each sweep and what was actually observed,
including the gaps that remain rather than reporting a clean sheet:
- `/api/social/callback/[platform]` is untested (the route harness only substitutes
  `[id]` segments) — untested, not proven broken.
- CRUD flows across all 27 sub-tabs are not each exercised end to end.
- Edge CDP `:9222` was unavailable (the user's Edge runs without the debug flag and
  restarting their browser is out of scope), so `agent-browser` was used instead.

## [0.14.12] — 2026-12-08

### Fixed — `/api/inngest` returned 500 on a fresh install

First full authenticated sweep of all **54 API routes** (48 clean) surfaced one real
defect: `GET /api/inngest` answered `500 internal_server_error`. The server log named
it precisely — *"In cloud mode but no signing key found. For local dev, set the
`INNGEST_DEV=1` env var."* The Inngest SDK **defaults to cloud mode**, so with no
signing key configured it cannot initialise and the route throws.

`.env.example` documented every OAuth provider but never mentioned Inngest, so a fresh
checkout hits this 500 with no hint as to why. It now documents the mutually exclusive
choices (`INNGEST_DEV=1` locally, `INNGEST_SIGNING_KEY` + `INNGEST_EVENT_KEY` in
production) and calls out that leaving both unset is the broken state.

Verified: `/api/inngest` now returns **401** (correctly rejecting an unauthenticated
call) instead of 500, with no regression across the routes that previously passed.

### Route sweep results (authenticated, demo tenant)
48 of 54 routes clean. The other six were triaged rather than counted:
- **Four were correct behaviour** — `verify-email`, `hypernexus/kernel/memory`,
  `hypernexus/tools` and `social/connect` all return `400` naming the exact missing
  parameter. That is the API working as designed; the sweep's naive classifier called
  them failures.
- **One was a harness gap** — `social/callback/[platform]` was not exercised because
  the sweep only substituted `[id]` dynamic segments. Not a product defect.
- **One was the real bug** above.

## [0.14.11] — 2026-12-08

### Fixed — the build was hanging, and it was never our code

`next build` (and `next dev`) froze deterministically right after `Environments: .env`,
before "Creating an optimized production build", with idle CPU and flat memory — a
blocking I/O wait, not computation. It looked like our regression and it was not.

**Root cause: Windows Search (SearchHost.exe) held an open handle on
`.next/standalone/dev.db`** — the 0-byte database artifact left behind by the
standalone path bug fixed in 0.14.10. Every build blocked trying to clean `.next`
because that one file was locked by another process. `Move-Item` on it failed with
"The process cannot access the file because it is being used by another process", and
the holder resolved to `SearchHost` (PID 20180). Windows Search indexes `.db` files.

This is why it looked so convincing as a code regression: the stall was deterministic,
survived priority changes and cache clears, and began right after our database work.

**How it was isolated** (each rule-out was a measurement, not a hunch):
- Not CPU starvation: identical stall at BelowNormal *and* Normal priority.
- Not our source: a scratch Next app carrying our **real `src/` tree** compiled in 3.5 s.
- Not `.env`, not `tsconfig.json`, not the `src/app` layout: each added to the scratch
  app individually, all compiled fine.
- Not the toolchain: scratch builds ran through to page generation.
- The tell was `mv .next` failing with Permission denied — a locked file, not a hang.

Building to a fresh `distDir` immediately produced a green build, confirming the
diagnosis. Once the handle was released the stale tree was removed and the normal
`distDir` restored.

### Hardened so this cannot recur
- **`.gitignore`** now covers `/.next*/` — not just `/.next/`. Stale generated build
  output must never be committed and reviewed as if it were source.
- **`eslint.config.mjs`** now ignores `.next*/**`. The temporary distDir had been
  getting linted, producing `no-misleading-boolean-comparison` findings on *minified*
  bundles with no counterpart in `src/`. Verified: `src/app/api/assistant/route.ts`
  has no such pattern; the only source matches anywhere are two deliberate
  `x !== false` default-to-true idioms.

### Verified (authenticated, end to end)
- Build green with the restored config: **compiled successfully in 37 s, 54/54 pages**.
- `/aicrm` unauthenticated -> **307** to `/aicrm/login?redirect=%2F` (no dashboard leak).
- `/api/audit` and `/api/approvals` unauthenticated -> **401**. `/api/health` public by design.
- **Health now reports the schema it actually sees**: `{"status":"ok","checks":{"database":"ok","schema":"ok"}}`.
- Demo login succeeds (`demo@aicrm.com`), session cookie set, and an **authenticated
  GET /aicrm returns 200 with 20 KB of the unified dashboard**, all five tabs present
  (CRM Core / Growth / AI & Automation / Team & Security / Help). The 23 panels are
  confirmed wired through `lazy()` imports and code-split per tab.

## [0.14.10] — 2026-12-08

### Added — one unified dashboard
- **23 components (≈3,700 lines of finished UI) were completely unreachable** — zero
  imports anywhere in the app. `Vault`, `TeamManager`, `CampaignManager`, `TaskManager`,
  `PipelineBoard`, `PropertyManager`, `SegmentsPage`, `SwarmConsole`, `ToolCatalog`,
  `AssistantPanel`, `HyperNexusConsole/Dashboard/Guide`, `CoworkDashboard`, `HelpCenter`,
  `HelpChat`, `UserGuide`, `OnboardingTour`, `AgentAuditPanel`, `ApprovalQueue`,
  `ContactList`, `ListingStatusPanel`, `WorkflowBuilder`, `EngineSelector` all compiled
  and shipped as dead weight. The root page mounted exactly five panels.
- **`src/components/dashboard/DashboardShell.tsx`** consolidates every panel onto the
  single root page, grouped into tabs **ranked by value**: CRM Core -> Growth -> AI &
  Automation -> Team & Security -> Help. Section headers state *why* each group exists.
  Every tab carries a description and a `title` tooltip, per the UI-quality standard.
  - **Code-split per tab** (`lazy()` + `Suspense`): unifying the surface did not turn
    first paint into a download of everything.
  - **Visited tabs stay mounted** so switching away does not discard a half-filled Vault
    form or scroll position. Remounting on every switch would silently lose work.
- Five panels were presentational and took props, so nothing could mount them. Thin
  adapters in `src/components/dashboard/adapters/` own their state:
  - `AgentAuditAdapter`, `ApprovalQueueAdapter` — real I/O against two **new APIs**.
  - `HelpCenterAdapter`, `HelpChatAdapter`, `OnboardingTourAdapter` — wire the
    cross-links (Help Center -> chat / tour) through `helpEvents.ts`.

### Added — backing APIs
- **`/api/audit`** (GET) and **`/api/approvals`** (GET + PATCH), backed by the
  `AgentAuditLog` and `ApprovalQueue` Prisma models that existed but had no endpoint.
  Both use `requireBrokerageSession()` so they are tenant-scoped like the rest.
  - The audit log is **deliberately read-only**: an endpoint that can edit or delete it
    would defeat the point of having one.
  - The approval PATCH is a **state machine**: `pending -> approved|rejected` only, and
    returns **409** for anything already decided. A retried request must not be able to
    flip a decision after the action already ran. Lookup is by id **and** `brokerageId` —
    by id alone would be a textbook IDOR letting one tenant approve another's actions.

### Fixed (P1 — the standalone deploy opened the WRONG DATABASE)
- **A relative `file:./dev.db` was resolved against the process cwd**, and the documented
  deploy path (`node .next/standalone/server.js`) runs with cwd `.next/standalone`. SQLite
  did not fail — it silently **created a new empty database** (0 bytes) while the real
  430 KB one with 38 tables sat unused at the repo root. Every query then failed with
  `SQLITE_ERROR: no such table: main.User`, which the login handler surfaced as a 500
  `"Authentication failed"` — a misleading error for a schema problem.
  `src/lib/db/prisma.ts` now anchors relative `file:` paths to the project root.

### Fixed — the health check was lying
- **`/api/health` ran `SELECT 1`, which succeeds against a completely empty database.**
  It reported `database: "ok"` while the app could not serve a single user. A green check
  that hides a broken app is worse than no check at all. It now probes for the `User`
  table and reports `checks.schema` plus an overall `status: "degraded"` when the schema
  is missing — **this is precisely what caught the bug above.**

### Corrected (my own error, third of this class)
- My first version of the root-locator also accepted `VERSION.md` as a marker. That
  **defeated the fix entirely**: `next build` copies `VERSION.md` into `.next/standalone/`,
  so the walk-up matched on its first iteration and returned `.next/standalone` — the
  exact wrong directory — producing yet another empty database. The schema probe caught
  it. Marker is now `prisma/schema.prisma` alone (never copied into the standalone tree).
  **Third time this session I shipped a plausible-sounding fix that was wrong; each time
  it was a measurement — not reasoning — that exposed it.**

### Verified
- Root-locator logic proven in isolation across three cwds (repo root, `.next/standalone`,
  deeper nesting): all resolve to the same real `dev.db`, **38 tables**. Before the fix
  the standalone case resolved to a 0-table empty file.
- `/api/health` on a broken database correctly returns
  `{status:"degraded", checks:{database:"ok", schema:"missing"}}`.
- `tsc --noEmit` 0 errors; `eslint .` exit 0.
- `next build` compiles clean, 0 OOM / 0 warnings, and the route manifest includes the
  new `/api/audit` and `/api/approvals` alongside the unified `/` (3.37 kB first load).
- Unauthenticated: root 307 (no dashboard leak), `/api/audit` and `/api/approvals` 401.

## [0.14.9] — 2026-12-08

### Fixed (test suite reliability)
- **`src/lib/auth/password.test.ts` was flaky** — `should produce different hashes for
  the same password` intermittently failed with `Test timed out in 5000ms`. It is not a
  password-code bug and it is not a bad assertion.

  **Measured before changing anything** (the whole point — the earlier guess would have
  been "bcrypt is slow, raise the timeout"):

      hash 719ms, hash 681ms, compare 748ms, compare 697ms  ->  2845ms for one test body

  `bcryptjs` is the **pure-JS** implementation rather than the native binding, so every
  `hashPassword` / `verifyPassword` at `SALT_ROUNDS=12` is real KDF work. 2.8s idle leaves
  only 2.2s of margin under vitest's 5s default, so the test passes when the box is quiet
  and fails under CPU contention — it was effectively a **canary for machine load**, not
  for the code. A flaky security test trains people to re-run until green, which is the
  worst possible habit for security tests.

  Fix: explicit `BCRYPT_TEST_TIMEOUT = 30_000` on each bcrypt test (~10x the idle
  measurement), documented in-file. Deliberately NOT one of the tempting wrong fixes:
  - not lowering `SALT_ROUNDS` — that would weaken the real KDF to speed up a test;
  - not deleting assertions — the salt-uniqueness check is the one that matters;
  - not a blanket `testTimeout` raise — that would also hide genuine hangs elsewhere.

  If these time out at 30s something IS wrong; that is a regression to investigate, not
  a flake to re-run.

### Verified
- `vitest run`: **59/59 tests, 8 files, all passing** (was 58/59 with 1 flaky).
- `tsc --noEmit` 0 errors; `eslint .` exit 0.

## [0.14.8] — 2026-12-08

### Fixed (P1 — the deploy path was wrong)
- **`next build` with `output: 'standalone'` does NOT copy `.next/static` or `public/`
  into `.next/standalone/`.** Running `node .next/standalone/server.js` right after a
  build serves HTML that references `/aicrm/_next/static/...` and **every asset 404s**
  — the page renders as an unstyled skeleton while the server log looks perfectly
  healthy. Easy to misdiagnose as a code bug.
  Meanwhile `npm start` ran `next start`, which prints its own warning that it does not
  work with the standalone configuration. It booted anyway, which is luck, not a
  supported path.
- **`scripts/start-standalone.mjs`** stages both missing trees (replacing them so stale
  hashed chunk names from a previous build can never mix in) and then serves
  `server.js`. Cross-platform on purpose — the repo is developed on Windows and
  deployed on Linux, and `cp -r` differs enough between them to be a footgun.
  Forwards SIGINT/SIGTERM to the child so a process manager can stop it without
  orphaning a server that then holds the port.
- `npm start` now runs it. `npm run start:next` keeps the old command for parity;
  `npm run stage` stages only, for packaging a deploy.

### Corrected (my own error, again — same class as 0.14.6)
- `src/lib/mcp/server.ts` claimed "`output: 'standalone'` does NOT copy VERSION.md into
  `.next/standalone/`". **Wrong — I assumed it instead of checking.**
  `.next/standalone/VERSION.md` IS present; Next's output file tracer picks it up. The
  fallback chain is kept anyway because the tracer's behaviour is an implementation
  detail, not a contract, but the comment now says what was actually verified.
  **Second time this session I've written a root-cause story from inference rather than
  evidence. The rule going forward: check `git log` / the filesystem first.**

### Verified
- `tsc --noEmit` 0 errors; `eslint` clean on changed files.
- `npm run stage` stages `.next/static` and `public/` into the standalone tree.
- Standalone server on :3015 serves real assets:
  `e2c92ac7d3fdc2ff.css` 46,360 B, `webpack-*.js` 3,495 B, `4bd1b696-*.js` 173,020 B —
  all 200 with non-zero payloads (all would have been 404 before).
- `/api/health` 200, `checks.database: "ok"`.

### Noted (operational)
- **The version in a deploy artifact reflects the build, not the working tree.**
  `VERSION.md` is baked in at build time, so `/api/health` on the artifact above reports
  `0.14.6` even though the tree is at 0.14.8 — it was built before the bump. Documented
  in `DEPLOY.md`: bump *before* building if the deploy must advertise the version.
- Lint rule `no-await-expression-member` fires on `(await x).y` in `mcp/server.ts`.
  Those parens are **correct** — `await x.y` would read `.y` off the unresolved
  promise. Guard-rail, not a defect; left as-is.

## [0.14.7] — 2026-12-08

### Fixed (P0 — cross-tenant reads across 10 more routes)
- **12 remaining `session.brokerageId!` non-null assertions**, in 10 files: `assistant`,
  `communications`, `hypernexus`, `hypernexus/workflows`, `leads/[id]`, `listings/sync`,
  `pipelines`, `properties`, `secrets`, `team`. Same failure mode fixed in 0.14.6 for
  the MCP surface: `brokerageId` is **optional** on `SessionPayload`, so when a session
  had no brokerage bound, `where: { brokerageId: undefined }` made Prisma **drop the
  filter** and the handler read **every tenant's** rows. `secrets`, `team`, `properties`
  and `pipelines` are the sensitive ones.
- All 18 handlers in those files now go through `requireBrokerageSession()`, which
  **fails closed** and narrows `brokerageId` to a non-empty `string` in the type. Every
  `!` became unnecessary and was removed — the compiler now rejects regressions.
- A repo-wide sweep confirms **zero remaining `brokerageId!`** in code (only the
  explanatory comments in `mcp/route.ts` mention it) and **zero `?? ''` / `|| ''`
  tenant fallbacks**.

### Fixed (defensive)
- `assistant/route.ts` called `new URL(request.url)` **outside** its `try` in both GET
  and POST, so a malformed URL would escape as an unhandled 500 instead of the
  handler's clean error envelope. Moved inside the guard in both.

### Tooling
- **`scripts/migrate-tenant-guard.mjs`** — the scripted transform used for this pass.
  Kept because it documents the exact invariant and refuses to proceed on any file it
  cannot fully account for, so a shape it doesn't recognise becomes a loud failure
  rather than a silent half-migration. It is scaffolding, not part of the build.
  (Its first version had inverted accounting — it counted the *import line* as a
  leftover `getSession` reference and so refused to swap imports. Caught by running it
  and reading the output rather than trusting the exit code.)

### Verified
- `tsc --noEmit` 0 errors; `eslint .` exit 0 (3 unused-binding warnings introduced by
  the migration were removed — handlers that authenticate but never read the session
  now simply don't bind it).
- `next build` exit 0, 52 pages, type+lint validation ran, 0 OOM / 0 warnings.
- Unauthenticated requests return **401** across `vault`, `router`, `assistant`, `team`,
  `secrets`, `pipelines`, `properties`, `contacts`; `mcp` returns 405 on GET (POST-only,
  correct). `/api/health` returns 200 publicly with `checks.database: "ok"`.

### Known gap — deploy path
- `next start` warns **`"next start" does not work with "output: standalone"`** and
  tells us to use `node .next/standalone/server.js`. It currently boots anyway, which
  is luck rather than a supported path. Flagged, not silently relied on.

## [0.14.6] — 2026-12-08

### Fixed (P0 — cross-tenant read on the MCP surface)
- **`src/app/api/mcp/route.ts` did `session = { brokerageId: s.brokerageId!, ... }`**
  where `SessionPayload.brokerageId` is **optional** (`brokerageId?: string`). When a
  session had no brokerage bound (an admin, or an account not yet linked), the
  resulting `where: { brokerageId: undefined }` made Prisma **drop the filter
  entirely** and every MCP tool returned **all tenants'** contacts, properties, tasks
  and activity. The `!` suppressed precisely the check that would have caught it, and
  the result looked like a working feature.
  Now routed through `requireBrokerageSession()`, which **fails closed** and narrows
  `brokerageId` to a non-empty string in the type — by rebuilding the session object
  rather than casting, so the compiler verifies the narrowing instead of a comment
  asking nicely.

### Fixed (dependency hygiene — phantom deps)
- **`@eslint/eslintrc` was imported by `eslint.config.mjs` but never declared.** It
  worked only via hoisting from someone else's transitive tree — the kind of
  dependency that breaks `npm run lint` after an unrelated `npm install`. Declared.
- **`dotenv` was imported by the Prisma-generated `prisma.config.ts` but never
  declared** — despite that file's own header saying `npm install --save-dev prisma
  dotenv`. Declared.

### Added
- **`/api/health` — first liveness/readiness probe.** There was none; infrastructure
  had nothing to check. Public by deliberate choice (probes cannot carry a session),
  returning only `{status, version, uptime, timestamp, checks.database}` — no config,
  no env values, no tenant identifiers. The version is already public via the MCP
  `initialize` response, so nothing new leaks. `checks.database` is a single
  `SELECT 1` and the route returns **200 even when it fails**, so a supervisor can
  tell "process alive" from "dependencies happy"; gate rollouts on the field, not the
  status code.
- **`knip.jsonc`** — dependency/export hygiene config. Every exemption is commented
  with WHY, because a bare `ignoreDependencies` list is exactly what a future
  maintainer will "clean up". Documents `eslint-config-next` (loaded by name through
  FlatCompat, invisible to import scanning), `pg`/`@libsql/client` (Prisma driver
  adapters chosen at runtime by `DATABASE_URL` scheme — SQLite dev vs Postgres deploy),
  and `resend`/`twilio` (pre-declared for the delivery stubs).

### Corrected (my own error in the previous release notes)
- 0.14.5 described the empty-middleware-manifest failure as "Next 15.5.12 replicates
  a request-form entry into per-route matchers and drops the global middleware
  export". **That mechanism was wrong** — I inferred it instead of reading the history.
  Per commit `dfb072c`, the real cause was simply that `src/proxy.ts` is **not a Next
  convention filename** (plus Turbopack resolving the wrong workspace root), so the
  middleware file was never discovered at all. `src/proxy.ts` no longer exists — it was
  renamed to `src/middleware.ts`. Corrected in `CHANGELOG.md`,
  `src/lib/auth/session-guard.ts` and `next.config.ts` rather than left to propagate.
  **Lesson recorded: read `git log` before writing a root-cause story.**

### Verified
- `tsc --noEmit` 0 errors; `eslint .` exit 0; `knip` reports **no unused dependencies**.
- `next build` exit 0, 52 static pages, `Linting and checking validity of types ...` ran,
  **0 warnings** (the one remaining `no-unused-vars` was a real false positive on the
  deliberate `const { tags, ...contactData }` rest-exclude idiom; fixed via
  `ignoreRestSiblings: true` in `eslint.config.mjs` rather than a per-site disable).
- `/api/health` returns 200 publicly with `checks.database: "ok"`.
- Unauthenticated `POST` to `/api/vault`, `/api/router`, `/api/mcp` → **401**.

## [0.14.5] — 2026-12-06

### Fixed (P1 — defence in depth)
- **`/api/vault` and `/api/router` had zero handler-level auth** while holding and
  spending encrypted provider API keys. They relied *entirely* on the middleware
  gate. That is not safe enough here, because this repo has already shipped the
  case where the gate silently did not run:
  - `src/proxy.ts` used the plain `NextResponse.next()` request form; Next 15.5.12
    then **dropped the global `middleware` export from the manifest entirely** and
    replicated `proxy.ts` into the per-route matchers. The app served pages normally
    and protected nothing.
  - `output: 'standalone'` deploys that omit the middleware bundle lose the gate
    with no error at all.
  A vault with no second line of defence is the worst route to lose. Both now call
  `requireSession()` directly.

### Added
- **`src/lib/auth/session-guard.ts`** — `requireSession()` guard intended to become
  the single auth surface for the ~35 routes that currently hand-roll `getSession()`.
  Documented at length *why* handler-level auth is not redundant with middleware.

### Fixed (by the pi-lens CI gate, on newly written code)
- `requireSessionOrService()` originally fabricated a `SessionPayload` via
  `null as unknown as SessionPayload` for the service-credential case. The cast lied
  to the type system about the runtime value, and every caller would have had to
  null-check it anyway. Replaced with a discriminated union
  (`{kind: 'session'} | {kind: 'service'} | NextResponse`) so the shape difference is
  enforced by the type checker instead of hidden by a cast.
  **The gate is working as intended — it caught a bad pattern in code written this
  session, in the same minute it was written.**

### Verified
- `tsc --noEmit` 0 errors; `eslint` clean on all changed files.
- `next build` exit 0, 68 routes, `Linting and checking validity of types ...` ran.
- **Middleware manifest confirmed non-empty and correct** (the actual silent-failure
  surface): `name: "src/middleware"` (not `src/proxy`), matchers cover the `/aicrm`
  basePath, bundle 107 KB carrying the auth logic.
- Unauthenticated `GET`/`POST` on `/api/vault` and `/api/router` all return **401**.
- MCP `initialize` reports `0.14.5` from `VERSION.md`.

### Operational note
- `next build` crashed with `JavaScript heap out of memory` (exit 134) on a retry,
  with **139 concurrent `node.exe` processes** on the box and 18 GB free. Not a code
  regression — a resource ceiling. Rebuilt at `--max-old-space-size=8192` and
  **BelowNormal priority** (per the workstation-responsiveness rule) and it passed.
  Flagged rather than fixed: the right long-term answer is fewer stray node
  processes, not a bigger heap.

> **Correction (2026-12-08):** an earlier draft of this entry described the middleware
> failure as "Next 15.5.12 replicates a request-form entry into per-route matchers and
> drops the global middleware export". That mechanism was **wrong** — I had inferred it
> instead of reading the history. The actual cause, per commit `dfb072c`, was simply
> that `src/proxy.ts` is not a Next.js convention filename (plus Turbopack resolving the
> wrong workspace root), so middleware was never discovered at all. Corrected here and
> in `src/lib/auth/session-guard.ts` rather than left to propagate.

## [0.14.4] — 2026-12-06

### Fixed (build hardening)
- **`next build` now type-checks and lints again.** Both were disabled via
  `typescript.ignoreBuildErrors` + `eslint.ignoreDuringBuilds`, justified by
  "prisma/seed.ts has type mismatches against the schema". That no longer holds:
  `tsc --noEmit` is clean across the whole project including seed.ts. With the gate
  off, a type error went straight to production and the first anyone heard about it
  was a runtime failure. Verified the checks genuinely run (build log shows
  "Linting and checking validity of types ...", exit 0, 60 routes).

### Fixed (MCP surface)
- **`serverInfo.version` reported `0.4.0` to every MCP client** while the project was
  on 0.14.x — the version string was hardcoded in application logic, exactly the
  thing the versioning standard forbids. It is now read from `VERSION.md`, with a
  fallback chain that survives `output: standalone` (which does **not** copy
  `VERSION.md` into the deploy artifact — `package.json` is copied and kept in
  lockstep, so it is the correct second choice).
  Verified live: `initialize` now returns `{name: 'hypernexus-crm', version: '0.14.4'}`.

### Verified — MCP tool sweep
Exercised every tool through `tools/call` against the running server:
- 12 tools listed; `initialize`, `tools/list`, `tools/call` all return correct
  JSON-RPC 2.0 shapes.
- `get_contact` returns a clean `-32000` error for both a non-existent UUID and a
  malformed id (`not-a-uuid`) — no crash, no silent empty result.
- `list_contacts`, `list_properties`, `list_tasks`, `summarize_brokerage` return
  real data (5 contacts, 5 properties, 5 leads, 1 hot).
- `search_contacts` verified **working, not broken**: substring + case-insensitive +
  email + prefix all match. An empty result for `"demo"` was correct — no contact
  has that name. Checked before reporting it as a bug.

## [0.14.3] — 2026-12-06

### Fixed (P0 — security)
- **`b?.tenantId ?? ''` fail-open fallbacks removed** from 7 sites. Wrong in both
  directions: write paths created rows under `tenantId: ''` (orphans no query can
  find), and read paths queried `tenantId: ''` which *matches* those orphans — so a
  workflow could fire for the wrong brokerage. The two halves cancel into plausible
  behaviour, which is the worst failure mode.
  Sites: `contacts/import`, `contacts/export`, `communications`,
  `hypernexus/workflows/[id]` (×2), `lib/hypernexus/workflows`, and
  `social/callback` (which was **writing** an orphan `SocialAccount`; it now
  persists nothing and says why).
- Tenant resolution consolidated onto `sessionTenantId()`; the inline
  `prisma.brokerage.findUnique(...)` dance is gone from those files.
- Documented the invariant behind `as unknown as WorkflowRecord[]` — what TypeScript
  cannot verify, and exactly what schema change would make the assertion a lie.

## [0.14.2] — 2026-12-06

### Fixed (functional)
- **`/contacts/<nonexistent-id>` threw 7 uncaught exceptions and rendered a white
  page.** The SWR fetcher (`fetch(url).then(r => r.json())`) handed the 404 body
  `{"error":"Contact not found"}` to the component AS IF it were a ContactDetail,
  so the avatar's `data.firstName[0]` threw
  `TypeError: Cannot read properties of undefined (reading '0')`.
  Found only by the new **authenticated** sweep — the unauthenticated audit could
  never reach it. Fix: fetcher throws on non-2xx, explicit not-found state, and
  loading/not-found are now separate branches.

### Added
- **`scripts/qa-audit.mjs --login email:password`** — same sweep with a real session
  cookie, exercising the data path rather than just the gate. GET-only plus the
  login call, so nothing is created or changed.

## [0.14.1] — 2026-12-06

### Fixed (P0 — security)
- **Cross-tenant IDOR on 4 routes.** `/api/workflows`, `/api/funnels`,
  `/api/social/oauth` and `/api/social/posts` read `tenantId` from the query string
  or request body, so any authenticated caller could list or write **another
  brokerage's** workflows, funnels, social accounts and posts by editing one
  parameter. Tenant now comes from the verified session; a request naming a
  different tenant is refused with `403`.
- **Wrong-id-space tenant lookups on 3 routes.** `/api/campaigns` (GET+POST) and
  `/api/hypernexus/workflows` (GET+POST) scoped with
  `where: { tenantId: session.brokerageId }` — comparing a `Tenant.id` column
  against a `Brokerage.id` value. Different id spaces, so the queries matched
  nothing and campaigns/workflows rendered permanently empty. The write paths were
  worse: they stored rows under the brokerage id or `''`, creating orphans no query
  could ever find.

  Both bugs were **silent** — no exception, no 5xx, no failing test. Only the data
  was wrong. That is the part worth remembering.

### Added
- **`src/lib/auth/tenant.ts`** — single source of truth for tenant resolution
  (`session → brokerageId → brokerage.tenantId`), promoted from the one route that
  had it right (`/api/contacts`). `tenantForRequest()` returns `403` on a
  client-supplied tenant mismatch so a probing caller gets a refusal, not data.
- **`src/lib/auth/tenant.test.ts`** — 9 regression tests asserting *which* tenant is
  selected, not merely that the call succeeded.

### Changed
- **`src/app/page.tsx`** no longer passes `dummyTenantId = "tenant-123"` into the
  dashboard; the tenant is resolved server-side once and passed down (one round
  trip instead of three), and a session with no brokerage redirects to login.
- **Consolidated** the duplicate `tenantFor()` in `src/app/api/campaigns/[id]/route.ts`,
  which returned `''` on failure and would have matched rows holding an empty
  tenant string instead of failing closed.

### Verified
- Live proof against a running server with a real session: spoofed-tenant → `403`,
  own-tenant → `200`, on all four routes.
- `vitest` 59/59 · `tsc --noEmit` 0 errors · `eslint` 0 errors · `next build` clean
- `scripts/qa-audit.mjs` still PASS — 7 pages + 27 API routes, 0 console errors,
  0 exceptions, 0 auth-guard findings, 0 server errors.

## [0.14.0] — 2026-12-06

### Fixed (P0 — service was down)
- **AiCRM was not running at all.** `localhost:3010/aicrm` returned `000` while two
  Edge tabs pointed at it. Root cause was environmental, not code: the working copy
  had **no `node_modules`, no `.next` build, and no `.env`**. Restored by provisioning
  `.env` from `.env.example` (fresh random secrets, `APP_URL` corrected to `:3010`),
  installing deps, `prisma generate`, and rebuilding. Service verified live with all
  `_next` chunks resolving `200`.

### Fixed (P0 — network/toolchain)
- **`npm install` failed with `ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION`.** Characterized
  precisely rather than guessed: Node's OpenSSL offers TLS 1.3 and something in the
  network path rejects it with a protocol-version alert; **TLS 1.2 works** (curl gets
  `200`, `tls.connect` with `minVersion:maxVersion: TLSv1.2` succeeds, default fails).
  Workaround is `NODE_OPTIONS=--tls-max-v1.2` for installs/builds on this box.

### Fixed (P1 — lint was 100% broken)
- **`npm run lint` crashed with `TypeError: nextVitals is not iterable`** before ESLint
  read a single file. `eslint-config-next` (through 15.5.x) still publishes *legacy
  eslintrc* modules that `module.exports` a `{ extends: [...] }` object, and
  `eslint.config.mjs` spread them as flat-config arrays. Migrated to `FlatCompat`.
  Also aligned version skew (`eslint-config-next` 15.3.4 vs `next` 15.5.27).
  Result: `0 errors, 4 warnings` (all benign unused-var).

### Fixed (P0 — security)
- **`GET /aicrm` served the full dashboard shell to unauthenticated visitors.** Every
  other protected route correctly redirected to login. The middleware matcher
  `/((?!_next/static|_next/image|.*\..*).*)` compiles to a pattern whose post-basePath
  segment is optional, and Next.js does not dispatch it for the bare basePath root.
  Proven against a running build: `/aicrm/contacts`, `/aicrm/dashboard` and even
  `/aicrm/nonexistent-page` all `307`'d, while `/aicrm` exactly returned `200`.
  Fixed by adding the literal `'/'` matcher. No data was ever exposed (every API this
  page calls returns `401` unauthenticated) — this closes the leaked shell.
  Also disproved the obvious wrong answer: **not** the static Full Route Cache.
  `export const dynamic = 'force-dynamic'` removed `x-nextjs-cache: HIT` but left the
  `200` in place.

### Added
- **`scripts/qa-audit.mjs`** — self-contained CDP route/console/network audit. Attaches
  to an already-running browser, opens its own tab (never disturbs the user's tabs),
  sweeps every page + API route, and reports console errors, uncaught exceptions,
  network failures and auth-guard gaps. Read-only by construction.
- Audit result after the fixes: **PASS** — 7 pages, 27 API routes, 0 console errors,
  0 uncaught exceptions, 0 auth-guard findings, 0 server errors.

### Changed
- **Version governance reconciled.** `VERSION.md`, `VERSION` and `package.json` had
  drifted to `0.13.1` / `0.13.0` / `0.13.1`. `VERSION.md` is the single source of
  truth; all three now read `0.14.0`.
- **Docs brought back in line with the code.** `STRUCTURE.md` claimed 8 components,
  30 API routes, 17 models and 42 tests; reality is **33 components, 51 API routes,
  38 models, 50 tests**. `HANDOFF.md` still described v0.4.0 from 2026-08-12.

### Known gaps (tracked in TODO.md)
- `src/app/page.tsx` hardcodes `dummyTenantId = "tenant-123"` into the shipped
  dashboard; it must come from the verified JWT (P1).
- `next.config.ts` sets `typescript.ignoreBuildErrors` and `eslint.ignoreDuringBuilds`,
  so `next build` does **not** type-check or lint. Currently clean (`tsc --noEmit` = 0
  errors) but the build will silently ship type errors if any are introduced (P2).

## [0.13.1] — 2026-11-12

### Changed & Fixed
- **Org transfer & conflict cleanup** — updated remote references in `DEPLOY.md` and `STRUCTURE.md` to `RealEstateCRMLLC/aicrm`, resolved leftover merge conflict markers across `.gitignore`, `CHANGELOG.md`, `ROADMAP.md`, and `TODO.md`, added `*.log` ignore rule while keeping databases tracked, synced `VERSION.md` and `package.json` to `0.13.1`, and moved default `dev` port from `3001` to `3007` (avoiding collision with LeadG).

## [0.13.0] — 2026-08-18

### Added (Light/Dark theme + color palettes)
- **Theme system** — full light/dark mode with a `system` option, persisted to localStorage and applied before first paint (no flash of wrong theme).
- **6 accent palettes** — Ocean, Violet, Teal, Rose, Amber, and Slate; the brand accent (`blue-*` scale) is remapped to the selected palette app-wide.
- **Per-palette dark variants** — each palette has tuned dark-mode shades (brighter ink for contrast + dark-tinted soft backgrounds) so chips, links, and buttons look right on dark surfaces.
- **ThemeSwitcher UI** — dropdown in the dashboard header (mode toggle + palette swatches) and a floating switcher on the auth pages.
- **Live preview + Apply/Cancel** — selecting a mode or palette previews it on the page without saving; Apply commits it, Cancel (or closing) reverts to the saved theme.
- **Theme-aware utilities** — Tailwind's gray scale and `bg-white` surfaces are remapped to CSS variables, so existing components flip light/dark automatically.
- **`useSyncExternalStore` provider** (`ThemeProvider.tsx`) — server-safe, hydration-mismatch-free theme state.

### Fixed
- **HyperNexus console input** — text was invisible when the OS/browser used dark mode; the input now has explicit theme-aware background, text, and placeholder colors.
- Code blocks / terminals now use explicit zinc colors so they stay readable in both themes.
- Accent headings (`text-purple-900`, `text-blue-900`) brightened for dark-mode contrast.

## [0.12.0] — 2026-08-17

### Added (User Guide + Demo, UI polish)
- **User Guide & Demo tab** (`UserGuide.tsx`) — interactive guide covering all 4 modules (HyperNexus commands, AI Assistant, Workflows, Control Plane) with step-by-step instructions and a **live demonstration button** per section.
- **Console readability** — HyperNexus command console text brightened (white/cyan/emerald on black) for visibility.
- Guide tab added first in the sidebar for discoverability.

## [0.11.0] — 2026-08-17

### Added (Pluggable AI Engine — two brains, one interface)
- **`src/lib/ai/engine.ts`** — unified `AIEngine` interface with three selectable implementations:
  - **Native (v1)** — direct calls to vault keys (DeepSeek/Gemini/OpenAI/Anthropic). Default.
  - **ControlPlane (v2)** — routes through the external HyperNexus control plane (agent chat + swarm).
  - **Hybrid (v1+v2)** — native first, control-plane fallback.
- **`/api/ai/engines`** — engine registry (lists all + active).
- **`EngineSelector.tsx`** — Settings UI showing both brains, capabilities, and active engine.
- **`AI_ENGINE` env var** — `native|controlplane|hybrid` (default native).
- Refactored workflows, NL engine, and assistant to use the unified engine (removed duplicated `callLLM` helpers).

### Design intent
This formalizes Option B (built-in brain as default) with a clean, gradual upgrade path to the external HyperNexus control plane — flip one env var when ready.

## [0.10.0] — 2026-08-17

### Added (AI Assistant Suite + Delivery)
- **AI Assistant tab** (`AssistantPanel.tsx` + `/api/assistant`) — proactive intelligence layer:
  - 📅 Daily digest (stats + headline + at-risk + nudges)
  - ⚡ Next-best-action recommendations (AI-prioritized)
  - 🔔 Smart nudges (overdue contact reminders)
  - 💔 Lead going-cold detector
  - 🔗 Lead ↔ property matching
  - 📄 CMA generator (AI Comparative Market Analysis)
  - 🔍 AI lead enrichment
- **Delivery transport** (`src/lib/delivery.ts`) — SMS (Twilio) + email (Resend) with console fallback for dev. Workflows now actually deliver messages when a provider is configured.
- **`/api/assistant`** — unified endpoint (digest, next-best, nudges, health, match, cma, enrich).

### Verified
- Daily digest returns real stats + at-risk leads + nudges ✅
- Next-best-action prioritizes hot leads ✅

### Note
- SMS/email actually send when TWILIO_* / RESEND_API_KEY env vars are set; otherwise they log to console (dev fallback).

## [0.9.0] — 2026-08-17

### Added (Supercharged Vault + Multi-step Workflows)
- **Secure Vault** (`src/components/Vault.tsx` + `/api/secrets`) — encrypted storage organized into 5 sections: API Keys, OAuth Tokens, Passwords, Notes, Other. AES-256-GCM encrypted; values never returned in lists (only via authenticated reveal endpoint).
- **Secret model** — new Prisma model (category, label, encrypted value, metadata) with brokerage scoping.
- **Multi-step workflow builder** — workflows now support chains of actions (trigger → condition → step 1 → step 2 → step 3…), with add/remove step UI.
- **Google Gemini key wired** — stored in vault, router updated to `gemini-3.6-flash` (the current model).
- **Vault tab** in the dashboard sidebar.

### Verified
- Vault: create/list (masked)/reveal (decrypted) all working ✅
- Multi-step workflow: 3-action chain stored and executes in order ✅

## [0.8.0] — 2026-08-17

### Added (AI-Powered with DeepSeek)
- **DeepSeek key wired** — stored in the encrypted vault, router now makes real LLM calls (verified: drafted a follow-up email)
- **3 AI workflow actions** — `ai_draft` (generate email/SMS), `ai_analyze` (analyze events), `negotiation_advisor` (expert negotiation advice)
- **2 new NL commands** — `negotiate/advise` and `draft/write` in the HyperNexus console
- **Workflow Builder UI** — new AI action options with purpose + custom prompt fields
- **callLLM helper** — shared vault-key lookup (prefers DeepSeek) in both workflow engine and NL engine

### Verified end-to-end
- Lead replies "yes" → workflow → DeepSeek drafts a professional follow-up email → stored in CRM ✅
- "advise should I counter at $450k or $460k" → returns expert negotiation strategy ✅

## [0.7.0] — 2026-08-13

### Added (HyperNexus Control Plane — full surface)
- **Tool catalog proxying** — `/api/hypernexus/tools` (search + call + catalog list), `src/lib/hypernexus/tools.ts`, and `ToolCatalog.tsx` UI. Exposes HyperNexus's 26,000+ MCP tool catalog to AiCRM.
- **Swarm orchestration** — `/api/hypernexus/swarm` (start/debate/consensus/missions), `src/lib/hypernexus/swarm.ts`, and `SwarmConsole.tsx` UI.
- **Dashboard embed** — `HyperNexusDashboard.tsx` iframe embed of the HyperNexus `apps/web` dashboard with kernel status + graceful fallback.
- **2 new MCP tools** — `hypernexus_search_tools` and `hypernexus_swarm` added to AiCRM's MCP server (12 tools total).
- **HyperNexus tab split** — "Assistant & Workflows" vs "Control Plane" sub-views.

### Verified
- Tool search proxy → HyperNexus kernel ✓
- Swarm start → returns missionId (`mission-...`, status started) ✓
- MCP tools/list → 12 tools including new HyperNexus tools ✓

### Note
- Full tool catalog + real swarm LLM calls require the HyperNexus TypeScript backend (`pnpm install` + `pnpm dev` in the submodule) and AI provider keys. The Go kernel provides local fallbacks.

## [0.6.0] — 2026-08-13

### Added (Real HyperNexus Control Plane Integration)
- **HyperNexus as a git submodule** in the `workspace` repo (`github.com/HyperNexusllc/HyperNexus`)
- **Built & verified the HyperNexus Go kernel** (`bin/tormentnexus.exe`, `serve` on :7778, `mcp`, `version`)
- **pi extension** (`~/.pi/agent/extensions/hypernexus.ts`) — 4 tools (memory add/search, status, chat) + `/hypernexus` command
- **AiCRM client** (`src/lib/hypernexus/client.ts`) — health, memory add/search, agent chat
- **AiCRM bridge endpoints** — `/api/hypernexus/kernel` (status), `/api/hypernexus/kernel/memory` (add/search), `/api/hypernexus/kernel/chat`
- **Workflow memory mirroring** — workflow executions are persisted into HyperNexus episodic memory
- **Kernel status badge** in the HyperNexus guide UI
- **`INTEGRATION.md`** — full architecture, setup, and scope documentation
- **`HYPERNEXUS_URL`** env var (defaults to `http://127.0.0.1:7778`)

### Changed
- Version bumped to 0.6.0

## [0.5.0] — 2026-08-13

### Added (HyperNexus as the Heart)
- **MCP Server** (`src/lib/mcp/server.ts` + `/api/mcp`) — full Model Context Protocol (JSON-RPC 2.0) endpoint exposing 10 CRM tools to external AI agents (list_contacts, get_contact, create_contact, update_lead_stage, list_properties, create_task, list_tasks, summarize_brokerage, search_contacts, log_activity). Auth via session cookie or `Authorization: Bearer <MCP_TOKEN>`.
- **Workflow Engine** (`src/lib/hypernexus/workflows.ts`) — conditional "if/then" automation with 5 trigger events (communication_received, lead_created, lead_updated, contact_created, task_completed), condition evaluation (contains/equals/not_contains/exists), and 5 action types (update_lead_stage, create_task, add_activity, create_communication, notify).
- **Workflow model** — new Prisma model with triggerEvent, triggerCondition (JSON), actions (JSON), runCount, lastRunAt.
- **Workflow API** — `/api/hypernexus/workflows` (CRUD) + `[id]` (patch/delete) + test endpoint.
- **Workflow Builder UI** (`src/components/WorkflowBuilder.tsx`) — visual builder with trigger/condition/action pickers.
- **HyperNexus Guide UI** (`src/components/HyperNexusGuide.tsx`) — in-app documentation with MCP endpoint details and external links.
- **Inbound communications endpoint** (`/api/communications`) — records lead replies and fires `communication_received` workflows.
- **Workflow triggers wired** into lead updates, contact creation, and communication receipt.
- **Expanded NL intents** — list_properties, list_tasks, get_contact.
- **8 new MCP server tests** — total 50 tests.
- **MCP_TOKEN** env var for external agent auth.

### Changed
- HyperNexus dashboard tab now shows guide + console + workflow builder
- `/api/mcp` allowed through proxy (self-authenticates)

## [0.4.0] — 2026-08-12

### Added (Full Feature Suite)
- **LLM Provider Clients** (`src/lib/llm/providers.ts`) — real API execution for OpenAI, Anthropic, Gemini, DeepSeek, Qwen, Xiaomi (OpenAI-compatible). Router now executes actual model calls with usage tracking and latency reporting.
- **HyperNexus Workflow Engine** (`src/lib/hypernexus/engine.ts`) — natural-language command → CRM action with rule-based intent detection + LLM fallback. Supports: update lead stage, create task, list contacts, summarize brokerage, send communication.
- **HyperNexus Console UI** (`src/components/HyperNexusConsole.tsx`) — terminal-style NL command interface with example commands.
- **Pipeline Kanban Board** (`src/components/PipelineBoard.tsx`) — drag-and-drop lead stages with budget/timeline display.
- **Task Management** — full CRUD API (`/api/tasks`) + UI with priorities, types, due dates, completion tracking.
- **Property Management** — MLS-compliant CRUD API (`/api/properties`) + card-based UI with listing details.
- **Team Management** — agent/team APIs (`/api/team`) + invite flow (`/api/team/invite`) with email delivery + commission split editing.
- **Campaign Management** — drip campaign CRUD API (`/api/campaigns`) + UI with step sequencing and activate/pause.
- **Contact Detail Page** (`/contacts/[id]`) — full profile with activities timeline, communications, quick status actions, inline editing.
- **Email Verification** — token-based verification API with resend flow.
- **Password Reset** — forgot-password + reset-password API + pages with rate limiting.
- **Social OAuth** (`src/lib/social/oauth.ts`) — Facebook, Instagram, LinkedIn, YouTube, Google Business config + connect/callback APIs with encrypted token storage.
- **Rate Limiting** (`src/lib/rate-limit.ts`) — in-memory limiter applied to auth, router, and HyperNexus endpoints.
- **Mailer Abstraction** (`src/lib/mailer.ts`) — console (dev) + provider placeholders (SMTP, Resend, SendGrid).
- **PostgreSQL Support** — DB adapter auto-selects libsql (SQLite) vs pg (PostgreSQL) based on `DATABASE_URL`.
- **24 additional unit tests** — rate limiting (5), HyperNexus intent detection (11), LLM provider factory (8). Total: 42 tests.

### Changed
- Dashboard expanded to 10 tabs: Dashboard, HyperNexus, Contacts, Pipeline, Tasks, Properties, Campaigns, Team, AI Models, Settings
- Contact names now link to detail pages; proper "Add Contact" modal
- TypeScript target bumped to ES2020 (for regex named capture groups)
- `@prisma/adapter-pg` and `pg` moved to production dependencies

## [0.3.0] — 2026-08-12

### Added (Multi-Tenant Foundation + Auth + Contact Management)
- Expanded Prisma schema — 17 models covering multi-tenant hierarchy, contacts & leads, pipelines, properties, activities & tasks, marketing, social OAuth, and auth
- Authentication system — JWT sessions with bcrypt, login/register/logout/me routes, protected routes via proxy
- Login & Registration pages with brokerage onboarding
- Smart Contact Management — full CRUD API, search + status filtering, pagination, activity logging
- Lead management via `/api/leads/[id]`
- CSV import/export with header mapping & error reporting
- HyperNexus Router vault integration with tiered fallbacks
- Dashboard UI with sidebar navigation
- Seed script, `.env.example`, 18 unit tests

### Fixed
- Prisma 7 driver adapter requirement (libsql)
- `middleware.ts` → `proxy.ts` (Next.js 16 convention)
- Cost display bug in router
- React Compiler lint errors

## [0.2.1] — 2026-08-05

### Repository
- Sync verification: all branches reconciled
- Documentation refreshed

## [0.2.0] — 2026-08-05

### Added (Next.js Scaffold)
- Next.js 16 + TypeScript 5 + Tailwind CSS 4 scaffold
- Prisma ORM schema, encryption lib, API vault + router routes
- Model Manager UI, architectural docs

## [0.1.0] - 2026-08-05
### Added
- Initial project vision (README.md): HyperNexus MCP orchestration, multi-model routing, real estate CRM scope
- Foundation documentation
- **Phase 1: Environment & MCP Initialization:**
    - Scaffolded the foundation with Next.js 16 (App Router), TypeScript, and TailwindCSS.
- **Phase 2: Security & The Multi-Model Router:**
    - Deployed the `HyperNexus` MCP router (`src/app/api/router/route.ts`) to evaluate task complexity and route to Tier 1 or Tier 2 models.
    - Implemented a secure PostgreSQL `ApiKey` vault via Prisma ORM v7.
    - Added `src/lib/encryption.ts` using Node.js `crypto` (`aes-256-gcm`) to encrypt API keys at rest.
    - Built the `ModelManager` UI to allow users to securely toggle and input API keys for various cloud providers and local orchestrators.
    - Initiated core documentation standards (`VISION.md`, `MEMORY.md`, `DEPLOY.md`, `IDEAS.md`, `CHANGELOG.md`, `VERSION.md`, `ROADMAP.md`, `TODO.md`, `HANDOFF.md`, `AGENTS.md`).
