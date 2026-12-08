import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db/prisma';
import { triggerBackgroundEnrichment } from '@/lib/agents/enrichment';
// sessionTenantId comes from lib/auth/tenant.ts — the canonical implementation.
// This file previously carried a private byte-equivalent copy; two copies of a
// tenant-resolution routine is exactly how one of them drifts and reintroduces the
// cross-tenant read this helper exists to prevent.
import { sessionTenantId } from '@/lib/auth/tenant';

// Tenant scoping comes from the authenticated session (resolved through the
// session's brokerage -> tenant, same chain the HyperNexus engine uses). This
// replaces the old MOCK_TENANT_ID constant: the mock gave every caller the same
// zero-GUID tenant, so the UI and the NL engine disagreed on the same data
// ("5 contacts" in a command vs 10 rows on screen — caught rehearsing the Dec-4
// demo). Real isolation means the query tenant IS the session tenant.

export async function GET(request: NextRequest) {
    try {
        const tenantId = await sessionTenantId();
        if (!tenantId) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const url = new URL(request.url);
        const stageFilter = url.searchParams.get('stage');
        const tagFilter = url.searchParams.get('tag');

        // Smart Filter Segment Logic
        const queryOptions: import("@prisma/client").Prisma.ContactFindManyArgs = {
            where: {
                tenantId // Strict data isolation: the session's tenant only
            },
            include: {
                tags: {
                    include: {
                        tag: true
                    }
                },
                mlsData: true
            },
            orderBy: {
                createdAt: 'desc'
            }
        };

        if (stageFilter) {
            queryOptions.where = { ...queryOptions.where, stage: stageFilter };
        }

        if (tagFilter) {
            queryOptions.where = {
                ...queryOptions.where,
                tags: {
                    some: {
                        tag: {
                            name: tagFilter
                        }
                    }
                }
            };
        }

        const contacts = await prisma.contact.findMany(queryOptions);

        return NextResponse.json({ contacts });
    } catch (error) {
        console.error('Error fetching contacts:', error);
        return NextResponse.json({ error: 'Failed to fetch contacts' }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
        const { firstName, lastName, email, phone, source, initialTags } = body;

        if (!firstName) {
            return NextResponse.json({ error: 'First name is required' }, { status: 400 });
        }

        // Tenant comes from the authenticated session (see sessionTenantId).
        // The old code upserted a hardcoded mock tenant here — every caller
        // shared one zero-GUID tenant, which is the opposite of isolation.
        const tenantId = await sessionTenantId();
        if (!tenantId) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // Prepare the tag connections if any exist
        let tagConnections = {};

        if (initialTags && Array.isArray(initialTags) && initialTags.length > 0) {
            tagConnections = {
                create: initialTags.map(tagName => ({
                    tag: {
                        connectOrCreate: {
                            where: {
                                tenantId_name: {
                                    tenantId,
                                    name: tagName
                                }
                            },
                            create: {
                                tenantId,
                                name: tagName,
                                color: '#3B82F6' // Default blue
                            }
                        }
                    }
                }))
            };
        }

        const newContact = await prisma.contact.create({
            data: {
                tenantId, // the session's tenant — strict isolation
                firstName,
                lastName,
                email,
                phone,
                source,
                tags: tagConnections
            },
            include: {
                tags: {
                    include: { tag: true }
                }
            }
        });

        // Trigger the background enrichment agent
        triggerBackgroundEnrichment(newContact.id, newContact.email);

        return NextResponse.json({ success: true, contact: newContact }, { status: 201 });

    } catch (error) {
        console.error('Error creating contact:', error);
        return NextResponse.json({ error: 'Failed to create contact' }, { status: 500 });
    }
}
