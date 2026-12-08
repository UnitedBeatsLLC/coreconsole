import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
// requireBrokerageSession (not getSession): every query below filters on
// brokerageId, which is optional on the raw session. An undefined value would make
// Prisma drop the filter and turn `where: { id, brokerageId }` into `where: { id }` —
// a cross-tenant read. The guard's narrowed type makes that unrepresentable.
import { requireBrokerageSession } from '@/lib/auth/session-guard';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireBrokerageSession();
  if (auth instanceof NextResponse) return auth;
  const { brokerageId } = auth.session;

  const { id } = await params;

  try {
    const property = await prisma.property.findUnique({
      where: { id, brokerageId },
      include: {
        listingAgent: {
          select: {
            id: true,
            user: { select: { name: true, email: true } },
          },
        },
        images: { orderBy: { order: 'asc' } },
      },
    });

    if (!property) {
      return NextResponse.json({ error: 'Property not found' }, { status: 404 });
    }

    return NextResponse.json({ property });
  } catch (error) {
    console.error('Error fetching property:', error);
    return NextResponse.json(
      { error: 'Failed to fetch property' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireBrokerageSession();
  if (auth instanceof NextResponse) return auth;
  const { brokerageId } = auth.session;

  const { id } = await params;

  try {
    const existing = await prisma.property.findUnique({
      where: { id, brokerageId },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Property not found' }, { status: 404 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const property = await prisma.property.update({
      where: { id },
      data: body,
      include: { images: true },
    });

    return NextResponse.json({ property });
  } catch (error) {
    console.error('Error updating property:', error);
    return NextResponse.json(
      { error: 'Failed to update property' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireBrokerageSession();
  if (auth instanceof NextResponse) return auth;
  const { brokerageId } = auth.session;

  const { id } = await params;

  try {
    const existing = await prisma.property.findUnique({
      where: { id, brokerageId },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Property not found' }, { status: 404 });
    }

    await prisma.property.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting property:', error);
    return NextResponse.json(
      { error: 'Failed to delete property' },
      { status: 500 }
    );
  }
}
