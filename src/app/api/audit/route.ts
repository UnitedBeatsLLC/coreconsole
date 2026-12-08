import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { requireBrokerageSession } from '@/lib/auth/session-guard';

/**
 * Agent audit log — read-only, tenant-scoped.
 *
 * WHY READ-ONLY: an audit log is an append-only record of what happened. An endpoint
 * that can edit or delete it would defeat the point of having one, so this route
 * deliberately exposes GET only and writes happen at the point of action (where the
 * reasoning is still in scope), not through an API someone could call after the fact.
 *
 * TENANT SCOPING: `requireBrokerageSession()` narrows `brokerageId` to a non-empty
 * string and fails closed. Every query here filters on it. See
 * `src/lib/auth/session-guard.ts` for why an unscoped `brokerageId` is worse than a
 * 401 — Prisma drops an `undefined` filter and the query silently returns all tenants.
 */
export async function GET(request: NextRequest) {
  const auth = await requireBrokerageSession();
  if (auth instanceof NextResponse) return auth;

  const { brokerageId } = auth.session;

  // Bound the response so a large log cannot be used to pull the whole table in one
  // request. Newest first: an audit UI is almost always answering "what just happened".
  // Parsed inside a guard — `new URL()` throws on malformed input and an uncaught throw
  // would surface as a 500 rather than a clean 400.
  let limit = 50;
  try {
    const url = new URL(request.url);
    limit = Math.min(
      Math.max(parseInt(url.searchParams.get('limit') ?? '50', 10) || 50, 1),
      200,
    );
  } catch {
    // Fall back to the default bound rather than failing the whole read.
  }

  const logs = await prisma.agentAuditLog.findMany({
    where: { brokerageId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: {
      id: true,
      action: true,
      reasoning: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ logs });
}
