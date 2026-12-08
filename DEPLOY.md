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

*   **Base path `/aicrm`:** `next.config.ts` mounts the app at `/aicrm` (prod AND dev).
    Requests MUST be prefixed (`http://host:3010/aicrm/...`). Next auto-prefixes
    `next/link` and router pushes, but NOT `fetch()` or `new URL(...)` — the
    client-side fetch shim (`src/instrumentation.client.ts`, loaded in root
    `layout.tsx`) and the middleware's `BASE_PATH` handle those. If a new absolute
    URL or fetch path 404s in production but works in tests, this is the family.
*   **Database:** `DATABASE_URL` points at PostgreSQL in production. Local dev uses
    `prisma/dev.db` (SQLite). If the deploy shows empty data, the Postgres DB is
    unseeded — run `node scripts/seed-demo.mjs <baseUrl>` (idempotent; resets to the
    known-good demo dataset).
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