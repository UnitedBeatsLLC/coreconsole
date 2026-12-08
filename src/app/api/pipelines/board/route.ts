import { NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { requireBrokerageSession } from '@/lib/auth/session-guard';

/**
 * Returns leads organized by pipeline stage for the kanban board.
 */
export async function GET() {
  // requireBrokerageSession (not getSession): these handlers filter on brokerageId,
  // which is optional on the raw session. Prisma DROPS an undefined filter, so a
  // missing value would silently widen the query to every tenant — a cross-tenant
  // read that looks like a working feature. The guard's narrowed type prevents it.
  const auth = await requireBrokerageSession();
  if (auth instanceof NextResponse) return auth;
  // session is now a BrokerageSession: brokerageId is a non-optional string here.
  const { session } = auth;

  try {
    const pipeline = await prisma.pipeline.findFirst({
      where: { brokerageId: session.brokerageId, isDefault: true },
      include: {
        stages: {
          orderBy: { order: 'asc' },
          include: {
            leads: {
              include: {
                contact: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    phone: true,
                  },
                },
              },
              orderBy: { updatedAt: 'desc' },
            },
          },
        },
      },
    });

    if (!pipeline) {
      return NextResponse.json({ stages: [], pipeline: null });
    }

    return NextResponse.json({
      pipeline: { id: pipeline.id, name: pipeline.name },
      stages: pipeline.stages.map((stage) => ({
        id: stage.id,
        name: stage.name,
        color: stage.color,
        order: stage.order,
        leads: stage.leads.map((lead) => ({
          id: lead.id,
          status: lead.status,
          score: lead.score,
          budgetMin: lead.budgetMin,
          budgetMax: lead.budgetMax,
          timeline: lead.timeline,
          contact: lead.contact,
        })),
      })),
    });
  } catch (error) {
    console.error('Error fetching kanban board:', error);
    return NextResponse.json(
      { error: 'Failed to fetch kanban board' },
      { status: 500 }
    );
  }
}
