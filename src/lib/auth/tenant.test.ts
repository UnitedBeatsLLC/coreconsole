import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Regression tests for tenant resolution.
 *
 * These guard two failure modes that were both silent in production:
 *   - a cross-tenant IDOR where the caller chose the tenant via query/body
 *   - a wrong-id-space lookup (`tenantId: session.brokerageId`) that matched
 *     nothing and made lists look empty without raising an error
 *
 * Silent is the dangerous part: neither bug produced an exception, a 5xx, or a
 * failing test. Only the data was wrong. So the assertions here are deliberately
 * about *which tenant* is selected, not merely that a call succeeded.
 */

// Mock the two collaborators so the tests exercise resolution logic only,
// with no database and no real JWT.
vi.mock('@/lib/auth/jwt', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/db/prisma', () => ({
  default: { brokerage: { findUnique: vi.fn() } },
}));

import { sessionTenantId, tenantForRequest, tenantErrorStatus } from '@/lib/auth/tenant';
import { getSession } from '@/lib/auth/jwt';
import prisma from '@/lib/db/prisma';

const mockedGetSession = vi.mocked(getSession);
const mockedFindUnique = vi.mocked(prisma.brokerage.findUnique);

const BROKERAGE_ID = 'brokerage-abc';
const TENANT_ID = 'tenant-xyz';

beforeEach(() => {
  vi.clearAllMocks();
  // The correct chain is session.brokerageId -> brokerage.tenantId. The bug this
  // guards against was returning the brokerage id where a tenant id was expected.
  mockedFindUnique.mockResolvedValue({ tenantId: TENANT_ID } as never);
});

describe('sessionTenantId', () => {
  it('resolves the TENANT id via the brokerage, never the brokerage id', async () => {
    mockedGetSession.mockResolvedValue({ userId: 'u', email: 'e', role: 'agent', brokerageId: BROKERAGE_ID } as never);

    const tenantId = await sessionTenantId();

    // This is the assertion that would have caught the wrong-id-space bug.
    expect(tenantId).toBe(TENANT_ID);
    expect(tenantId).not.toBe(BROKERAGE_ID);
    expect(mockedFindUnique).toHaveBeenCalledWith({
      where: { id: BROKERAGE_ID },
      select: { tenantId: true },
    });
  });

  it('returns null when there is no session', async () => {
    mockedGetSession.mockResolvedValue(null);
    expect(await sessionTenantId()).toBeNull();
    expect(mockedFindUnique).not.toHaveBeenCalled();
  });

  it('returns null when the session has no brokerage', async () => {
    mockedGetSession.mockResolvedValue({ userId: 'u', email: 'e', role: 'agent' } as never);
    expect(await sessionTenantId()).toBeNull();
  });

  it('returns null when the brokerage no longer exists, instead of defaulting', async () => {
    // Falling back to '' here is how rows with an empty tenant get matched.
    mockedGetSession.mockResolvedValue({ userId: 'u', email: 'e', role: 'agent', brokerageId: BROKERAGE_ID } as never);
    mockedFindUnique.mockResolvedValue(null as never);
    expect(await sessionTenantId()).toBeNull();
  });
});

describe('tenantForRequest — client-supplied tenant is never trusted', () => {
  beforeEach(() => {
    mockedGetSession.mockResolvedValue({ userId: 'u', email: 'e', role: 'agent', brokerageId: BROKERAGE_ID } as never);
  });

  it('accepts a request that omits the tenant, using the session tenant', async () => {
    expect(await tenantForRequest(undefined)).toEqual({ tenantId: TENANT_ID });
    expect(await tenantForRequest(null)).toEqual({ tenantId: TENANT_ID });
  });

  it('accepts a request that names its OWN tenant', async () => {
    expect(await tenantForRequest(TENANT_ID)).toEqual({ tenantId: TENANT_ID });
  });

  it('REFUSES a request naming another tenant — this is the IDOR guard', async () => {
    const result = await tenantForRequest('tenant-someone-else');
    expect(result).toEqual({ error: 'forbidden' });
    expect(result.tenantId).toBeUndefined();
  });

  it('refuses when there is no session tenant even if the client supplies one', async () => {
    mockedGetSession.mockResolvedValue(null);
    // Supplying a tenant must not grant one.
    expect(await tenantForRequest(TENANT_ID)).toEqual({ error: 'unauthorized' });
  });
});

describe('tenantErrorStatus', () => {
  it('maps unauthorized to 401 and forbidden to 403', () => {
    expect(tenantErrorStatus('unauthorized')).toBe(401);
    expect(tenantErrorStatus('forbidden')).toBe(403);
  });
});
