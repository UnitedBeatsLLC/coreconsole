import { serve } from "inngest/next";
import { inngest } from "../../../lib/inngest/client";
import { agentScraper } from "../../../lib/inngest/functions/agent-scraper";
import {
  campaignScheduler,
  campaignStepExecutor,
} from "../../../lib/inngest/functions/campaign-scheduler";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    agentScraper,
    campaignScheduler,
    // The hourly tick only DISPATCHES `campaign/execute.step` events; this is
    // the handler that actually does the work. Without it registered here the
    // scheduler would fan out events nothing consumes — which is exactly the
    // half-wired state this change closes.
    campaignStepExecutor,
  ],
});
