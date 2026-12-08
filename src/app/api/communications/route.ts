import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { requireBrokerageSession } from '@/lib/auth/session-guard';
import { sessionTenantId } from '@/lib/auth/tenant';
import { triggerWorkflows } from '@/lib/hypernexus/workflows';

/**
 * Record an inbound communication (e.g., a lead replied via SMS/email).
 * This fires HyperNexus "communication_received" workflows.
 *
 * Example: a lead replies "Yes" → workflow updates their stage to Hot.
 */
export async function POST(request: NextRequest) {
  const auth = await requireBrokerageSession();

  if (auth instanceof NextResponse) return auth;

  const session = auth.session; // narrowed: brokerageId is a non-empty string

  try {
    let __body;
    try {
      __body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const { contactId, channel, body, subject } = __body;

    if (!contactId || !body) {
      return NextResponse.json(
        { error: 'contactId and body are required' },
        { status: 400 }
      );
    }

    // Contact is tenant-scoped (brokerageId left the schema) — resolve the
    // session's tenant through its brokerage and scope by that.
    // Tenant comes from the shared resolver (session -> brokerage -> tenant) and
    // fails CLOSED. The old inline lookup fell back to '' on failure, which either
    // matched orphaned rows or silently created them. See src/lib/auth/tenant.ts.
    const tenantId = await sessionTenantId();
    if (!tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const contact = await prisma.contact.findFirst({
      where: { id: contactId, tenantId: tenantId },
      include: { leads: true }, // Contact -> Lead is one-to-many since the split
    });

    if (!contact) {
      return NextResponse.json({ error: 'Contact not found' }, { status: 404 });
    }

    const communication = await prisma.communication.create({
      data: {
        contactId,
        direction: 'inbound',
        channel: channel || 'sms',
        subject: subject || null,
        body,
        status: 'received',
      },
    });

    // Trigger HyperNexus workflows
    const workflowResult = await triggerWorkflows({
      event: 'communication_received',
      brokerageId: session.brokerageId,
      contactId,
      leadId: contact.leads?.[0]?.id,
      data: { body, channel: channel || 'sms' },
    });

    return NextResponse.json(
      { communication, workflows: workflowResult },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error recording communication:', error);
    return NextResponse.json(
      { error: 'Failed to record communication' },
      { status: 500 }
    );
  }
}
