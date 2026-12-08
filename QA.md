# QA Evidence — AiCRM

Verification runs against the real running service. Nothing here is inferred from code
reading; every row is an observed result.

## How to reproduce

```bash
# Build and serve (see DEPLOY.md for env requirements)
npm run build
npx next start -p 3060

# Drive the real UI
npx agent-browser open "http://localhost:3060/aicrm/login"
npx agent-browser snapshot            # refs appear as [ref=eN]; act with @eN
npx agent-browser fill @e18 -- "demo@aicrm.com"
npx agent-browser click @e16
```

Demo tenant: `demo@aicrm.com` / `demo-password`.

---

## 2026-12-08 — Unified dashboard UI sweep (v0.14.13)

Driven through a real browser against `next start`, not sampled from source.

### Login
| Step | Result |
|---|---|
| Login page renders | PASS — "Welcome back", labelled Email/Password, "Create one" + "Forgot your password?" links |
| Submit credentials | PASS — session established |
| Unauthenticated `GET /aicrm` | PASS — 307 to `/aicrm/login?redirect=%2F` (no dashboard leak) |

### Unified dashboard — all 5 sections, 27 sub-tabs
Each section button switches the tablist; every tab carries a description. This is the
consolidation of 23 previously-unreachable components onto one page.

| Section | Sub-tabs | Render |
|---|---|---|
| CRM Core | Contacts, Contact List, Pipeline, Properties, Segments, Tasks | PASS |
| Growth | Campaigns, Funnels, Social Studio, Listing Status, Workflow Builder, Workflows | PASS |
| AI & Automation | Models, Engines, Assistant, HyperNexus Console, HyperNexus Dashboard, Swarm, Tool Catalog | PASS |
| Team & Security | Team, Vault, Audit Log, Approval Queue | PASS |
| Help & Onboarding | Help Center, User Guide, Onboarding Tour, HyperNexus Guide | PASS |

### Lazy-loaded panels (the code-split verification)
These are `lazy()`-imported, so proving the tab renders is not enough — the panel body
must resolve after the click.

| Panel | Result | Observed content |
|---|---|---|
| Vault | PASS | "Secure Vault" + "Add Secret"; description states keys are write-only and never echoed |
| Audit Log | PASS | "Agent Chain of Thought"; described as an append-only record of security-relevant actions |
| Help Center | PASS | FAQ accordion with numbered onboarding steps |

### Runtime health
| Check | Result |
|---|---|
| Browser console errors | **none** |
| Uncaught exceptions / promise rejections | **none** |
| Authenticated API sweep (54 routes) | 53 working, 1 defect found + fixed (see CHANGELOG 0.14.12) |

---

## Standing gaps

- **`/api/social/callback/[platform]`** is not exercised by the route sweep: the
  harness only substitutes `[id]` dynamic segments. Product code is untested here, not
  proven broken.
- **Browser-driven CRUD** is still shallow — panels render and controls exist, but
  create/update/delete flows across all 27 sub-tabs are not each exercised end to end.
- **Edge CDP (`:9222`)** was not available in this run: the user's Edge was running
  without `--remote-debugging-port`, and restarting the user's browser is out of
  scope. Used `agent-browser` instead. A CDP-based run is still worth doing.
