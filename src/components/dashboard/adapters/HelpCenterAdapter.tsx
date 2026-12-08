'use client';

import { useCallback, useState } from 'react';
import HelpCenter from '@/components/HelpCenter';

/**
 * Container for `HelpCenter`.
 *
 * WHY AN ADAPTER: the panel takes `onStartTour` and `onOpenChat` callbacks and does no
 * I/O — it is the missing wiring that left it unreachable. Those two entry points are
 * the whole point of a help center (get me a walkthrough / get me a human), so they have
 * to actually do something.
 *
 * CROSS-COMPONENT COUPLING, and how it is kept loose: the floating help chat is a
 * sibling rendered by `DashboardShell`, not a child of this adapter, so there is no
 * natural prop path to it. Rather than thread callbacks up through the tab shell (which
 * would make every panel aware of every other panel), these adapters talk through a
 * namespaced DOM event. The alternative considered was lifting chat state into the shell;
 * rejected because it would force the generic tab renderer to special-case help.
 *
 * Events used (defined in `helpEvents.ts`):
 *   aicrm:open-help-chat   -> ask the floating chat to open
 *   aicrm:open-help-tour   -> ask the onboarding tour to open
 */
import { OPEN_CHAT_EVENT, OPEN_TOUR_EVENT } from './helpEvents';

export default function HelpCenterAdapter() {
  const [localTourOpen, setLocalTourOpen] = useState(false);

  const onStartTour = useCallback(() => {
    setLocalTourOpen(true);
    // Also notify the standalone tour tab so both entry points stay in sync.
    window.dispatchEvent(new CustomEvent(OPEN_TOUR_EVENT));
  }, []);

  const onOpenChat = useCallback(() => {
    window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT));
  }, []);

  return (
    <div className="space-y-4">
      <HelpCenter onStartTour={onStartTour} onOpenChat={onOpenChat} />
      {/* The tour itself is owned by `OnboardingTourAdapter`; this is only a visible
          confirmation that the button did something, in case that tab is far away. */}
      {localTourOpen ? (
        <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
          Onboarding tour started. Open the <strong>Tour</strong> tab to walk through it
          — or dismiss this notice and continue here.
          <button
            type="button"
            onClick={() => setLocalTourOpen(false)}
            className="ml-3 rounded-md bg-blue-600 px-2 py-1 text-white hover:bg-blue-700"
          >
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  );
}
