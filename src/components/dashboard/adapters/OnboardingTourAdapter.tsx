'use client';

import { useEffect, useState } from 'react';
import OnboardingTour from '@/components/OnboardingTour';
import { OPEN_TOUR_EVENT } from './helpEvents';

/**
 * Container for `OnboardingTour`.
 *
 * WHY AN ADAPTER: the tour takes `open` and `onClose`, so it needs an owner for its
 * visibility. Without one it could never be shown at all.
 *
 * The tour is rendered BOTH inline in its tab (so someone can find and replay it) and
 * on demand from the Help Center or the floating chat. Both paths converge on
 * `aicrm:open-help-tour`, so whichever entry point a user takes, one tour instance
 * responds. Rendering two instances would fight over the same modal state.
 */
export default function OnboardingTourAdapter() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpenTour = () => setOpen(true);
    window.addEventListener(OPEN_TOUR_EVENT, onOpenTour);
    return () => window.removeEventListener(OPEN_TOUR_EVENT, onOpenTour);
  }, []);

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        The tour is a short walkthrough of the workspace. Start it here, or from the
        Help Center — both open the same tour.
      </p>

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
      >
        Start the onboarding tour
      </button>

      <OnboardingTour open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
