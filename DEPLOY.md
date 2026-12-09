# Deployment and Environment Setup

## Prerequisites
*   Node.js v20+
*   PostgreSQL v15+ (Local or Cloud)
*   Git

## Environment Setup
1.  **Clone the Repository:**
    ```bash
    git clone https://github.com/RealEstateCRMLLC/aicrm.git
    cd aicrm
    ```

2.  **Install Dependencies:**
    ```bash
    npm install
    ```

3.  **Environment Variables:**
    Create a `.env` file in the root directory. **Never commit this file.**
    ```env
    # Database Connection String
    DATABASE_URL="postgresql://user:password@localhost:5432/aicrm_db?schema=public"

    # Encryption Secret for API Vault (Must be a strong, 32+ character string)
    ENCRYPTION_SECRET="your-very-strong-secret-key-that-is-at-least-32-chars-long"
    ```

4.  **Database Initialization:**
    ```bash
    npx prisma generate
    npx prisma db push
    ```

## Complete Environment Variable Reference

Generated 2026-12-08 by scanning `process.env` across `src/`. This is the full set
the code actually reads — if you add one to the code, add it here in the same change.
A deploy that sets only the three variables above will start, but most features will
silently fall back to defaults or refuse to run.

### Required before anything works

| Variable | Purpose | Notes |
|---|---|---|
| `DATABASE_URL` | Which database to open | See **Database modes** below. Defaults to `file:./dev.db`. |
| `ENCRYPTION_SECRET` | AES-256-GCM key for the API vault | 32+ chars. **Secret.** Changing it orphans every stored key. |
| `JWT_SECRET` | Signs session tokens | **Secret.** Rotating it logs every user out. |

### Database modes (chosen at runtime from `DATABASE_URL`)

| Value | Adapter | Notes |
|---|---|---|
| `postgresql://…` / `postgres://…` | `@prisma/adapter-pg` | Production path. |
| anything else (default `file:./dev.db`) | `@prisma/adapter-libsql` | Dev/demo path. Relative paths are resolved against the **project root**, not the process CWD — this is load-bearing for the standalone deploy. |

`/api/health` reports which target it is actually talking to, so an empty-database
connection is distinguishable from a healthy one.

### Delivery providers (currently stubs)

| Variable | Purpose | Notes |
|---|---|---|
| `RESEND_API_KEY` | Resend email API key | **Secret.** Provider is a placeholder until wired. |
| `TWILIO_ACCOUNT_SID` | Twilio account id | **Secret.** |
| `TWILIO_AUTH_TOKEN` | Twilio auth token | **Secret.** |
| `TWILIO_FROM_NUMBER` | Outbound SMS sender | E.164 format. |
| `EMAIL_FROM` | Default From header | Defaults to `AiCRM <onboarding@resend.dev>`. |
| `EMAIL_PROVIDER` | Which mailer backend | Defaults to `console` (logs instead of sending — safe for dev). |

Until these are set, campaign sends record **failed** with a clear reason rather than
silently claiming a lead was contacted. That is intentional.

### Local model orchestrators (optional)

| Variable | Purpose | Default |
|---|---|---|
| `HERMES_AGENT_URL` | Hermes Agent base URL | `http://127.0.0.1:3030` |
| `HERMES_AGENT_PATH` | Completion path | `/v1/chat/completions` |
| `OPENCLAW_URL` | OpenClaw base URL | `http://127.0.0.1:3031` |
| `OPENCLAW_PATH` | Completion path | `/v1/chat/completions` |

Only needed if you select Hermes Agent / OpenClaw as a provider. These are **not**
auto-routed — they are agents with their own state, so they run only when explicitly
requested.

### HyperNexus integration (optional)

| Variable | Purpose | Default |
|---|---|---|
| `HYPERNEXUS_URL` | HyperNexus kernel base | `http://127.0.0.1:7778` |
| `NEXT_PUBLIC_HYPERNEXUS_DASHBOARD_URL` | Dashboard iframe target (client-side) | `http://127.0.0.1:7779` |
| `MCP_TOKEN` | Bearer token for `/api/mcp` | **Secret.** If unset, MCP calls are rejected — fail closed. |

### MLS / listings (optional)

| Variable | Purpose | Notes |
|---|---|---|
| `MLS_PROVIDERS` | Comma-separated listing providers | Preferred over the singular form. |
| `MLS_PROVIDER` | Single provider fallback | Read only if `MLS_PROVIDERS` is unset. |
| `MLS_WEBHOOK_SECRET` | Validates inbound MLS webhooks | **Secret.** Requests without it are rejected. |

### Miscellaneous

| Variable | Purpose | Default |
|---|---|---|
| `AI_ENGINE` | Engine mode selector | `native` |
| `APP_URL` | Absolute base URL for outbound links | — |
| `NODE_ENV` | Standard Node environment | — |

**Secrets never belong in this file or in version control.** Use `.env` locally (git-
ignored) and your deployment platform's secret store in production.

