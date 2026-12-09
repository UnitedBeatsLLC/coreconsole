# `aicrm` Parity Gap Map — Competitor Inventory vs. The Deployed Product

**Implementation target:** `workspace/aicrm/` (package `real-estate-crm`, v0.67.157,
deployed at `excellegacyrealtygroup.site`)
**Spec:** `docs/parity/PARITY.md` §3 (62 competitor elements)
**Method:** read `src/components/dashboard/SidebarNav.tsx` (435 lines, 6 value-ordered
groups) and mapped each competitor element to what actually ships.

> This map lives in `coreconsole` because that is where `PARITY.md` is versioned, but
> **the work it describes belongs in `aicrm`.** See `PARITY.md` §4 for why.

---

## What `aicrm`'s shell already does

`SidebarNav.tsx` is already **value-ordered** — the file's own comment says "Ordered by
business value: the highest-frequency, highest-impact groups first" — and each group
header carries an info badge explaining its purpose. That is *better* than the
competitor default: Lofty and GHL organise by module taxonomy, not by operator
priority. Keep it.

| group | items |
|---|---|
| **Today's Work** | Command Center, Leads & Contacts, Tasks, Deals Pipeline, Contracts, Unified Inbox |
| **Outreach & Marketing** | Marketing Hub, TSF Master Bundle, Trust Funding Course, Drip Campaigns, Marketing Studio, Publishing Calendar, Social Connections, AI Content Gen, Media Studio, SMS Text Codes, Canva Designs, Objection Handling |
| **Properties & Data** | Listings, Lead Map, Foreclosures, Data Quality, Property Data, Investment Calculators, Data Imports |
| **Intelligence** | Reporting & Analytics, Leaderboard, Audit Trail |
| **Automation & AI** | Workflows, Listing Entry, Offer Draft, Agent Studio, AgentCore Console, AI Avatar Video, Approvals, Segments |
| **Platform** | Agent Websites, Client Portal, Live Portal View, Website Builder, Partners, Integrations, Settings, Sync Queue, Document Vault, Help Center |

---

## Coverage against the competitor inventory

### Covered — `aicrm` already ships it

| element | what ships | note |
|---|---|---|
| **S1** grouped left sidebar | `SidebarNav.tsx` | value-ordered, *better* than competitor default |
| **S3** unified inbox | `Unified Inbox` | the single biggest "nothing gets lost" feature |
| **C1–C18** contacts | `Leads & Contacts` | needs per-column verification (C10 lead score?) |
| **P1–P6** pipelines | `Deals Pipeline` | needs board/list view verification |
| **A1–A3** automation | `Workflows`, `Listing Entry`, `Offer Draft` | trigger chooser to verify |
| **M1/M2** email + SMS | `Drip Campaigns`, `SMS Text Codes` | |
| **M3** social planner | `Publishing Calendar`, `Social Connections` | |
| **M7** segment mass actions | `Segments` | |
| **L1** listings | `Listings` | plus `Lead Map`, `Foreclosures` — beyond parity |
| **L4** transactions | `Contracts` | |
| **L5** calculators | `Investment Calculators` | **beyond parity** — neither Lofty nor FUB has this |
| **L6** documents | `Document Vault` | **beyond parity** — kvCORE-only among competitors |
| **R1** dashboard | `Command Center` | |
| **R2/R4** reporting | `Reporting & Analytics`, `Leaderboard` | |
| **W2** branded shell | `Agent Websites`, `Website Builder` | |
| **W5** integrations | `Integrations`, `Partners`, `Sync Queue` | |

### Gaps — corrected after checking the RIGHT file

> **Correction, same day.** The first version of this section listed S2, S5, S6, S7 as
> "not visible in nav" and S8 as "absent entirely". **All five exist.**
>
> Root cause: I inferred absence from `SidebarNav.tsx`, but the shell lives in
> `dashboard/layout.tsx`. I checked the wrong file. **"Not present in the file I
> looked at" is not "absent."** Verified 2026-12-08 against `dashboard/layout.tsx`:
>
> | element | was claimed | verified as |
> |---|---|---|
> | **S2** global search / ⌘K | not visible in nav | `CommandPalette` ✓ (line 136) |
> | **S5** notifications bell | not visible in nav | `NotificationDropdown` ✓ (line 152) |
> | **S6** account/avatar menu | not visible in nav | `UserProfileDropdown` ✓ |
> | **S7** role/scope switcher | not visible in nav | `WorkspaceSwitcher` ✓ (line 153) |
> | **S8** onboarding checklist | **absent entirely** | `OnboardingTour` ✓ |
>
> The layout also renders `ThemeToggle`, `LeadAlertListener`, `DashboardHeaderActions`,
> `CommunicationsHub`, `AIChat`, `MobileNav` — a fuller shell than any of the four
> competitors ship.
>
> **The shell is effectively at parity already.** S1–S8 are all present.

### Still unverified — these are detail-page elements, not shell

These live inside pages rather than the shell, so a layout check cannot settle them.
Each needs a page-level read before it is called missing.

| element | competitor | where it would live | status |
|---|---|---|---|
| **C10** lead score + trend | Lofty, kvCORE | `Leads & Contacts` columns | unverified |
| **A4** execution logs | GHL, kvCORE | inside `Workflows` | unverified |
| **M4** reputation/reviews | GHL, kvCORE | `Outreach & Marketing` | unverified — no nav item |
| **R3** attribution/source reporting | all four | `Reporting & Analytics` | unverified |
| **R6** custom report builder | GHL, kvCORE | `Reporting & Analytics` | unverified — no nav item |
| **W4** permissions/roles | all four | `Settings` | unverified |

**Remaining gap is now narrow and page-scoped.** Nothing shell-level is missing; what
is left is 6 detail-page elements across 4 pages (`Leads & Contacts`, `Workflows`,
`Reporting & Analytics`, `Settings`). That is a small, cheap audit.

### Beyond parity — `aicrm` leads the competitors

Keep all of these built. Under the parity switch they are the **superior layer**:

`AgentCore Console`, `AI Avatar Video`, `AI Content Gen`, `Media Studio`,
`Lead Map`, `Foreclosures`, `Data Quality`, `Objection Handling`, `Live Portal View`,
`Trust Funding Course`, `TSF Master Bundle`, `Investment Calculators`,
`Document Vault`, `Sync Queue`.

That is 14 surfaces with no competitor equivalent — which is exactly what the
"hide by default, flip to reveal" switch is for.

---

## Recommended next pass

1. ~~Verify shell elements (S2, S5, S6, S7) in `dashboard/layout.tsx`~~ — **done,
   all present.** The shell is at parity.
2. **Check `Workflows` for execution logs (A4).** GoHighLevel's least-known and most
   useful feature; the answer to "why did nothing happen?". Worth parity.
3. **Then the 5 remaining page-scoped elements:** C10 lead score (in `Leads &
   Contacts`), R3 + R6 reporting, W4 permissions (in `Settings`), M4 reputation.
4. **Leave everything in "beyond parity" alone** — wire it to the flag system instead.

The flag + mode system (`coreconsole/src/lib/ui/parity.ts`) needs porting to `aicrm`
so the 14 superior surfaces can go behind the switch without being deleted. With the
shell confirmed at parity, that port is now the highest-value build step.
