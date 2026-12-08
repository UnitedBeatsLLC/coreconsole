import { NextResponse } from "next/server";
import prisma from "@/lib/db/prisma";
import { tenantForRequest, tenantErrorStatus } from "@/lib/auth/tenant";

export async function POST(req: Request) {
  try {
    let parsed;
    try {
      parsed = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const { tenantId: requestedTenant, platform } = parsed;

    if (!platform) {
      return NextResponse.json({ error: "platform is required" }, { status: 400 });
    }

    // SECURITY: this used to create a social account under any tenantId the caller
    // named — a cross-tenant write. The tenant is now derived from the verified
    // session; a mismatched client-supplied tenant is a 403.
    const auth = await tenantForRequest(requestedTenant);
    if (auth.error) {
      return NextResponse.json(
        { error: auth.error === 'forbidden' ? 'tenantId does not match your session' : 'Unauthorized' },
        { status: tenantErrorStatus(auth.error) }
      );
    }
    const tenantId = auth.tenantId;

    // Mock OAuth flow completion - in reality this would validate an authorization code
    const account = await prisma.socialAccount.create({
      data: {
        tenantId,
        platform,
        accessToken: "mock_access_token_123", // Encrypt in production
        profileName: `Agent ${platform} Page`,
      },
    });

    return NextResponse.json({ success: true, account });
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2002') {
        return NextResponse.json({ error: 'A record with this unique field already exists' }, { status: 409 });
      }
    console.error("OAuth completion failed:", error);
    return NextResponse.json({ error: "Failed to connect social account" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    // SECURITY: was `searchParams.get("tenantId")` (cross-tenant read of connected
    // social accounts). Session-derived now.
    const auth = await tenantForRequest(searchParams.get("tenantId"));
    if (auth.error) {
      return NextResponse.json(
        { error: auth.error === 'forbidden' ? 'tenantId does not match your session' : 'Unauthorized' },
        { status: tenantErrorStatus(auth.error) }
      );
    }
    const tenantId = auth.tenantId;

    const accounts = await prisma.socialAccount.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, accounts });
  } catch (error) {
    console.error("Failed to fetch social accounts:", error);
    return NextResponse.json({ error: "Failed to fetch social accounts" }, { status: 500 });
  }
}
