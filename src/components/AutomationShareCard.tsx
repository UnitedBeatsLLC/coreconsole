'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * kvCORE-style "how much of your business is automated" card.
 *
 * Rendered as a single at-a-glance metric with the two buckets spelled out, so
 * the number is auditable at a glance instead of a black-box percentage. The
 * computation is server-side and unit-tested (`automation-share.ts`); this
 * component only fetches and renders it.
 */

type AutomationSharePayload = {
  share: number | null;
  percent: number | null;
  automatedCompleted: number;
  manualCompleted: number;
  totalCompleted: number;
  automatedQueued: number;
  automatedFailed: number;
  windowDays: number;
};

type Props = {
  /**
   * Present so the card satisfies DashboardShell's `PanelProps`. The API derives
   * tenant from the session (never from the client), so this is unused on purpose.
   */
  tenantId?: string;
  /** Optional override for the completion window, in days. Default 30. */
  days?: number;
};

export default function AutomationShareCard({ days = 30 }: Props) {
  const [data, setData] = useState<AutomationSharePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/insights/automation?days=${days}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData((await res.json()) as AutomationSharePayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section
      className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
      aria-labelledby="automation-share-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="automation-share-heading" className="text-lg font-semibold text-gray-900">
            How much of your business is automated
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Share of completed work in the last {data?.windowDays ?? days} days that the
            campaign scheduler finished without a human click.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          title="Reload automation share"
          className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {error && (
        <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load automation share: {error}
        </p>
      )}

      {!error && loading && !data && (
        <p className="mt-6 text-sm text-gray-500" aria-live="polite">
          Computing…
        </p>
      )}

      {!error && data && data.percent === null && (
        <div className="mt-6 rounded-md border border-dashed border-gray-300 px-4 py-6 text-sm text-gray-600">
          <p className="font-medium text-gray-900">No completed work yet</p>
          <p className="mt-1">
            Enroll a lead on a campaign (automation) or mark a task complete (manual) and
            this share will appear. It is <strong>not</strong> measured as 0% — there is
            simply nothing in the window to divide.
          </p>
          <p className="mt-2 text-xs text-gray-500">
            Pipeline right now: {data.automatedQueued} queued · {data.automatedFailed} failed.
          </p>
        </div>
      )}

      {!error && data && data.percent !== null && (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-6">
            <div>
              <div
                className="text-5xl font-bold tracking-tight text-indigo-700"
                title={`${data.automatedCompleted} automated of ${data.totalCompleted} completed`}
              >
                {data.percent}%
              </div>
              <div className="mt-1 text-sm text-gray-600">of completed work was automated</div>
            </div>
            <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
              <div>
                <dt className="text-gray-500">Automated</dt>
                <dd className="font-medium text-gray-900">{data.automatedCompleted}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Manual</dt>
                <dd className="font-medium text-gray-900">{data.manualCompleted}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Queued</dt>
                <dd className="font-medium text-gray-900">{data.automatedQueued}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Failed</dt>
                <dd className="font-medium text-gray-900">{data.automatedFailed}</dd>
              </div>
            </dl>
          </div>

          {/* Simple proportion bar — width is the same number shown above. */}
          <div
            className="mt-5 h-2 w-full overflow-hidden rounded-full bg-gray-200"
            role="img"
            aria-label={`Automation share ${data.percent} percent`}
          >
            <div
              className="h-full rounded-full bg-indigo-600 transition-all"
              style={{ width: `${data.percent}%` }}
            />
          </div>
        </>
      )}
    </section>
  );
}
