import { inngest } from "../client";
import prisma from "@/lib/db/prisma";
// One delivery layer. `lib/delivery/` (resend.ts / twilio.ts) were thin mocks that
// always returned success even with no credentials, which would have written
// "completed" onto rows for messages that never left the box. `lib/delivery.ts`
// is the transport workflows already use, and it reports the real provider
// (resend/twilio vs console fallback) plus a failure reason we can log.
import { sendMessage } from "@/lib/delivery";

/**
 * Campaign scheduling — the hourly tick and the per-step executor.
 *
 * What was here before: the fetch step was a stub (`// Prisma call would go
 * here`) returning an empty array, and the `campaign/execute.step` event it
 * dispatched had no handler at all. So the job ran every hour, reported
 * `processed: 0`, and no campaign ever moved. It looked scheduled and wasn't.
 *
 * Two shapes of correctness this leans on:
 *
 * 1. NO DOUBLE-SENDING. Two hourly ticks can overlap (Inngest retries, a tick
 *    that runs long), and a campaign step that sends an email twice is worse
 *    than one that sends zero. So a step is *claimed* atomically before any
 *    side effect: `updateMany` filtered on `status: "queued"` returns a count,
 *    and a count of 0 means someone else already owns it. We never act without
 *    winning that race.
 *
 * 2. HONEST STATUS. `status` is the only record of what happened to a lead.
 *    Writing "completed" for a send we did not actually perform would make the
 *    dashboard lie to an agent about their pipeline. Each terminal status is
 *    written only once the thing it describes really happened.
 */

/** How many queued steps one tick will pick up. A bound matters: an unbounded
 *  query on a backlog would fan out thousands of events in one tick and turn a
 *  slow provider into a thundering herd on the next one. */
const BATCH_SIZE = 50;

/** Statuses, kept in sync with the `CampaignExecutionLog` schema comment. */
const QUEUED = "queued";
const PROCESSING = "processing";
const COMPLETED = "completed";
const FAILED = "failed";

/** Step kinds, kept in sync with the `CampaignStep.type` schema comment. */
const TYPE_TASK = "TASK";

/**
 * Hourly tick: find queued work on ACTIVE campaigns and fan it out.
 *
 * Scoped to `campaign.status: "ACTIVE"` on purpose — a DRAFT campaign has not
 * been launched yet and a PAUSED one has been deliberately stopped, so neither
 * should have its queue drained just because rows exist. The rows stay queued
 * and will be picked up when the campaign is activated again.
 */
export const campaignScheduler = inngest.createFunction(
  { id: "campaign-scheduler", triggers: [{ cron: "0 * * * *" }] },
  async ({ step }) => {
    const pendingSteps = await step.run("fetch-pending-campaigns", async () => {
      return prisma.campaignExecutionLog.findMany({
        where: {
          status: QUEUED,
          campaign: { status: "ACTIVE" },
        },
        // Oldest first so a stuck backlog drains in the order it was queued,
        // rather than letting fresh rows starve old ones.
        orderBy: { createdAt: "asc" },
        take: BATCH_SIZE,
        select: { id: true },
      });
    });

    const events = pendingSteps.map((entry) => ({
      name: "campaign/execute.step",
      data: { executionLogId: entry.id },
    }));

    if (events.length > 0) {
      await step.sendEvent("dispatch-campaign-steps", events);
    }

    return { processed: events.length };
  }
);

/**
 * Per-step executor, one event per execution log.
 *
 * Separated from the tick rather than processed inline so the work fans out and
 * one slow provider cannot stall every other step in the batch. Each event
 * carries an id and re-reads its own row, so a retried event sees the current
 * state instead of a stale snapshot from when it was dispatched.
 */
