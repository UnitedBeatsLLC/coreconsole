import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { getSession } from '@/lib/auth/jwt';
import { sessionTenantId } from '@/lib/auth/tenant';

/**
 * POST /api/campaigns/[id]/enroll — enqueue a lead onto a campaign.
 *
 * WHY THIS EXISTS: the hourly scheduler only drains `CampaignExecutionLog` rows
 * with status `queued`, but nothing in the product ever created those rows —
 * `CampaignAgent.startCampaign` just logged "Simulating enqueue...". So campaigns
 * looked active while the queue stayed empty, which is exactly the GHL "why did
 * nothing happen?" failure this surface is meant to answer.
 *
 * Enrollment creates one log row per campaign step for the lead. Re-enrolling
 * the same lead is idempotent: existing (lead, step) rows are left alone so we
 * never double-send a step the scheduler may already own.
 */
export async function POST(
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

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const leadId = typeof body?.leadId === 'string' ? body.leadId : null;
  if (!leadId) {
    return NextResponse.json(
      { error: 'leadId is required' },
      { status: 400 }
    );
  }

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

    if (campaign.steps.length === 0) {
      return NextResponse.json(
        {
          error: 'Campaign has no steps to enqueue',
          code: 'NO_STEPS',
        },
        { status: 400 }
      );
    }

    // Lead must belong to this tenant (Lead has no tenantId — it hangs off Contact).
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      include: {
        contact: {
          select: { id: true, tenantId: true, firstName: true, lastName: true, email: true, phone: true },
        },
      },
    });

    if (!lead || lead.contact.tenantId !== tenantId) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    }

    // Idempotent: never create a second row for a (lead, step) pair already enqueued.
    const existing = await prisma.campaignExecutionLog.findMany({
      where: { campaignId: campaign.id, leadId },
      select: { campaignStepId: true },
    });
    const already = new Set(existing.map((e) => e.campaignStepId));
    const toCreate = campaign.steps.filter((s) => !already.has(s.id));

    if (toCreate.length === 0) {
      return NextResponse.json({
        enrolled: 0,
        skipped: campaign.steps.length,
        message: 'Lead is already enrolled on every step of this campaign',
        lead: { id: lead.id, name: `${lead.contact.firstName} ${lead.contact.lastName ?? ''}`.trim() },
      });
    }

    const created = await prisma.campaignExecutionLog.createMany({
      data: toCreate.map((step) => ({
        campaignId: campaign.id,
        campaignStepId: step.id,
        leadId: lead.id,
        status: 'queued',
      })),
    });

    return NextResponse.json(
      {
        enrolled: created.count,
        skipped: already.size,
        message: `Enqueued ${created.count} step(s) for ${lead.contact.firstName} ${lead.contact.lastName ?? ''}`.trim(),
        lead: {
          id: lead.id,
          name: `${lead.contact.firstName} ${lead.contact.lastName ?? ''}`.trim(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error enrolling lead on campaign:', error);
    return NextResponse.json(
      { error: 'Failed to enroll lead' },
      { status: 500 }
    );
  }
}
