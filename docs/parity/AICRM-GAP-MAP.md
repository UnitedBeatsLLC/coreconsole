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

### Gaps to verify — may exist inside a page rather than in the nav

These are the elements competitors have that I could **not** confirm from the shell
alone. Each needs a page-level check before it is called missing.

| element | competitor | where it would live | status |
|---|---|---|---|
| **S2** global search / ⌘K palette | all four | global shell | **not visible in nav** |
| **S5** notifications bell | all four | global shell | **not visible in nav** |
| **S6** account/avatar menu | all four | global shell | **not visible in nav** |
| **S7** role/scope switcher | all four | global shell | **not visible in nav** |
| **S8** onboarding checklist | GHL, kvCORE, FUB | first-run overlay | **absent** |
| **C10** lead score + trend | Lofty, kvCORE | `Leads & Contacts` columns | unverified |
| **A4** execution logs | GHL, kvCORE | inside `Workflows` | unverified |
| **M4** reputation/reviews | GHL, kvCORE | `Outreach & Marketing` | **absent** |
| **R3** attribution/source reporting | all four | `Reporting & Analytics` | unverified |
| **R6** custom report builder | GHL, kvCORE | `Reporting & Analytics` | **absent** |
| **W4** permissions/roles | all four | `Settings` | unverified |

**The pattern in the gaps:** every one is a *global shell* element or a *detail-page*
element. The nav is strong; what is unverified is everything that lives above or
inside it. That is a focused, cheap audit — one pass over `dashboard/layout.tsx` plus
the three detail pages closes most of it.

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

1. **Verify the shell elements (S2, S5, S6, S7)** by reading `dashboard/layout.tsx`
   (187 lines). If any are absent, they are the cheapest high-value parity adds —
   they are what makes a product *feel* familiar before the user clicks anything.
2. **Check `Workflows` for execution logs (A4).** GoHighLevel's least-known and most
   useful feature; the answer to "why did nothing happen?". Worth parity.
3. **Then Contacts columns (C10) and Reporting (R3, R6).**
4. **Leave everything in "beyond parity" alone** — wire it to the flag system instead.

The flag + mode system (`coreconsole/src/lib/ui/parity.ts`) needs porting to `aicrm`
once the shell inventory is confirmed, so the 14 superior surfaces can go behind the
switch without being deleted.