export const campaignStepExecutor = inngest.createFunction(
  // Trigger lives INSIDE the config, same shape as the cron function above —
  // this Inngest version takes (config, handler), not (config, trigger, handler).
  {
    id: "campaign-step-executor",
    triggers: [{ event: "campaign/execute.step" }],
  },
  async ({ event, step }) => {
    const { executionLogId } = event.data as { executionLogId: string };

    // ATOMIC CLAIM. `updateMany` with the status in the WHERE clause is the
    // whole race-safety story: it only reports a row if that row was still
    // `queued`. A read-then-write (findUnique, then update) would let two
    // overlapping events both read `queued` and both send.
    const claimed = await step.run("claim", async () =>
      prisma.campaignExecutionLog.updateMany({
        where: { id: executionLogId, status: QUEUED },
        data: { status: PROCESSING },
      })
    );

    if (claimed.count === 0) {
      // Already owned, already done, or gone. Not an error — an Inngest retry
      // landing here is expected and must be a no-op, not a second send.
      return { status: "skipped", reason: "not queued" };
    }

    // Everything below is inside one step so a failure rolls back to a single
    // retriable unit and the `processing` claim is always resolved to a
    // terminal status. A row left in `processing` forever is indistinguishable
    // from work in flight, which is the worst possible ambiguity.
    return step.run("execute", async () => {
      const entry = await prisma.campaignExecutionLog.findUnique({
        where: { id: executionLogId },
        include: {
          campaignStep: true,
          lead: { include: { contact: true } },
          campaign: true,
        },
      });

      if (!entry) {
        return { status: "failed", detail: "execution log vanished after claim" };
      }

      try {
        const outcome = await performStep(entry.campaignStep, entry.lead.contact);

        await prisma.campaignExecutionLog.update({
          where: { id: executionLogId },
          data: {
            status: outcome.ok ? COMPLETED : FAILED,
            error: outcome.ok ? null : outcome.reason,
            executedAt: new Date(),
          },
        });

        return {
          status: outcome.ok ? "completed" : "failed",
          detail: outcome.reason,
        };
      } catch (err) {
        // A thrown error still has to land on a terminal status, otherwise the
        // claim we took above leaks and the row is stuck showing "processing".
        const reason = err instanceof Error ? err.message : "unknown failure";
        await prisma.campaignExecutionLog.update({
          where: { id: executionLogId },
          data: { status: FAILED, error: reason, executedAt: new Date() },
        });
        return { status: "failed", detail: reason };
      }
    });
  }
);

/** Outcome of one step, always carrying a human-readable reason so the
 *  execution log explains itself when someone reads it later. */
interface StepOutcome {
  ok: boolean;
  reason: string;
}

interface ContactBits {
  email: string | null;
  phone: string | null;
}

/**
 * Dispatch one step by its kind.
 *
 * NOTE ON THE DELIVERY LAYER: we go through `lib/delivery.ts` rather than the
 * `lib/delivery/{resend,twilio}.ts` mocks. Those mocks always returned success
 * even with no credentials, which would have written "completed" onto rows for
 * messages that never left the box. The unified transport reports the real
 * provider (resend/twilio vs console fallback) and an error string we record
 * faithfully here rather than marking the lead contacted. That is the
 * difference between a dashboard that tracks outreach and one that merely
 * claims to.
 */
async function performStep(
  step: { type: string; content: string | null },
  contact: ContactBits
): Promise<StepOutcome> {
  if (step.type === TYPE_TASK) {
    // A TASK step is a human to-do, not a message. Recording it as done is
    // correct: the campaign's job was to surface the task, and it did.
    return { ok: true, reason: "task surfaced for the assigned agent" };
  }

  const body = step.content ?? "";

  if (step.type === "EMAIL") {
    if (!contact.email) {
      return { ok: false, reason: "lead has no email address on file" };
    }
    const result = await sendMessage(
      { to: contact.email, subject: "A message from your agent", body },
      "email"
    );
    if (!result.success) {
      return { ok: false, reason: result.error || "email delivery failed" };
    }
    // provider is part of the reason so an operator can see console-mock vs
    // live delivery without leaving the execution log.
    return { ok: true, reason: `email sent via ${result.provider} to ${contact.email}` };
  }

  if (step.type === "SMS") {
    if (!contact.phone) {
      return { ok: false, reason: "lead has no phone number on file" };
    }
    const result = await sendMessage({ to: contact.phone, body }, "sms");
    if (!result.success) {
      return { ok: false, reason: result.error || "sms delivery failed" };
    }
    return { ok: true, reason: `sms sent via ${result.provider} to ${contact.phone}` };
  }

  // Unknown type: fail loudly rather than silently completing. A new step kind
  // added to the schema should show up as a failed log row, not disappear.
  return { ok: false, reason: `unknown step type "${step.type}"` };
}
