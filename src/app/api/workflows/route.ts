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
    const { tenantId: requestedTenant, prompt } = parsed;

    if (!prompt) {
      return NextResponse.json(
        { error: "prompt is required" },
        { status: 400 }
      );
    }

    // SECURITY: the tenant comes from the verified session, never from the body.
    // This endpoint used to create a workflow under whatever tenantId the caller
    // supplied, which let any authenticated user write into another brokerage.
    // `tenantForRequest` also 403s if the client names a different tenant, so a
    // confused or probing caller gets a loud refusal rather than someone else's data.
    const auth = await tenantForRequest(requestedTenant);
    if (auth.error) {
      return NextResponse.json(
        { error: auth.error === 'forbidden' ? 'tenantId does not match your session' : 'Unauthorized' },
        { status: tenantErrorStatus(auth.error) }
      );
    }
    const tenantId = auth.tenantId;

    // Simulate LLM NLP parsing of the prompt into workflow logic
    // In a real scenario, this would route through HyperNexus to OpenAI/Gemini/etc.
    const mockParsedWorkflow = {
      name: `Automated Workflow from: "${prompt.substring(0, 30)}..."`,
      description: `Generated based on user intent: ${prompt}`,
      triggerType: "INCOMING_SMS",
      actionType: "UPDATE_STAGE",
      actionConfig: { stage: "Hot" },
    };

    // Save the parsed workflow to the database
    const workflow = await prisma.workflow.create({
      data: {
        tenantId,
        name: mockParsedWorkflow.name,
        description: mockParsedWorkflow.description,
        triggers: {
          create: {
            type: mockParsedWorkflow.triggerType,
          },
        },
        actions: {
          create: {
            type: mockParsedWorkflow.actionType,
            config: mockParsedWorkflow.actionConfig,
          },
        },
      },
      include: {
        triggers: true,
        actions: true,
      },
    });

    return NextResponse.json({ success: true, workflow });
  } catch (error) {
    console.error("Failed to parse workflow:", error);
    return NextResponse.json(
      { error: "Failed to generate workflow from prompt" },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    // SECURITY: was `searchParams.get("tenantId")` — a textbook cross-tenant IDOR.
    // Any logged-in caller could list another brokerage's workflows by editing the
    // query string. Tenant now comes from the session only.
    const auth = await tenantForRequest(searchParams.get("tenantId"));
    if (auth.error) {
      return NextResponse.json(
        { error: auth.error === 'forbidden' ? 'tenantId does not match your session' : 'Unauthorized' },
        { status: tenantErrorStatus(auth.error) }
      );
    }
    const tenantId = auth.tenantId;

    const workflows = await prisma.workflow.findMany({
      where: { tenantId },
      include: { triggers: true, actions: true },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, workflows });
  } catch (error) {
    console.error("Failed to fetch workflows:", error);
    return NextResponse.json({ error: "Failed to fetch workflows" }, { status: 500 });
  }
}
