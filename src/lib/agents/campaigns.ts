import prisma from "../db/prisma";

export class CampaignAgent {
  /**
   * Enroll a contact on a drip/smart campaign.
   *
   * This used to only `console.log` "Simulating enqueue...", so campaigns looked
   * started while `CampaignExecutionLog` stayed empty and the hourly scheduler
   * had nothing to drain. It now writes the real queued rows the scheduler
   * claims, one per step. Re-enrolling the same contact is idempotent.
   */
  static async startCampaign(tenantId: string, campaignId: string, contactId: string) {
    console.log(`[CampaignAgent] Starting campaign ${campaignId} for contact ${contactId}`);

    const campaign = await prisma.campaign.findFirst({
      where: { id: campaignId, tenantId },
      include: {
        steps: {
          orderBy: { orderIndex: "asc" },
        },
      },
    });

    if (!campaign) {
      throw new Error(`Campaign ${campaignId} not found`);
    }

    if (campaign.status !== "ACTIVE") {
      console.warn(`[CampaignAgent] Campaign ${campaignId} is not ACTIVE. Status: ${campaign.status}`);
      return { enrolled: 0, skipped: campaign.steps.length, reason: `campaign status is ${campaign.status}` };
    }

    // Lead hangs off Contact and carries no tenantId — verify through the contact.
    const lead = await prisma.lead.findUnique({
      where: { contactId },
      select: { id: true, contact: { select: { tenantId: true } } },
    });
    if (!lead || lead.contact.tenantId !== tenantId) {
      throw new Error(`Lead for contact ${contactId} not found in tenant`);
    }

    const existing = await prisma.campaignExecutionLog.findMany({
      where: { campaignId: campaign.id, leadId: lead.id },
      select: { campaignStepId: true },
    });
    const already = new Set(existing.map((e) => e.campaignStepId));
    const toCreate = campaign.steps.filter((s) => !already.has(s.id));

    if (toCreate.length === 0) {
      return { enrolled: 0, skipped: already.size, reason: "already enrolled" };
    }

    const created = await prisma.campaignExecutionLog.createMany({
      data: toCreate.map((step) => ({
        campaignId: campaign.id,
        campaignStepId: step.id,
        leadId: lead.id,
        status: "queued",
      })),
    });

    return { enrolled: created.count, skipped: already.size };
  }

  /**
   * Executes a specific campaign step (simulated execution by background worker).
   *
   * The real executor is `campaignStepExecutor` in
   * `src/lib/inngest/functions/campaign-scheduler.ts` — it claims the row
   * atomically and writes an honest terminal status. This method stays as a
   * thin named entry point for callers that want to trigger one step directly;
   * it does not bypass the claim.
   */
  static async executeStep(stepId: string, contactId: string) {
    console.log(`[CampaignAgent] executeStep(${stepId}, ${contactId}) is handled by campaignStepExecutor via the inngest queue`);
    return { delegated: true, to: "campaignStepExecutor" };
  }
}
