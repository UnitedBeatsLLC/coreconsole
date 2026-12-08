import { NextResponse } from 'next/server';
import { getSession, type SessionPayload } from '@/lib/auth/jwt';

/**
 * Defence-in-depth session guard for API route handlers.
 *
 * WHY THIS EXISTS, and why it is not redundant with the middleware:
 *
 * `src/middleware.ts` already gates every non-public API route and returns 401
 * before the handler runs. This helper is the *second* line of defence, and this
 * repo has already proven the first line can silently vanish:
 *
 *   - `src/proxy.ts` (in the route matcher list) used the plain `NextResponse.next()`
 *     request form. In Next 15.5.12, when a route entry uses a request-response
 *     function, the build REPLICATES that function into the per-route matchers and
 *     DROPS the global `middleware` export, so `middleware.ts` never executes at all.
 *     The app *served pages* — it just didn't protect anything.
 *   - `next.config.ts` still carries `output: 'standalone'`, and a standalone deploy
 *     that omits `middleware.js` loses the gate with no error.
 *
 * A route handler that calls `requireSession()` is protected regardless of whether
 * middleware ran. That is the whole point: the two checks are deliberately
 * redundant, because the cost of redundancy is one function call and the cost of
 * the gate failing is an unauthenticated read of the API-key vault.
 *
 * THE INVARIANT THIS ENFORCES: no handler that touches tenant-scoped or
 * secret-bearing data may proceed without a verified session. If you are tempted to
 * remove this from a route because "middleware already handles it", the middleware
 * has demonstrably not always handled it.
 *
 * USAGE:
 *   const auth = await requireSession();
 *   if (auth instanceof NextResponse) return auth;   // already a 401 response
 *   const { session } = auth;
 */
/**
 * Result of `requireSession()`: either a verified session, or a ready-made 401.
 * Callers discriminate with `instanceof NextResponse`.
 */
export type SessionGuardResult =
  | { session: SessionPayload }
  | NextResponse;

/**
 * Result of `requireSessionOrService()`: the caller may be a signed-in user OR a
 * service (bearer-token) principal. Those are genuinely different things, so the
 * result says which one it got instead of forcing both into one shape. The earlier
 * version of this function fabricated a `SessionPayload` via `null as unknown as`
 * for the service case — a cast that lied to the type system about the runtime
 * value and that every caller would then have to null-check anyway. Discriminating
 * the union makes that impossible to get wrong at the call site.
 */
export type SessionOrServiceResult =
  | { kind: 'session'; session: SessionPayload }
  | { kind: 'service' }
  | NextResponse;

export async function requireSession(): Promise<SessionGuardResult> {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return { session };
}

/**
 * Same guard, but for handlers that must be reachable by *either* a session *or* a
 * service credential (e.g. bearer token). Prefer `requireSession()` wherever a
 * service credential is not genuinely required.
 */
export async function requireSessionOrService(
  isServiceCredential: boolean,
): Promise<SessionOrServiceResult> {
  if (isServiceCredential) {
    // Caller already proved itself via a service credential; there is no user
    // session to resolve and inventing one would be a lie in the type system.
    return { kind: 'service' };
  }

  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return { kind: 'session', session };
}
