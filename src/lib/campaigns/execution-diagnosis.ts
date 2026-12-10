/**
 * "Why did nothing happen?" — plain-language diagnosis for a campaign's
 * execution logs.
 *
 * This is the GoHighLevel-style accountability surface (parity gap A4). The
 * scheduler already writes honest per-step outcomes into `CampaignExecutionLog`;
 * what was missing is a single answer an agent can read when they open a
 * campaign and see silence. Each reason names the *cause* and the *fix*, never
 * just a status code.
 */

export type ExecutionStatus = "queued" | "processing" | "completed" | "failed";

export interface ExecutionSummary {
  total: number;
  queued: number;
  processing: number;
  completed: number;
  failed: number;
  enrolledLeads: number;
}

export interface DiagnosisReason {
  /** Stable machine code; the UI may key icons off this. */
  code:
    | "CAMPAIGN_NOT_ACTIVE"
    | "NO_STEPS"
    | "NO_ENROLLMENTS"
    | "WAITING_SCHEDULER"
    | "RECENT_FAILURES"
    | "DELIVERY_MOCK"
    | "ALL_CLEAR";
  severity: "blocker" | "warning" | "info" | "ok";
  message: string;
  /** What the operator should do next, when there is a next step. */
  remedy?: string;
}

export interface DiagnosisInput {
  campaignStatus: string;
  stepCount: number;
  summary: ExecutionSummary;
  /** True when email/SMS would go to the console fallback rather than a provider. */
  deliveryIsMock: boolean;
}

/**
 * Build the ordered list of reasons a campaign is (or is not) moving.
 * Order is severity-first so the UI can show the top blocker without filtering.
 */
export function diagnoseCampaignExecution(input: DiagnosisInput): DiagnosisReason[] {
  const reasons: DiagnosisReason[] = [];
  const { campaignStatus, stepCount, summary, deliveryIsMock } = input;
  const active = campaignStatus === "ACTIVE";

  if (!active) {
    reasons.push({
      code: "CAMPAIGN_NOT_ACTIVE",
      severity: "blocker",
      message:
        `Campaign is ${campaignStatus}. The hourly scheduler only drains campaigns with status ACTIVE — ` +
        `queued steps stay parked until this campaign is activated.`,
      remedy: "Activate the campaign to start draining its queue.",
    });
  }

  if (stepCount === 0) {
    reasons.push({
      code: "NO_STEPS",
      severity: "blocker",
      message: "This campaign has no steps defined, so there is nothing to execute.",
      remedy: "Add at least one EMAIL, SMS, or TASK step.",
    });
  }

  if (summary.total === 0) {
    reasons.push({
      code: "NO_ENROLLMENTS",
      severity: "blocker",
      message:
        "No leads are enrolled in this campaign yet — the scheduler only works through " +
        "enqueued execution log rows, and none exist.",
      remedy: "Enroll a lead (POST /api/campaigns/:id/enroll) or start the campaign from a workflow.",
    });
  } else if (summary.queued > 0 && active) {
    reasons.push({
      code: "WAITING_SCHEDULER",
      severity: "info",
      message: `${summary.queued} step(s) are queued and waiting for the next hourly scheduler tick.`,
    });
  }

  if (summary.failed > 0) {
    reasons.push({
      code: "RECENT_FAILURES",
      severity: "warning",
      message: `${summary.failed} step(s) failed. Each row below carries the reason written at execution time.`,
      remedy: "Open the failed rows and fix the cause (missing email/phone, unknown step type, provider error).",
    });
  }

  if (deliveryIsMock && (summary.completed > 0 || summary.queued > 0 || stepCount > 0)) {
    reasons.push({
      code: "DELIVERY_MOCK",
      severity: "warning",
      message:
        "Email/SMS delivery is running in console-mock mode (RESEND_API_KEY / TWILIO_* are not set). " +
        "Messages are logged and marked sent, but no real message leaves this machine.",
      remedy: "Add provider credentials to .env to switch to live delivery.",
    });
  }

  if (reasons.length === 0) {
    reasons.push({
      code: "ALL_CLEAR",
      severity: "ok",
      message: `All ${summary.completed} enrolled step(s) completed with no blockers.`,
    });
  }

  return reasons;
}

/** True when the configured email/SMS transport will fall back to console. */
export function deliveryIsMock(
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): boolean {
  const emailLive = Boolean(env.RESEND_API_KEY || (env.SMTP_HOST && env.SMTP_USER));
  const smsLive = Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER);
  return !emailLive || !smsLive;
}
