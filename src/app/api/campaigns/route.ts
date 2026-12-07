import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { getSession } from '@/lib/auth/jwt';
import { sessionTenantId } from '@/lib/auth/tenant';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // BUGFIX: this used to be `where: { tenantId: session.brokerageId }`, which
  // compares a Tenant.id column against a Brokerage.id value — different id
  // spaces, so the query matched nothing and campaigns silently showed as empty.
  // The tenant must be resolved through the brokerage (see lib/auth/tenant.ts).
  const tenantId = await sessionTenantId();
  if (!tenantId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const campaigns = await prisma.campaign.findMany({
      where: { tenantId },
      include: {
        steps: { orderBy: { orderIndex: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ campaigns });
  } catch (error) {
    console.error('Error fetching campaigns:', error);
    return NextResponse.json(
      { error: 'Failed to fetch campaigns' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Same wrong-id-space bug as GET: the created campaign was written with the
  // brokerage id in a tenant column, so it was invisible to every later query.
  const tenantId = await sessionTenantId();
  if (!tenantId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const { name, status, steps } = body;

    if (!name) {
      return NextResponse.json(
        { error: 'Campaign name is required' },
        { status: 400 }
      );
    }

    const campaign = await prisma.campaign.create({
      data: {
        name,
        status: status || 'DRAFT',
        tenantId,
        steps: {
          create: (steps || []).map(
            (s: {
              type: string;
              content?: string;
              delayHours: number;
            }, i: number) => ({
              type: s.type || 'EMAIL',
              content: s.content || null,
              delayHours: s.delayHours || 0,
              orderIndex: i,
            })
          ),
        },
      },
      include: { steps: { orderBy: { orderIndex: 'asc' } } },
    });

    return NextResponse.json({ campaign }, { status: 201 });
  } catch (error) {
    console.error('Error creating campaign:', error);
    return NextResponse.json(
      { error: 'Failed to create campaign' },
      { status: 500 }
    );
  }
}
