'use client';

import { useCallback, useEffect, useState } from 'react';
import ApprovalQueue from '@/components/ApprovalQueue';

/**
 * Container for the presentational `ApprovalQueue`.
 *
 * The panel takes `items`, `onApprove`, `onReject` and does no I/O. This adapter owns
 * fetching and the mutation round trip so the buttons actually do something.
 *
 * THE STATE MACHINE MATTERS HERE: the server only allows `pending -> approved|rejected`
 * (see `src/app/api/approvals/route.ts`) and answers 409 for anything already decided.
 * We optimistically remove the row on click because the decision is final — but if the
 * server rejects the transition we put it back and say why, rather than leaving the UI
 * claiming a decision that did not stick. A queue that silently drops a failed approval
 * is worse than one that shows an error.
 */
interface ApprovalItem {
  id: string;
  actionType: string;
  payload: string;
}

export default function ApprovalQueueAdapter() {
  const [items, setItems] = useState<ApprovalItem[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  // Tracks ids in flight so a double-click cannot fire two PATCHes for the same row.
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch('/aicrm/api/approvals', { cache: 'no-store' });
        if (!res.ok) throw new Error(`Approval request failed (${res.status})`);
        const data = (await res.json()) as { items: ApprovalItem[] };
        if (cancelled) return;
        setItems(data.items ?? []);
        setState('ready');
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Failed to load the approval queue');
        setState('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const decide = useCallback(
    async (id: string, status: 'approved' | 'rejected') => {
      if (pendingIds.has(id)) return; // guard against double-submit
      setPendingIds((prev) => new Set(prev).add(id));

      // Optimistic removal: the decision is terminal, so the row leaves the queue.
      let removed: ApprovalItem | undefined;
      setItems((prev) => {
        removed = prev.find((i) => i.id === id);
        return prev.filter((i) => i.id !== id);
      });

      try {
        const res = await fetch('/aicrm/api/approvals', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, status }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? `Request failed (${res.status})`);
        }
      } catch (e) {
        // Roll the row back so the user can see the decision did not land.
        if (removed) setItems((prev) => [removed as ApprovalItem, ...prev]);
        setError(e instanceof Error ? e.message : 'Could not save that decision');
      } finally {
        setPendingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    },
    [pendingIds],
  );

  const onApprove = useCallback((id: string) => void decide(id, 'approved'), [decide]);
  const onReject = useCallback((id: string) => void decide(id, 'rejected'), [decide]);

  if (state === 'loading') {
    return <div className="p-4 text-sm text-gray-500">Loading approval queue…</div>;
  }

  if (state === 'error') {
    return (
      <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="font-medium">Could not load the approval queue.</p>
        <p className="mt-1">{error}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-3 rounded-md bg-red-600 px-3 py-1.5 text-white hover:bg-red-700"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* A failed decision shows here without discarding the rest of the queue. */}
      {error ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {error}
        </div>
      ) : null}
      <ApprovalQueue items={items} onApprove={onApprove} onReject={onReject} />
    </div>
  );
}
