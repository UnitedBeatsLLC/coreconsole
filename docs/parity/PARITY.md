# Parity Architecture — Competitor-Aligned UI with a Superior Layer Behind a Switch
> # ⚠ SUPERSEDED — read `aicrm/docs/PARITY.md` instead
>
> **Corrected 2026-12-08.** This document is a parallel, **narrower** draft of a spec
> that already exists in far more complete form in the sibling repo:
>
> | | this doc | `aicrm/docs/PARITY.md` |
> |---|---|---|
> | competitors | 4 (Lofty, GHL, kvCORE, Follow Up Boss) | **7** — FUB, kvCORE, GHL, HubSpot, BoomTown, Wise Agent, LionDesk |
> | Lofty | treated as primary | **not in the owner's set at all** |
> | matrices | shell, contacts, pipelines, automation, marketing, sales ops, reporting, white-label | nav shell, Leads, Deals, Campaigns, Inbox, Transactions, Marketing studio, Reporting, White-label |
> | verification | asserted from product knowledge | **`DRAFT-UNVERIFIED` markers + honesty note**, rows must be verified against live accounts |
> | live baseline | none | captured from a deployed tenant via CDP |
> | companion | none | `aicrm/docs/UI_PARITY.md` (the mechanism charter) |
>
> **The competitor set here is wrong.** It was derived from `coreconsole`'s old
> `VISION.md`, which names Lofty. The owner's current directive
> (`aicrm/docs/PARITY.md`, dated 2026-12-09) names seven competitors and **excludes
> Lofty**. Stale input produced a stale spec.
>
> **Also see `src/lib/ui/parity.ts`** in this repo — it is a **third** parallel
> implementation of the mode switch. `aicrm` already runs one in production
> (`src/lib/featureParity.ts` + `src/lib/ui-mode.ts`, 31 features, wired to
> `SidebarNav.tsx` and `FeatureModeToggle`), and `aicrm/docs/PARITY.md` explicitly
> documents that duplication as a known hazard: *"The doctrine shipped twice in
> parallel lanes… Both are kept (the directive's overlap rule), with one source of
> truth for behavior."*
>
> Do **not** merge these without reading both. The intent of the overlap rule is to
> avoid losing a lane's work — not to accumulate lanes.
>
> What this doc still has that `aicrm`'s does not: the explicit **we-copy /
> we-do-not-copy** line (structure and capability, never a competitor's logo, icon
> art, typeface pairing or decorative treatment). That is worth carrying across.


**Status:** approved direction, foundation specified
**Surfaces covered:** web dashboard first (per decision), then white-label branded pages, then mobile/wrapper shell
**Competitors targeted:** Lofty, GoHighLevel, kvCORE (Inside Real Estate), Follow Up Boss
**Parity depth:** same structure + capability — element-for-element in the same positions, same workflows, same terminology, under our own brand and styling
**Switch model:** one global mode (`parity` | `enhanced`) plus per-feature flags

---

## 1. The principle

Two layers, and only one is visible by default.

| layer | default | contents |
|---|---|---|
| **Parity** | **visible** | everything a Lofty, GoHighLevel, kvCORE or Follow Up Boss user expects to find, in the place they expect to find it |
| **Superior** | hidden | everything we do better, faster, or that no competitor has at all |

Why hide good work rather than lead with it:

1. **Sales credibility.** A broker switching from Lofty can only judge us on whether
   *their* workflow exists in *their* place. If the first screen is novel, they cannot
   evaluate it — they just feel lost.
2. **An organising principle.** Every UI change now has a clear question to answer:
   "which parity element is this, or which improvement does this unlock?" Work that
   answers neither is not UI work.
3. **A laboratory.** The same element can be implemented more than once, assigned to
   different tenants or users, and compared. That is how we learn which ordering
   actually wins rather than arguing about it.

The switch is the whole product thesis made mechanical: **we can do exactly what they
can, and with one flip we can do considerably more.**

---

## 2. The legal and practical line (built in from the start)

Parity means matching **layout conventions, information architecture, terminology and
capability**. It does not mean copying a competitor's logo, icon art, illustration
set, exact typeface pairing, or their distinctive decorative treatment.

This matters doubly for us because **white-labeling already swaps the brand layer**.
The brand assets are re-skinned per brokerage anyway, so cloning them buys nothing and
only adds exposure. Structure and function are what make a product *feel* identical.

Concretely:

| we copy | we do not copy |
|---|---|
| what elements exist | their logo, wordmark, mascot |
| where they sit on screen | their icon artwork |
| what they are called | their colour palette and gradients |
| the workflow they drive | their exact typeface licensing |
| what is visible vs. deferred | their photography and illustration |

---

## 3. Competitor element inventory

Each element is recorded as **meaning → appearance → function**, which is the unit the
parity layer keys on. Positions are described relative to the standard three-region
shell all four products use: *left sidebar (nav) / top page header (page actions) /
content area*.

### 3.1 Global shell

| # | Element | Meaning & purpose | Appearance | Function | Lofty | GHL | kvCORE | FUB |
|---|---|---|---|---|---|---|---|---|
| S1 | **Left sidebar, grouped** | Persistent navigation hub; the user always knows where they are | Fixed left column, icon + label rows, grouped into collapsible sections; active row highlighted | Expands a module's pages; one group open at a time; logo at top returns "home" | ✓ | ✓ | ✓ | ✓ |
| S2 | **Global search / command palette** | Find anything without leaving the page | Overlay or ⌘K/Ctrl-K palette, result tabs by entity | Search by name, phone, email, property, note content; keyboard nav (↑↓, ↵, esc) | ✓ | ✓ | ✓ | ✓ |
| S3 | **Unified inbox / Conversations** | Every channel in one place — the single biggest "nothing gets lost" feature | Slide-out panel or dedicated page; channel filter tabs; unread dot | Email, SMS, call log, social, web chat threaded per contact | ✓ | ✓ | ✓ | ✓ |
| S4 | **Page header with contextual actions** | The actions that apply to *this* page, always in the same place | Top bar: page title left, primary actions right | e.g. "Actions" menu (Add / Import / Export), AI action button | ✓ | ✓ | ✓ | ✓ |
| S5 | **Notifications** | Awareness without interruption | Bell icon with unread badge; slide-out list | Aggregates assignments, mentions, task reminders, system events | ✓ | ✓ | ✓ | ✓ |
| S6 | **Account / avatar menu** | Identity, settings, role, logout | Avatar in sidebar bottom or top-right | Profile, preferences, permission-aware settings entry | ✓ | ✓ | ✓ | ✓ |
| S7 | **Role / scope switcher** | Same UI, different data scope | Selector showing current agent/team/company scope | Filters every list by ownership; agencies switch between sub-accounts | ✓ | ✓ | ✓ | ✓ |
| S8 | **Onboarding / setup checklist** | Gets a new account to first value | "Launchpad" card or checklist panel | Steps to connect email, import contacts, create first automation | — | ✓ | ✓ | ✓ |

### 3.2 Contacts / People (the list everything hangs off)

| # | Element | Meaning & purpose | Appearance | Function | Lofty | GHL | kvCORE | FUB |
|---|---|---|---|---|---|---|---|---|
| C1 | **Saved-view tabs** | Reusable slices of the database | Horizontal tab row above the list: All / Company / My / Priority / Unassigned / custom | Switching filters the list; "+ Add View" creates a saved filter | ✓ | ✓ | ✓ | ✓ |
| C2 | **Pipeline / stage selector** | Narrow to one pipeline, see volume | Dropdown with per-pipeline counts | Filters list to a pipeline; count reflects current selection | ✓ | ✓ | ✓ | ✓ |
| C3 | **Toolbar search** | Jump to a known person fast | Inline search box, placeholder "Name, Phone, Email…" | Filters as you type, scoped to current view | ✓ | ✓ | ✓ | ✓ |
| C4 | **All Filters panel** | Build a targeted list from criteria | Slide-in panel: AI describe-box + collapsible category groups | Stacks criteria; "Create View" saves the result as a tab | ✓ | ✓ | ✓ | ✓ |
| C5 | **Column customisation** | Different roles need different columns | Column/field chooser icon at table top-right | Reorder, show/hide, persist per user | ✓ | ✓ | ✓ | ✓ |
| C6 | **Role & status in the Name cell** | At-a-glance who this is | Name + role chip (Buyer/Seller/Renter/Investor) + status dot | Dot indicates status; hover reveals detail | ✓ | ✓ | ✓ | — |
| C7 | **Inline tags** | Label without leaving the list | Tag chips + "+ Tag" affordance | Add/remove tags in place | ✓ | ✓ | ✓ | ✓ |
| C8 | **Owner columns** | Who is responsible | Agent / ISA / Owner columns | Show assignment; often inline reassignable | ✓ | ✓ | ✓ | ✓ |
| C9 | **Communication counts** | Engagement at a glance | Call / email / text mini-counts | Click through to the conversation | ✓ | ✓ | ✓ | ✓ |
| C10 | **Lead score + trend** | Who needs attention now | Score with direction indicator and "last changed" | Click to open scoring detail | ✓ | — | ✓ | — |
| C11 | **Activity counts** | Recency and intensity | Counts of views, favourites, visits | Click through to timeline | ✓ | ✓ | ✓ | ✓ |
| C12 | **Automation status column** | Which nurture is running | Plan name + running/complete badge | Open the plan, pause, or change | ✓ | ✓ | ✓ | ✓ |
| C13 | **Bulk select + bulk actions** | Work many records at once | Checkbox column; action bar appears on selection | Bulk assign, tag, add to plan, export | ✓ | ✓ | ✓ | ✓ |
| C14 | **Row Actions menu** | Everything you can do to one record | ⋮ or "Actions" per row | Edit, archive, merge, add to campaign, delete | ✓ | ✓ | ✓ | ✓ |
| C15 | **Top-right Actions (Add / Import / Export)** | Grow and move the database | Single "Actions" menu in the page header | Add lead, import CSV, export current view | ✓ | ✓ | ✓ | ✓ |
| C16 | **AI action button in context** | Act on the current list with AI | "Ask AI" button in the page header | Summarise, draft outreach, prioritise, enrich | ✓ | ✓ | ✓ | ✓ |
| C17 | **Pagination + page size** | Predictable list performance | Pager bottom-right; default 50/page | Move between pages; change page size | ✓ | ✓ | ✓ | ✓ |
| C18 | **Detail record on click** | The full story of one person | Opens detail view / drawer with tabbed sections | Timeline, contact info, deals, activity, files, notes | ✓ | ✓ | ✓ | ✓ |

### 3.3 Pipelines / Deals / Opportunities

| # | Element | Meaning & purpose | Appearance | Function | Lofty | GHL | kvCORE | FUB |
|---|---|---|---|---|---|---|---|---|
| P1 | **Kanban board by stage** | See the whole pipeline at once | Columns = stages; cards = deals with value | Drag a card between stages; stage change can fire automation | ✓ | ✓ | ✓ | ✓ |
| P2 | **Stage column headers with totals** | Pipeline health at a glance | Stage name + count + sum of value | Click to filter to that stage | ✓ | ✓ | ✓ | ✓ |
| P3 | **List view alternative** | Some users work tables, not boards | View toggle: Board / List | Same data, sortable columns, inline edit | ✓ | ✓ | ✓ | ✓ |
| P4 | **Pipeline selector + settings cog** | Multiple pipelines per business | Selector + gear to edit stages | Create pipelines, reorder stages, set probabilities | ✓ | ✓ | ✓ | ✓ |
| P5 | **Deal card** | Enough to act without opening | Name, value, stage, next task, age | Click to open deal detail | ✓ | ✓ | ✓ | ✓ |
| P6 | **Won / Lost with reason** | Forecasting and reporting | Terminal stages; reason on loss | Drives conversion and loss-reason reporting | ✓ | ✓ | ✓ | ✓ |

### 3.4 Automation

| # | Element | Meaning & purpose | Appearance | Function | Lofty | GHL | kvCORE | FUB |
|---|---|---|---|---|---|---|---|---|
| A1 | **Automation / workflow list** | Every follow-up that runs itself | Table or card grid of workflows | Create, duplicate, pause, archive | ✓ | ✓ | ✓ | ✓ |
| A2 | **Visual flow builder** | The single most important automation surface | Canvas: trigger → condition → action nodes | Drag nodes, branch on conditions, set delays | ✓ | ✓ | ✓ | ✓ |
| A3 | **Trigger chooser** | What starts the automation | Modal listing trigger types | Form submitted, stage changed, tag added, date reached, inbound message | ✓ | ✓ | ✓ | ✓ |
| A4 | **Execution logs** | Answer "why did nothing happen?" | Per-run log table with status and timestamps | Shows each step taken, skipped, and failed | — | ✓ | ✓ | ✓ |
| A5 | **Templates / snapshots** | Start from something that works | Template gallery or snapshot import | Prebuilt flows importable wholesale | ✓ | ✓ | ✓ | ✓ |
| A6 | **Reminders and task automation** | Make sure humans follow up | Reminder rules per segment/stage | Surfaces "missed reminder" counts | ✓ | — | ✓ | ✓ |

### 3.5 Marketing / Messaging

| # | Element | Meaning & purpose | Appearance | Function | Lofty | GHL | kvCORE | FUB |
|---|---|---|---|---|---|---|---|---|
| M1 | **Email campaigns** | Broadcast to a segment | Campaign list + editor + send/schedule | Compose, template, segment target, schedule, report | ✓ | ✓ | ✓ | ✓ |
| M2 | **SMS / text campaigns** | Fastest channel | Campaign list + composer | Segment send, personalisation, opt-out handling | ✓ | ✓ | ✓ | ✓ |
| M3 | **Social planner** | Publish and schedule social | Calendar + composer + channel list | Schedule posts per network; approve workflow | ✓ | ✓ | — | — |
| M4 | **Reviews / reputation** | Social proof that compounds | Review request list + rating summary | Request reviews, route to Google/Zillow, respond | — | ✓ | ✓ | — |
| M5 | **Trigger links** | Know who clicked what | Link list with click counts | Track clicks; trigger automations | — | ✓ | — | — |
| M6 | **Direct mail** | Offline touch | Template + send queue | Letters and postcards to a segment | ✓ | — | — | — |
| M7 | **Mass action from a segment** | Act on a list, not one record | Buttons on the segment row | Mass email, mass mail, apply plan | ✓ | ✓ | ✓ | ✓ |

### 3.6 Sales operations

| # | Element | Meaning & purpose | Appearance | Function | Lofty | GHL | kvCORE | FUB |
|---|---|---|---|---|---|---|---|---|
| L1 | **Listings** | The inventory | Listing list/detail | Sync MLS, match to contacts, market | ✓ | — | ✓ | — |
| L2 | **Showings / appointments** | The calendar that drives the day | Calendar view + appointment list | Book, confirm, auto-remind, feedback capture | ✓ | ✓ | ✓ | ✓ |
| L3 | **Offers** | Negotiation record | Offer list/detail against a property | Track offer terms, counter, status | ✓ | — | ✓ | — |
| L4 | **Transactions** | Deal from contract to close | Checklist/milestone view | Dates, documents, compliance, commission | ✓ | — | ✓ | — |
| L5 | **Calculators** | Give buyers a reason to engage | Calculator cards (mortgage, affordability, ROI) | Interactive inputs, embeddable, lead capture | — | — | ✓ | — |
| L6 | **Documents / contracts** | Paperwork | Document list + e-sign status | Upload, template, send for signature | — | — | ✓ | — |

### 3.7 Reporting

| # | Element | Meaning & purpose | Appearance | Function | Lofty | GHL | kvCORE | FUB |
|---|---|---|---|---|---|---|---|---|
| R1 | **Dashboard home** | The scoreboard you read, not build | Draggable widget cards, scope-aware (My vs Company) | Live counts; cards configurable and reorderable | ✓ | ✓ | ✓ | ✓ |
| R2 | **Pipeline funnel chart** | Where deals stall | Funnel by stage with counts and conversion | Click a segment to filter | ✓ | ✓ | ✓ | ✓ |
| R3 | **Attribution / source reporting** | What marketing actually works | Table + chart by source/campaign | Lead-to-close by channel | ✓ | ✓ | ✓ | — |
| R4 | **Agent accountability & activity** | Manage the team | Per-agent tables | Calls, texts, emails, tasks, response time | ✓ | ✓ | ✓ | ✓ |
| R5 | **Communication reporting** | Channel effectiveness | Counts and response rates over time | By channel, by agent, by segment | ✓ | ✓ | ✓ | ✓ |
| R6 | **Custom report builder** | Answer a question we didn't anticipate | Saved report builder | Choose metrics, dimensions, date range | — | ✓ | ✓ | — |

### 3.8 White-label & platform

| # | Element | Meaning & purpose | Appearance | Function | Lofty | GHL | kvCORE | FUB |
|---|---|---|---|---|---|---|---|---|
| W1 | **Custom domain** | It looks like *their* product | Domain settings panel | Map a domain to branded pages and app | — | ✓ | ✓ | — |
| W2 | **Branded app shell** | Their name on the app | White-labelled desktop/mobile shell | Logo, palette, app name swapped per tenant | — | ✓ | ✓ | — |
| W3 | **Snapshots / provisioning** | Replicate a setup across clients | Template bundle + apply action | Settings, workflows, pages, pipelines copied | — | ✓ | ✓ | — |
| W4 | **Permissions / roles** | Different people see different things | Role editor with capability matrix | Grant/restrict per module and per action | ✓ | ✓ | ✓ | ✓ |
| W5 | **Integrations panel** | Connect the rest of the stack | Integration cards with connect/status | Email, phone, MLS, Zapier, webhooks | ✓ | ✓ | ✓ | ✓ |

---

## 4. Correction — `excellegacyrealtygroup.site` is a DIFFERENT application

> **This section previously claimed the deployed instance "already ships routes this
> repo's `TODO.md` lists as incomplete", and made reconciling them the first task.
> That claim was WRONG and is corrected here.**

Verified 2026-12-08 by searching this repo for each deployed route name:

| deployed route on `excellegacyrealtygroup.site` | files in THIS repo |
|---|---|
| `/dashboard/leads`, `/dashboard/deals` | none |
| `/dashboard/calculators` | none (the only match is this spec's own feature id) |
| `/dashboard/contracts` | none (the only match is a "Type contracts" comment) |
| `/dashboard/campaigns` | none (this repo has an `/api/campaigns` route only) |
| `/dashboard/settings?tab=voice` | none |
| `/dashboard/settings?tab=integrations` | none |
| `/dashboard/marketing/text-codes` | none |
| `/legacyleads` (OmniLead Nexus) | none |
| `/trust-course`, `/trust-services` | none |

And the route trees do not even overlap in shape:

| | this repo (`coreconsole` / "AiCRM") | `excellegacyrealtygroup.site` ("RealEstateCRM") |
|---|---|---|
| dashboard home | `/` (66-line shell over `DashboardShell`, 5 sections / 27 sub-tabs) | `/dashboard/*` |
| entity routes | `/contacts`, `/(auth)/*`, `/api/*` (54 routes) | `/dashboard/{leads,deals,campaigns,calculators,contracts,settings}` |
| unique surfaces | HyperNexus, Inngest, MCP, pipelines, funnels | `legacyleads`, voice + integrations tabs, trust pages |
| framework | Next 15 App Router | Next 15 App Router (confirmed via `next-route-announcer`) |

**These are two distinct codebases that happen to serve the same industry.** There is
no shared source, no submodule relationship, and no route overlap to reconcile.

### RESOLVED — the second codebase has been located (2026-12-08)

The owner question posed above is now answered by evidence, not inference. There is a
**sibling repository in the workspace**, and it is the deployed product.

| | `workspace/aicrm/` | `workspace/coreconsole/` (this repo) |
|---|---|---|
| **package name** | `real-estate-crm` | `aicrm` |
| **version** | **0.67.156** | 0.14.37 |
| **git remote** | `UnitedBeatsLLC/aicrm` | `UnitedBeatsLLC/coreconsole` |
| **deployed at** | **`excellegacyrealtygroup.site`** | nowhere |
| **dashboard** | `/dashboard/*` | `/` (shell over `DashboardShell`) |
| **maturity** | production: white-label sites per domain, billing, MLS scrub cron, voice, client portals | earlier engine: HyperNexus, Inngest, MCP, pipelines/funnels |

**Verification:** `aicrm/` contains every deployed route name — `calculators` (9 files),
`contracts` (9), `legacyleads` (6), `text-codes` (7), `trust-course` (9),
`tab=voice` (2), `tab=integrations` (2). Its route tree includes
`/(websites)/[domain]/` + `/blog/[slug]`, `/api/billing/{checkout,webhook}`,
`/api/cron/mls-scrub`, `/api/chat/voice`, `/api/client-portal` — surfaces this repo
has no equivalent of.

### The naming trap

The directory called `aicrm` holds `real-estate-crm`. The directory called
`coreconsole` holds `aicrm`. **Never assume directory name == package name ==
product.** This trap is what produced the wrong claim corrected above: route names
seen in a browser were matched against the wrong repository.

### Where the parity programme applies

The mandate is **customer-facing technology** — web interface, web client, mobile app,
white-labelled branded pages. That is `aicrm` (v0.67.x, deployed, white-label), not
this repo.

So the parity element inventory in §3 is the correct *specification*, but the
*implementation target* is `aicrm`. Concretely:

- **Parity layer work belongs in `aicrm`**, alongside the surfaces that already exist
  there (calculators L5, documents L6, voice, integrations W5, portals).
- **This repo's gaps are not product gaps.** `TODO.md`'s "calculators is a known
  broken demo" and "voice training has no UI" describe *this* repo; the deployed
  product already ships both. Do not treat those as parity debt.
- **This repo's unique strengths** — HyperNexus kernel integration, Inngest,
  MCP routes, pipelines/funnels, the local model bridge — are exactly the
  *superior layer* the parity switch is designed to hide and reveal.

That last point is the synthesis: **`coreconsole` is not the product to parity-align;
it is the source of the superior layer.** The two-repo split is not a problem to
merge away — it maps almost exactly onto the two faces of the parity architecture.

---

## 5. Architecture

### 5.1 The mode and flag model

```
uiMode: 'parity' | 'enhanced'          // global default
featureFlags: { [featureId]: 'on' | 'off' | undefined }
```

A feature is *visible* when:

```
visible = flags[id] === 'on'
        || (flags[id] === undefined && (mode === 'enhanced' || !isSuperior(id)))
```

So `parity` hides superior features by default, `enhanced` shows everything, and a
per-feature override can force either way in either mode. That is exactly the
"showcase one improvement without exposing all of them" case.

### 5.2 Three tiers of feature

| tier | meaning | example | default in `parity` |
|---|---|---|---|
| `parity` | competitors have it | contact list, pipeline board | shown |
| `superior` | we do it better or uniquely | AI-ranked priority, voice, dual-agent audit | hidden |
| `experimental` | variants being compared | two orderings of the contact toolbar | hidden |

### 5.3 Variants — the laboratory

Each parity element may declare named variants:

```ts
contactToolbar: {
  tier: 'parity',
  variants: {
    loft:    { order: ['search','pipeline','filters','actions'] },
    fub:     { order: ['search','actions','pipeline','filters'] },
    dense:   { order: ['search','pipeline','filters','actions'], density: 'compact' },
  },
  default: 'loft',
}
```

Assignment can be per-user, per-tenant, or per-experiment. This is what makes the
"implement the same element multiple ways and learn from it" idea real rather than
aspirational — and it is why `parity` is not a lowest-common-denominator but a
*targeted* alignment.

### 5.4 Where it lives

The flag state must be **server-authoritative** (a client-only flag is trivially
inspectable and, worse, inconsistent across a white-labelled deployment). Resolution
order: tenant config → user preference → global mode → default.

---

## 6. Sequencing

0. **Resolve the §4 question** — which codebase does this programme apply to?
   Everything below is sized differently depending on the answer.
1. **Flag + mode foundation** — the mechanism everything else depends on. (`src/lib/ui/parity.ts`
   is done and tested; what remains is server-authoritative persistence and the
   tenant/user resolution chain.)
2. **Shell parity (S1–S8)** — the shell is what makes a product feel familiar; it is
   the highest-leverage surface.
3. **Contacts parity (C1–C18)** — the list everything hangs off.
4. **Pipelines (P1–P6)**, then **Automation (A1–A6)** — the "spine" workflows.
5. **Reporting (R1–R6)** — the scoreboard.
6. **White-label (W1–W5)** — last, because it depends on everything above being
   swappable.

---

## 7. Success criteria

A Lofty or GoHighLevel user should be able to sit down at a `parity`-mode deployment
and complete their daily routine **without being taught anything**, finding each
element in the place they already expect.

An `enhanced`-mode deployment should make that same user ask how they ever worked
without the improvements — while every one of their familiar elements is still exactly
where they left it.
