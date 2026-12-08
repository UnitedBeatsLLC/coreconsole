import { NextResponse } from 'next/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Liveness / readiness probe for infrastructure.
 *
 * WHY THIS EXISTS: before this route, the app had no health endpoint at all. A
 * load balancer, uptime monitor, or process supervisor had nothing to probe — an
 * earlier audit misread the middleware 401 on `/api/health` as a misconfigured
 * endpoint, when in fact the path simply did not exist and the gate was correctly
 * rejecting an unknown route. The gap was the missing endpoint, not the auth.
 *
 * WHY IT IS PUBLIC: health probes cannot carry a session cookie. This route is
 * deliberately added to `PUBLIC_PATHS` in `src/middleware.ts`, and it returns only
 * what an operator needs to know that the process is alive and can reach its
 * database. It must never grow into an infosec-relevant disclosure surface:
 *
 *   - NO environment variable values, NO config dump, NO dependency versions.
 *   - NO tenant/agent ids, counts, or anything identifying a brokerage.
 *   - The version string is already public via the MCP `initialize` response, so
 *     repeating it here leaks nothing new.
 *
 * WHAT IT CHECKS, and why only these:
 *   - `database`: a single `SELECT 1`. Coarse on purpose — "can we reach the DB",
 *     not "what is in the DB". A failing DB is the single most useful readiness
 *     signal this app has, and it is the one that turns a green process into a
 *     broken product.
 *   - Uptime: distinguishes "just restarted" from "been up for days", which is the
 *     first question asked when something is flapping.
 *
 * DEGRADATION CONTRACT: if the DB probe throws, this route still returns 200 with
 * `database: 'error'` rather than a 500. Rationale: a liveness probe should answer
 * "is the process serving requests" independently of "are its dependencies happy",
 * so a supervisor can tell the two apart. If you need hard readiness gating (e.g.
 * fail the rollout), gate on `checks.database === 'ok'` in the caller instead of
 * changing the status code here.
 */

// Read at call time rather than module load so a long-lived process reflects a
// version bump after a redeploy of the artifact. Cheap: this runs only on probes.
function readVersion(): string {
  for (const rel of ['VERSION.md', join('..', 'VERSION.md')]) {
    try {
      const v = readFileSync(join(process.cwd(), rel), 'utf8').trim();
      if (v.length > 0 && v.length < 32) return v;
    } catch {
      // expected when the file is not copied into the deploy artifact
    }
  }
  return 'unknown';
}

export async function GET() {
  let database: 'ok' | 'error' = 'error';
  try {
    // Lazy import: keeps the probe light and avoids loading Prisma when the
    // process is already unhealthy enough that the import itself would throw.
    const { default: prisma } = await import('@/lib/db/prisma');
    await prisma.$queryRaw`SELECT 1`;
    database = 'ok';
  } catch {
    // Intentionally swallowed. We report the coarse fact and nothing else —
    // leaking the driver error would disclose connection strings or versions.
  }

  return NextResponse.json(
    {
      status: 'ok',
      version: readVersion(),
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      checks: { database },
    },
    {
      headers: {
        // Probes should never be cached by a proxy or the browser.
        'Cache-Control': 'no-store',
      },
    },
  );
}
