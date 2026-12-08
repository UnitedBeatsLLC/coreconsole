import { NextResponse } from 'next/server';
import { getSession, type SessionPayload } from '@/lib/auth/jwt';

/**
 * Defence-in-depth session guards for API route handlers.
 *
 * WHY THIS EXISTS, and why it is not redundant with the middleware:
 *
 * `src/middleware.ts` already gates every non-public API route and returns 401
 * before the handler runs. These guards are the *second* line of defence, and this
 * repo has already proven the first line can silently vanish:
 *
 *   - The middleware file used to be named `src/proxy.ts`, which is NOT a Next.js
 *     convention filename, and Turbopack was walking up past the submodule boundary
 *     and inferring the parent repo as workspace root. Either condition was enough:
 *     middleware was never discovered, the deployed build shipped with an EMPTY
 *     middleware manifest, and the JWT auth guard simply never ran — pages and the
 *     contact APIs were public while everything *looked* fine.
 *     Fixed by pinning `turbopack.root = __dirname` in `next.config.ts` and renaming
 *     the file to `src/middleware.ts` (commit `dfb072c`).
 *   - `next.config.ts` still carries `output: 'standalone'`, and a standalone deploy
 *     that omits `middleware.js` loses the gate with no error.
 *
 * A route handler that calls `requireSession()` is protected regardless of whether
 * middleware ran. The redundancy is deliberate: the cost is one function call, and
 * the cost of the gate failing is an unauthenticated read of the API-key vault.
 *
 * THE INVARIANT: no handler that touches tenant-scoped or secret-bearing data may
 * proceed without a verified session. If you are tempted to remove this because
 * "middleware already handles it", the middleware has demonstrably not always
 * handled it.
 */

/**
 * How to render an auth failure. Routes are not all the same shape:
 *
 *   - Plain REST handlers want `{error: 'Unauthorized'}` + 401.
 *   - JSON-RPC endpoints (the MCP surface) MUST answer with a JSON-RPC error
 *     envelope (`{jsonrpc, id, error: {code, message}}`) or MCP clients break.
 *
 * Forcing one shape would either break MCP's contract or make handlers skip the
 * guard. So the guard takes an optional responder and defaults to the REST shape.
 */
export type UnauthorizedResponder = (message: string) => NextResponse;

const restUnauthorized: UnauthorizedResponder = (message) =>
  NextResponse.json({ error: message }, { status: 401 });

/**
 * Result of `requireSession()`: either a verified session, or a ready-made 401.
 * Callers discriminate with `instanceof NextResponse`.
 */
export type SessionGuardResult = { session: SessionPayload } | NextResponse;

/**
 * A session that is GUARANTEED to carry a `brokerageId`.
 *
 * WHY THE TIGHTENED TYPE MATTERS, not just the runtime check:
 * `SessionPayload.brokerageId` is optional (`brokerageId?: string`). If a handler
 * passes that optional field straight into a Prisma `where` clause and it happens to
 * be missing, Prisma treats `undefined` as "no filter at all" and the query silently
 * returns EVERY tenant's rows. The resulting data leak looks like a working feature.
 *
 * That is exactly what `src/app/api/mcp/route.ts` was doing with
 * `session = { brokerageId: s.brokerageId!, ... }` — a non-null assertion on a
 * possibly-null field. The `!` told TypeScript to stop checking precisely where the
 * bug lived. Narrowing the type here means the compiler now rejects any handler that
 * tries to use an unverified `brokerageId`, instead of a comment asking nicely.
 */
export type BrokerageSession = SessionPayload & { brokerageId: string };

export async function requireSession(
  respondUnauthorized: UnauthorizedResponder = restUnauthorized,
): Promise<SessionGuardResult> {
  const session = await getSession();

  if (!session) {
    return respondUnauthorized('Unauthorized');
  }

  return { session };
}

/**
 * Session guard that additionally requires the session to be bound to a brokerage.
 *
 * Use this for EVERY tenant-scoped query. It reconstructs the session object with a
 * `brokerageId` that is known to be a non-empty string — deliberately WITHOUT an `as`
 * cast, by rebuilding the object so the type checker verifies the narrowing itself.
 */
export async function requireBrokerageSession(
  respondUnauthorized: UnauthorizedResponder = restUnauthorized,
): Promise<{ session: BrokerageSession } | NextResponse> {
  const auth = await requireSession(respondUnauthorized);
  if (auth instanceof NextResponse) return auth;

  const { brokerageId, ...rest } = auth.session;

  // Fail CLOSED. A session without a brokerage is not a tenant we can scope a query
  // to, and guessing a default would be a cross-tenant read. This mirrors the rule
  // established elsewhere in the codebase: never `?? ''` a missing tenant into an
  // empty-string filter, because that matches orphans and leaks them.
  if (!brokerageId) {
    return respondUnauthorized('Session is not bound to a brokerage');
  }

  return { session: { ...rest, brokerageId } };
}

/**
 * Result of `requireSession()`: either a verified session, or a ready-made 401.
 * Callers discriminate with `instanceof NextResponse`.
 */
