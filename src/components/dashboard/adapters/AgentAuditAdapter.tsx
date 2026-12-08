'use client';

import { useEffect, useState } from 'react';
import AgentAuditPanel from '@/components/AgentAuditPanel';

/**
 * Container for the presentational `AgentAuditPanel`.
 *
 * WHY AN ADAPTER AT ALL: `AgentAuditPanel({ logs })` is a dumb component by design —
 * it renders whatever it is given. Someone had to own fetching, loading, and the empty
 * state, and nothing did, which is precisely why the panel was unreachable. This is
 * that missing container layer, not a stub.
 *
 * Shape note: `AgentAuditPanel`'s local `AuditLog` interface is `{id, action, reasoning,
 * createdAt}` and the API returns exactly those fields via a `select`, so no mapping is
 * needed. The API is deliberately read-only — see `src/app/api/audit/route.ts`.
 */
interface AuditLog {
  id: string;
  action: string;
  reasoning: string;
  createdAt: string | Date;
}

export default function AgentAuditAdapter() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch('/aicrm/api/audit?limit=50', { cache: 'no-store' });
        if (!res.ok) throw new Error(`Audit request failed (${res.status})`);
        const data = (await res.json()) as { logs: AuditLog[] };
        if (cancelled) return;
        setLogs(data.logs ?? []);
        setState('ready');
      } catch (e) {
        if (cancelled) return;
        // Surfaced, not swallowed: a silent empty list would look like "nothing
        // happened", which is the wrong conclusion to draw from a failed fetch.
        setError(e instanceof Error ? e.message : 'Failed to load audit log');
        setState('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (state === 'loading') {
    return <div className="p-4 text-sm text-gray-500">Loading audit log…</div>;
  }

  if (state === 'error') {
    return (
      <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="font-medium">Could not load the audit log.</p>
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

  return <AgentAuditPanel logs={logs} />;
}
