import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { requireBrokerageSession } from '@/lib/auth/session-guard';
import { sessionTenantId } from '@/lib/auth/tenant';
import { computeAutomationShare } from '@/lib/campaigns/automation-share';

/**
 * GET /api/insights/automation — kvCORE "how much of your business is automated".
 *
 * WHY THIS EXISTS: the dashboard had no single at-a-glance answer to "of the
 * work we finish, how much did the machine do?" The computation lives in
 * `src/lib/campaigns/automation-share.ts` so the definition is unit-tested and
 * the card is only a renderer. Buckets are documented there — do not widen
 * them to Activity/Communication without adding a real `source` column first.
 *
 * Query: `days` (default 30, clamped 1–365) is the completion window.
 */
export async function GET(request: NextRequest) {
  const auth = await requireBrokerageSession();
  if (auth instanceof NextResponse) return auth;

  const tenantId = await sessionTenantId();
  if (!tenantId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rawDays = new URL(request.url).searchParams.get('days');
  const parsed = Number.parseInt(rawDays ?? '30', 10);
  const days = Number.isFinite(parsed) ? Math.min(365, Math.max(1, parsed)) : 30;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  try {
    // Campaign is tenant-scoped; Task is agent-scoped and hangs off brokerage.
    // Same resolver the rest of the app uses — never take tenantId from the client.
    const [automatedCompleted, automatedQueued, automatedFailed, manualCompleted] =
      await Promise.all([
        prisma.campaignExecutionLog.count({
          where: {
            campaign: { tenantId },
            status: 'completed',
            OR: [{ executedAt: { gte: since } }, { updatedAt: { gte: since } }],
          },
        }),
        prisma.campaignExecutionLog.count({
          where: { campaign: { tenantId }, status: 'queued' },
        }),
        prisma.campaignExecutionLog.count({
          where: { campaign: { tenantId }, status: 'failed' },
        }),
        prisma.task.count({
          where: {
            agent: { brokerageId: auth.session.brokerageId },
            status: 'completed',
            updatedAt: { gte: since },
          },
        }),
      ]);

    const share = computeAutomationShare({
      automatedCompleted,
      manualCompleted,
      automatedQueued,
      automatedFailed,
    });

    return NextResponse.json({
      ...share,
      windowDays: days,
      since: since.toISOString(),
    });
  } catch (error) {
    console.error('Automation share error:', error);
    return NextResponse.json({ error: 'Failed to compute automation share' }, { status: 500 });
  }
}
