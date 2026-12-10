import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { getSession } from '@/lib/auth/jwt';
import { sessionTenantId } from '@/lib/auth/tenant';
import {
  diagnoseCampaignExecution,
  deliveryIsMock,
  type ExecutionSummary,
} from '@/lib/campaigns/execution-diagnosis';

/**
 * GET /api/campaigns/[id]/executions — campaign execution log + "why did nothing
 * happen?" diagnosis (parity gap A4).
 *
 * Tenant scoping follows the campaigns routes: session -> brokerage -> tenant.
 * Never trust a client-supplied tenant. The campaign is looked up by id AND
 * tenantId so a foreign campaign id is a 404, not a cross-tenant read.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const tenantId = await sessionTenantId();
  if (!tenantId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const limit = Math.min(Math.max(parseInt(searchParams.get('limit') ?? '50', 10) || 50, 1), 200);
  const offset = Math.max(parseInt(searchParams.get('offset') ?? '0', 10) || 0, 0);
  const statusFilter = searchParams.get('status');
  const leadIdFilter = searchParams.get('leadId');

  try {
    const campaign = await prisma.campaign.findFirst({
      where: { id, tenantId },
      include: {
        steps: { orderBy: { orderIndex: 'asc' } },
      },
    });

    if (!campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
    }

    const where = {
      campaignId: id,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(leadIdFilter ? { leadId: leadIdFilter } : {}),
    };

    const [logs, grouped, enrolledLeads] = await Promise.all([
      prisma.campaignExecutionLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: limit,
        include: {
          campaignStep: {
            select: { id: true, type: true, content: true, delayHours: true, orderIndex: true },
          },
          lead: {
            select: {
              id: true,
              status: true,
              contact: {
                select: { id: true, firstName: true, lastName: true, email: true, phone: true },
              },
            },
          },
        },
      }),
      prisma.campaignExecutionLog.groupBy({
        by: ['status'],
        where: { campaignId: id },
        _count: { _all: true },
      }),
      prisma.campaignExecutionLog.findMany({
        where: { campaignId: id },
        distinct: ['leadId'],
        select: { leadId: true },
      }),
    ]);

    const counts = Object.fromEntries(grouped.map((g) => [g.status, g._count._all]));
    const summary: ExecutionSummary = {
      total: grouped.reduce((n, g) => n + g._count._all, 0),
      queued: counts.queued ?? 0,
      processing: counts.processing ?? 0,
      completed: counts.completed ?? 0,
      failed: counts.failed ?? 0,
      enrolledLeads: enrolledLeads.length,
    };

    const reasons = diagnoseCampaignExecution({
      campaignStatus: campaign.status,
      stepCount: campaign.steps.length,
      summary,
      deliveryIsMock: deliveryIsMock(),
    });

    return NextResponse.json({
      campaign: {
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        stepCount: campaign.steps.length,
      },
      summary,
      reasons,
      executions: logs.map((log) => ({
        id: log.id,
        status: log.status,
        error: log.error,
        executedAt: log.executedAt,
        createdAt: log.createdAt,
        updatedAt: log.updatedAt,
        step: log.campaignStep,
        lead: log.lead,
      })),
      page: { limit, offset, returned: logs.length },
    });
  } catch (error) {
    console.error('Error fetching campaign executions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch campaign executions' },
      { status: 500 }
    );
  }
}
