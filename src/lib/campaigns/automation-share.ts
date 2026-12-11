/**
 * kvCORE-style "how much of your business is automated" share.
 *
 * WHY THIS DEFINITION (and not a looser one): every bucket here is a row the
 * product actually writes, with an unambiguous author. Guessing "automated vs
 * manual" from `Activity.type` or `Communication.channel` would invent a split
 * the schema does not record — those models have no `source` field — so the
 * number would look precise and be fiction.
 *
 *   Automated  = CampaignExecutionLog rows the scheduler completed.
 *                The hourly tick is the only writer. A human never completes
 *                one of these rows by hand.
 *   Manual     = Task rows a human marked completed. Campaign TASK steps do NOT
 *                land here (they only write a CampaignExecutionLog row — see
 *                `performStep` in the scheduler), so there is no double-count.
 *
 * Share is `automated / (automated + manual)` over a window. Both sides are
 * "completed work", so the ratio answers the question kvCORE's card answers:
 * of the work that actually got finished, how much did the machine do?
 *
 * `null` (not 0) when there is no completed work yet — "0% automated" would
 * claim a measurement that does not exist.
 */

export interface AutomationShareInput {
  /** CampaignExecutionLog with status `completed` inside the window. */
  automatedCompleted: number;
  /** Task with status `completed` inside the window. */
  manualCompleted: number;
  /** Optional pipeline context for the card, not part of the ratio. */
  automatedQueued?: number;
  automatedFailed?: number;
}

export interface AutomationShare {
  /** Fraction in [0, 1], or null when the denominator is zero. */
  share: number | null;
  /** Integer percent 0–100 for display, or null when share is null. */
  percent: number | null;
  automatedCompleted: number;
  manualCompleted: number;
  totalCompleted: number;
  automatedQueued: number;
  automatedFailed: number;
}

export function computeAutomationShare(input: AutomationShareInput): AutomationShare {
  const automatedCompleted = Math.max(0, Math.trunc(input.automatedCompleted));
  const manualCompleted = Math.max(0, Math.trunc(input.manualCompleted));
  const automatedQueued = Math.max(0, Math.trunc(input.automatedQueued ?? 0));
  const automatedFailed = Math.max(0, Math.trunc(input.automatedFailed ?? 0));
  const totalCompleted = automatedCompleted + manualCompleted;

  if (totalCompleted === 0) {
    return {
      share: null,
      percent: null,
      automatedCompleted,
      manualCompleted,
      totalCompleted,
      automatedQueued,
      automatedFailed,
    };
  }

  const share = automatedCompleted / totalCompleted;
  return {
    share,
    // Round half-up via +eps on a 0–100 scale so 1/3 shows as 33, not 32.
    percent: Math.round(share * 100),
    automatedCompleted,
    manualCompleted,
    totalCompleted,
    automatedQueued,
    automatedFailed,
  };
}
