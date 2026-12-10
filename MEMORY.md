# Internal System Memory & Architectural Observations

## Architectural Observations
*   **Framework:** Next.js **15.5.27** (App Router), TypeScript, TailwindCSS.
    (An earlier revision of this file said "Next.js 16" — incorrect. Verify against
    `node_modules/next/package.json` before trusting any version claim here.)
*   **Database — DUAL-MODE, not one engine.** `src/lib/db/prisma.ts` chooses at runtime
    from `DATABASE_URL`:
    *   `postgresql://` or `postgres://` → `@prisma/adapter-pg` (`PrismaPg`)
    *   anything else (the default) → `@prisma/adapter-libsql` (`PrismaLibSql`),
        defaulting to `file:./dev.db`

    The schema's `datasource` block declares `provider = "sqlite"`. Do **not** describe
    this project as simply "PostgreSQL" — SQLite is the out-of-the-box default and the
    one the dev/demo path uses. `resolvedDatabaseTarget` is exported so `/api/health`
    can report which file it is actually talking to.
*   **SQLite paths are anchored to the project root.** `resolveSqliteUrl()` turns a
    relative `file:./dev.db` into an absolute path. This is load-bearing: without it,
    the standalone deploy resolves the path against `.next/standalone` and silently
    opens a **different, empty** database while every log looks healthy.
*   **Prisma ORM v7 specifics.** The `url` property is not used in
    `prisma/schema.prisma`; connections go through driver adapters at runtime.
*   **Security:** BYOK architecture. API keys stored symmetrically encrypted
    (`aes-256-gcm` via `crypto.scryptSync`) in `src/lib/encryption.ts`. No secrets or
    `.env` files are tracked in version control.
*   **Tenant isolation is type-enforced.** `src/lib/auth/session-guard.ts` provides
    `requireBrokerageSession()`, whose `BrokerageSession` carries a **non-optional**
    `brokerageId`, narrowed by rebuilding the object rather than an `as` cast. Use it
    for every tenant-scoped query. See the gotcha below — this is not cosmetic.

## Critical Gotchas (learned the hard way — read before touching queries)

*   **`prisma/schema.prisma` IS copied into `.next/standalone` on this Next 15.5.27 +
    Prisma 7 pair.** An earlier comment in `src/lib/db/prisma.ts` claimed it never is,
    and that false claim is why the empty-database bug came back: `projectRoot()`
    walks up from cwd, cwd is `.next/standalone` when running `node server.js`, and the
    marker was sitting right there — so it returned the deploy tree and
    `file:./dev.db` resolved to a 0-byte trap file while the real 430 KB DB sat unused
    at the repo root. `isBuildArtifact()` (path contains `/.next/`) now skips build
    trees during the walk. Never trust a "this file is never copied" claim without
    looking at the actual standalone output. Health reports `schema: "missing"` on this
    class — treat that as a hard stop, not noise.
*   **Prisma silently drops `undefined` filters.** `where: { id, x: undefined }`
    degrades to `where: { id }`. If `x` was your tenant scope, that is a cross-tenant
    read and it fails completely silently. This produced a live IDOR on
    `/api/secrets/[id]` and `/api/properties/[id]` (fixed v0.14.21). Never `?? ''` a
    missing tenant into an empty-string filter either — that matches orphans.
*   **"Registered" does not mean "working."** Two features looked finished — imported,
    called, returning a result — while doing nothing (local model bridge returned 400;
    campaign scheduler's fetch step was a stub and its dispatched event had no
    handler). Verify behaviour, not wiring.
*   **A lint signal is evidence, not a verdict.** Tooling asked three times for the
    removal of working code (`KernelHealth`/`MemoryEntry` are load-bearing exports).
    Root cause: Knip is **not a dependency of this project**; the editor's bundled copy
    does not model Next.js file-based routing, so anything referenced through a Next
    convention reads as "unused". Do not add a `knip.json` to fix it — the project does
    not run Knip.
*   **Builds need ~9 minutes here.** A `code 143` build failure is a harness timeout
    sending SIGTERM during `Collecting page data`, not a regression.

## Design Preferences
*   **Autonomy:** Execute workflows autonomously without unnecessary user confirmation pauses.
*   **Documentation Standards:** Maintain a universal standard across files, referencing a global master if needed. Update version strings in a centralized text file (like `VERSION.md`), not hardcoded in logic.
*   **UI Quality:** Robust coverage in the UI with explicit forms, clear labels, and tooltips.
*   **Commenting:** Comment in-depth on the *why*, structural side effects, and alternate methods attempted. Avoid commenting self-explanatory lines. Combine redundant code paths.

## Codebase Traits
*   `src/lib/encryption.ts`: symmetric AES-256-GCM encryption/decryption utilities.
*   `src/app/api/vault/route.ts`: secure key storage (GET/POST/DELETE).
*   `src/app/api/router/route.ts`: HyperNexus Router — Tier 1 (fast/cheap) vs Tier 2
    (frontier reasoning) delegation by task-complexity heuristics. Local orchestrators
    are deliberately NOT auto-routed; see `local-bridge.ts`.
*   `src/components/ModelManager.tsx`: primary UI for vault configuration and Tier
    routing education.
*   `src/lib/auth/session-guard.ts`: `requireSession()` / `requireBrokerageSession()`.
    The narrowed-type trick here is the project's main defence against tenant leaks.
*   `src/lib/auth/tenant.ts`: `sessionTenantId()` — the canonical tenant resolver.
    There must be exactly one; a private duplicate was removed in v0.14.23.
*   `src/lib/llm/local-bridge.ts`: OpenAI-compatible HTTP adapter for local
    orchestrators (Hermes Agent / OpenClaw), plus `probeLocalProvider()` for liveness.
*   `src/lib/inngest/functions/campaign-scheduler.ts`: hourly tick + per-step executor.
    Atomic claim via `updateMany` filtered on `status: "queued"` prevents double-sends.
*   `src/lib/delivery/{resend,twilio}.ts`: **still stubs.** The only remaining gap
    between the scheduler and real sends; blocked on credentials.
*   `scripts/start-standalone.mjs`: the deploy entrypoint. Stages `.next/static` +
    `public/` into the standalone tree — `next build` copies neither, so raw
    `server.js` serves an unstyled skeleton while logging as healthy.