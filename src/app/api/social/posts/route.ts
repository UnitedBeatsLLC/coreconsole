import { NextResponse } from "next/server";
import { generateAgenticContent } from "@/lib/agents/contentCreator";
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
    const { tenantId: requestedTenant, topic, platforms } = parsed;

    if (!topic || !platforms || platforms.length === 0) {
      return NextResponse.json({ error: "topic and platforms are required" }, { status: 400 });
    }

    // SECURITY: this used to generate + file posts against any tenantId supplied in
    // the body (cross-tenant write). Tenant is session-derived now.
    const auth = await tenantForRequest(requestedTenant);
    if (auth.error) {
      return NextResponse.json(
        { error: auth.error === 'forbidden' ? 'tenantId does not match your session' : 'Unauthorized' },
        { status: tenantErrorStatus(auth.error) }
      );
    }
    const tenantId = auth.tenantId;

    // Call the Agentic Content Creator loop
    const content = await generateAgenticContent(topic);

    const posts = [];
    for (const platform of platforms) {
      // Find the account for this platform
      const account = await prisma.socialAccount.findFirst({
        where: { tenantId, platform },
      });

      if (account) {
        // Create the post draft
        const post = await prisma.socialPost.create({
          data: {
            socialAccountId: account.id,
            content: content,
            status: "DRAFT",
          },
        });
        posts.push(post);
      }
    }

    return NextResponse.json({ success: true, posts });
  } catch (error) {
    console.error("Failed to generate content:", error);
    return NextResponse.json({ error: "Failed to generate content" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    // SECURITY: was `searchParams.get("tenantId")` (cross-tenant read of generated
    // posts). Session-derived now.
    const auth = await tenantForRequest(searchParams.get("tenantId"));
    if (auth.error) {
      return NextResponse.json(
        { error: auth.error === 'forbidden' ? 'tenantId does not match your session' : 'Unauthorized' },
        { status: tenantErrorStatus(auth.error) }
      );
    }
    const tenantId = auth.tenantId;

    const posts = await prisma.socialPost.findMany({
      where: {
        socialAccount: {
          tenantId: tenantId
        }
      },
      include: {
        socialAccount: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, posts });
  } catch (error) {
    console.error("Failed to fetch posts:", error);
    return NextResponse.json({ error: "Failed to fetch posts" }, { status: 500 });
  }
}
