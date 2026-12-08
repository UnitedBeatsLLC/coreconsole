import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { requireBrokerageSession } from '@/lib/auth/session-guard';

/**
 * Approval queue — actions proposed by an agent that need a human decision.
 *
 * WHY A SEPARATE STATE MACHINE: `status` moves pending -> approved | rejected and
 * must never go backwards. A re-approval of a rejected action, or a double-approve,
 * would be a real problem for anything that then sends an email or posts to social —
 * so the PATCH handler transitions only from `pending` and reports a conflict
 * otherwise, rather than blindly writing whatever status it is handed.
 *
 * TENANT SCOPING: every read and write is filtered by `brokerageId` from the verified
 * session. The PATCH looks the row up BY ID **and** by brokerageId — an id alone is not
 * proof of ownership, and an unscoped `findUnique` here would be a textbook IDOR letting
 * one brokerage approve another's queued actions.
 */

/** Status values the model allows. Kept in sync with the `@default("pending")` comment
 *  in `prisma/schema.prisma`; a mismatch would silently reject valid transitions. */
const PENDING = 'pending';
const APPROVED = 'approved';
const REJECTED = 'rejected';

export async function GET() {
  const auth = await requireBrokerageSession();
  if (auth instanceof NextResponse) return auth;

  const { brokerageId } = auth.session;

  const items = await prisma.approvalQueue.findMany({
    where: { brokerageId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      actionType: true,
      payload: true,
      status: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ items });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireBrokerageSession();
  if (auth instanceof NextResponse) return auth;

  const { brokerageId } = auth.session;

  let body: { id?: string; status?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { id, status } = body;
  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }
  if (status !== APPROVED && status !== REJECTED) {
    return NextResponse.json(
      { error: `status must be "${APPROVED}" or "${REJECTED}"` },
      { status: 400 },
    );
  }

  // Scoped lookup: id AND brokerageId. Reading by id alone would let any authenticated
  // tenant approve or reject another tenant's queued actions.
  const existing = await prisma.approvalQueue.findFirst({
    where: { id, brokerageId },
    select: { id: true, status: true },
  });

  if (!existing) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  // Terminal-state guard. Writing a new status over an already-decided row would let a
  // retried request flip a decision after the action has already run.
  if (existing.status !== PENDING) {
    return NextResponse.json(
      {
        error: `Item is already "${existing.status}" and cannot be changed`,
        currentStatus: existing.status,
      },
      { status: 409 },
    );
  }

  const updated = await prisma.approvalQueue.update({
    where: { id: existing.id },
    data: { status },
    select: { id: true, actionType: true, payload: true, status: true, createdAt: true },
  });

  return NextResponse.json({ item: updated });
}