## Running the Application
*   **Development:**
    ```bash
    npm run dev
    ```
    The application will run at `http://localhost:3000`.

*   **Production Build:**
    ```bash
    npm run build
    npm start
    ```
    `npm start` runs `node scripts/start-standalone.mjs`, which **stages the standalone
    assets first** and then serves `.next/standalone/server.js`. This is deliberate —
    see "Standalone deploy" below for why plain `next start` is not the deploy path.

## Submodule Management (If applicable in the future)
If submodules are added, initialize and update them recursively:
```bash
git submodule update --init --recursive
```

## Production Reality (validated 2026-12-03)

The facts below were proven against this build (v2.3.104), not copied from theory.

*   **Ports — two of them, on purpose:** the dev port and the deployment port are
    different values and are not drift. Do not "reconcile" them into one.

    | Context | Port | Where it is defined |
    | --- | --- | --- |
    | `npm run dev` | **3007** | `package.json` (`next dev -p 3007`) |
    | Production | **3010** | `APP_URL` in `.env`, referenced below |

    3007 was a deliberate choice (v0.13.1): it moved off 3001 to avoid colliding with
    the LeadG project. If you change it, check LeadG is not on the new port first.
*   **Base path `/aicrm`:** `next.config.ts` mounts the app at `/aicrm` (prod AND dev).
    Requests MUST be prefixed (`http://host:3010/aicrm/...`). Next auto-prefixes
    `next/link` and router pushes, but NOT `fetch()` or `new URL(...)` — the
    client-side fetch shim (`src/instrumentation.client.ts`, loaded in root
    `layout.tsx`) and `withBasePath()` from `src/lib/base-path.ts` handle those. If a
    new absolute URL or fetch path 404s in production but works in tests, this is the
    family. `src/lib/base-path.ts` is the single source of truth for the prefix — import
    it rather than redeclaring `'/aicrm'`.
*   **Database:** `DATABASE_URL` points at PostgreSQL in production. Local dev uses
    SQLite at **`dev.db` in the project root** (not `prisma/dev.db`, which does not
    exist). `src/lib/db/prisma.ts` resolves a relative `file:` URL against the project
    root specifically so that `node .next/standalone/server.js` — which runs with cwd
    `.next/standalone` — still opens this same file. Getting that wrong does not fail:
    SQLite quietly **creates a fresh empty database** and every query then reports
    `no such table`. If the deploy shows empty data, either the Postgres DB is unseeded
    or you are looking at a stray `dev.db` created by a mis-resolved path — run
    `node scripts/seed-demo.mjs <baseUrl>` (idempotent; resets to the known-good demo
    dataset) and confirm with `GET /aicrm/api/health`, which now reports
    `checks.schema` and returns `status: "degraded"` when the schema is missing.
*   **Demo tooling (demo-day assets):**
    *   `node scripts/demo-prewarm.mjs [baseUrl]` — the T-60 pre-flight as one
        GO/NO-GO command (data reset, route warming, beat-3 NL check, UI==engine
        numbers). Treat anything less than GO as "start the failure drill".
    *   `node scripts/seed-demo.mjs [baseUrl]` — idempotent demo-data reset (17 contacts).
    *   `node scripts/demo-screenshots.mjs` — deck fallback captures via headless Chrome
        (requires `chrome-headless-shell` on PATH).
*   **Middleware:** `src/middleware.ts` guards every non-public route (JWT via jose).
    Logged-out pages redirect to `/aicrm/login?redirect=...`; API paths get 401 JSON.
    The redirect URL carries the base path deliberately — see `BASE_PATH` there.
*   **Build:** `next build` emits a standalone server (`.next/standalone`).

    **Standalone deploy — read this before shipping.** The build with
    `output: 'standalone'` produces `.next/standalone/` containing `server.js`,
    `node_modules`, `package.json`, `.env` and `.next/` — but it does **NOT** copy
    `.next/static` (hashed CSS/JS/font chunks) or `public/`. Running
    `node .next/standalone/server.js` immediately after a build therefore serves HTML
    that references `/aicrm/_next/static/...` and **every asset 404s**: the page renders
    as an unstyled skeleton while the server log looks perfectly healthy. That failure
    is easy to misdiagnose as a code bug.

    `scripts/start-standalone.mjs` stages both trees before starting, so use it:

    ```bash
    npm run build
    npm start                 # stages .next/static + public, then serves
    npm run stage             # stage only, for packaging a deploy artifact
    ```

    `npm run start:next` still runs `next start`, which prints a warning that it does
    not work with `output: 'standalone'`. It boots today, but that is luck rather than
    a supported path — do not use it for deploys.

    **Version in the artifact reflects the build, not the working tree.**
    `VERSION.md` is copied into `.next/standalone/` at build time, so
    `/api/health` reports the version that was current when `npm run build` ran. Bump
    the version *before* building if the deploy must advertise it.

    Build races on a busy box can fail the `collect page data` step with EPERM — retry
    serially; the code itself is fine.