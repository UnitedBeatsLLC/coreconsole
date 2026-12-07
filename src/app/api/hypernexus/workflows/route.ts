import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { getSession } from '@/lib/auth/jwt';
import { sessionTenantId } from '@/lib/auth/tenant';
import { triggerWorkflows, TRIGGER_EVENTS } from '@/lib/hypernexus/workflows';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // BUGFIX: `where: { tenantId: session.brokerageId }` compared a Tenant.id column
  // against a Brokerage.id value — different id spaces, so this returned nothing and
  // the workflow list looked permanently empty. See src/lib/auth/tenant.ts.
  const tenantId = await sessionTenantId();
  if (!tenantId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const workflows = await prisma.workflow.findMany({
      where: { tenantId },
      include: { triggers: true, actions: true },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      workflows: workflows.map((w) => ({
        ...w,
        triggers: w.triggers,
        actions: w.actions,
      })),
      triggerEvents: TRIGGER_EVENTS,
    });
  } catch (error) {
    console.error('Error fetching workflows:', error);
    return NextResponse.json(
      { error: 'Failed to fetch workflows' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const { name, description, triggerEvent, triggerCondition, actions, status } = body;

    if (!name || !triggerEvent || !actions) {
      return NextResponse.json(
        { error: 'Name, triggerEvent, and actions are required' },
        { status: 400 }
      );
    }

    // Wire format stays {triggerEvent, triggerCondition, actions[]} for the
    // frontend; storage uses the split relations — WorkflowTrigger.config holds
    // the condition JSON, WorkflowAction rows hold the flat action fields
    // ({type, ...fields} on the wire -> {type, config: fields} in the rows).
    // Fail closed rather than writing a workflow under an empty tenant string
    // (the old `b?.tenantId ?? ''` silently created orphans no query could find).
    const tenantId = await sessionTenantId();
    if (!tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const workflow = await prisma.workflow.create({
      data: {
        tenantId,
        name,
        description: description || null,
        isActive: status ? status === 'active' : true,
        triggers: {
          create: [{ type: triggerEvent, config: triggerCondition ?? undefined }],
        },
        actions: {
          create: (actions || []).map(
            (a: { type: string } & Record<string, unknown>) => {
              const { type, ...config } = a;
              return { type, config };
            }
          ),
        },
      },
      include: { triggers: true, actions: true },
    });

    return NextResponse.json(
      {
        workflow: {
          ...workflow,
          triggerEvent: workflow.triggers[0]?.type ?? triggerEvent,
          triggerCondition: workflow.triggers[0]?.config ?? null,
          actions: workflow.actions.map((a) => ({
            type: a.type,
            ...((a.config as Record<string, unknown>) || {}),
          })),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating workflow:', error);
    return NextResponse.json(
      { error: 'Failed to create workflow' },
      { status: 500 }
    );
  }
}

/**
 * Test a workflow against a sample payload (without persisting side effects).
 */
export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { workflow } = await request.json();
    // Only test with provided actions/condition — never persist
    const result = await triggerWorkflows({
      event: workflow.triggerEvent,
      brokerageId: session.brokerageId!,
      contactId: workflow.contactId,
      leadId: workflow.leadId,
      data: workflow.data || {},
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error('Error testing workflow:', error);
    return NextResponse.json(
      { error: 'Failed to test workflow' },
      { status: 500 }
    );
  }
}
