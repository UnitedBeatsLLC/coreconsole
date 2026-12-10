import { NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { getSession } from '@/lib/auth/jwt';
import { sessionTenantId } from '@/lib/auth/tenant';

/**
 * GET /api/leads — tenant-scoped lead list (id + contact summary).
 *
 * Exists so campaign enrollment can offer a real picker instead of asking the
 * operator to paste a UUID. Scoped through session -> brokerage -> tenant, same
 * chain as /api/contacts. Lead has no tenantId column — it hangs off Contact.
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const tenantId = await sessionTenantId();
  if (!tenantId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const leads = await prisma.lead.findMany({
      where: { contact: { tenantId } },
      orderBy: { createdAt: 'desc' },
      take: 200,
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
    });

    return NextResponse.json({
      leads: leads.map((l) => ({
        id: l.id,
        status: l.status,
        score: l.score,
        contact: l.contact,
        label: `${l.contact.firstName} ${l.contact.lastName ?? ''}`.trim() || l.contact.email || l.id,
      })),
    });
  } catch (error) {
    console.error('Error fetching leads:', error);
    return NextResponse.json({ error: 'Failed to fetch leads' }, { status: 500 });
  }
}
