import { getSession } from '@/lib/auth/jwt';
import prisma from '@/lib/db/prisma';

/**
 * Canonical tenant resolution for every authenticated API route.
 *
 * WHY THIS EXISTS: tenant scoping was implemented three different ways across the
 * API surface, and two of them were wrong in ways that fail *silently*:
 *
 *   1. `/api/workflows`, `/api/funnels`, `/api/social/oauth`, `/api/social/posts`
 *      read `tenantId` from the query string or request body. Any authenticated
 *      caller could read or write another tenant's data by changing a parameter —
 *      a cross-tenant IDOR. Nothing errored; it simply returned the wrong
 *      brokerage's rows.
 *
 *   2. `/api/campaigns` and `/api/hypernexus/workflows` scoped with
 *      `where: { tenantId: session.brokerageId }`. That compares a `Tenant.id`
 *      column against a `Brokerage.id` value. They are different id spaces
 *      (`Brokerage.tenantId` is the FK to `Tenant.id`, see prisma/schema.prisma),
 *      so those queries matched nothing and the UI showed empty lists — no error,
 *      no warning, just quietly wrong.
 *
 * Only `/api/contacts` had it right: session -> brokerageId -> brokerage.tenantId.
 * That chain is the correct one, so it is promoted here to the single source of
 * truth and every route is expected to call it rather than re-deriving it.
 *
 * STRUCTURAL SIDE EFFECT: identity is resolved from the verified JWT only. Client
 * input never selects the tenant. A caller may still *name* a tenant (the UI sends
 * one for clarity), but a mismatch is a 403 rather than a silent data swap —
 * explicit beats implicit when the failure mode is a privacy leak.
 */

/** Resolve the tenant id for the current session, or null if there is no usable tenant. */
export async function sessionTenantId(): Promise<string | null> {
  const session = await getSession();
  // A session without a brokerage has no tenant to scope to; treat as unauthenticated
  // rather than falling back to a default tenant, which would be a data leak.
  if (!session?.brokerageId) return null;

  const brokerage = await prisma.brokerage.findUnique({
    where: { id: session.brokerageId },
    select: { tenantId: true },
  });
  return brokerage?.tenantId ?? null;
}

/**
 * Resolve the tenant for a request that also carries a client-supplied tenantId.
 *
 * Returns the session tenant when the request omits one, and 403s when the request
 * names a different tenant — the caller is either confused or probing, and both
 * deserve a loud refusal instead of data.
 */
export async function tenantForRequest(
  requested: string | null | undefined
): Promise<{ tenantId: string; error?: undefined } | { tenantId?: undefined; error: 'unauthorized' | 'forbidden' }> {
  const tenantId = await sessionTenantId();
  if (!tenantId) return { error: 'unauthorized' };
  if (requested && requested !== tenantId) return { error: 'forbidden' };
  return { tenantId };
}

/** Map a `tenantForRequest` failure to the correct HTTP response shape. */
export function tenantErrorStatus(error: 'unauthorized' | 'forbidden'): number {
  return error === 'unauthorized' ? 401 : 403;
}
