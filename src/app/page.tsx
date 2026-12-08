import { redirect } from 'next/navigation';
import DashboardShell from '@/components/dashboard/DashboardShell';
import { sessionTenantId } from '@/lib/auth/tenant';

// SECURITY: without this, Next statically prerenders the dashboard root and serves
// it before the middleware auth gate runs. Verified against a running build:
// an unauthenticated GET /aicrm returned 200 with the full 24 KB dashboard shell,
// even with a cache-busting query string, while every other protected route
// (e.g. /contacts) correctly 307'd to /aicrm/login.
//
// ROOT CAUSE (corrected): it is NOT the static Full Route Cache, despite the
// `x-nextjs-cache: HIT` / `x-nextjs-prerender: 1` headers that made it look that way.
// Adding `dynamic = 'force-dynamic'` removed those headers and left the 200 intact.
// The real cause is that Next.js does not dispatch the regex middleware matcher to
// the bare basePath root — `/contacts`, `/dashboard` and even `/nonexistent-page`
// were all guarded while `/aicrm` exactly was not. The durable fix is the literal
// `'/'` entry in `src/middleware.ts`'s matcher; `force-dynamic` is kept here so the
// dashboard reflects live data rather than a cached shell.
export const dynamic = 'force-dynamic';

export default async function Home() {
  // TENANT ISOLATION: this page used to pass `dummyTenantId = "tenant-123"` — a
  // leftover from local MVP testing — into every child component. Those components
  // scope their queries by it, so the shipped dashboard was querying a hardcoded
  // fake tenant. It is now resolved from the verified JWT through
  // session -> brokerageId -> brokerage.tenantId (see src/lib/auth/tenant.ts),
  // which is the same chain the API routes enforce.
  //
  // Structural note: the server resolves it once and passes it down rather than
  // having three client components each call an auth endpoint — one round trip
  // instead of three, and no window where a child renders with a stale tenant.
  const tenantId = await sessionTenantId();

  // Middleware already gates this route, so reaching here without a tenant means the
  // session is valid but has no brokerage (e.g. a partially-registered account).
  // Sending those to login is safer than rendering a dashboard scoped to nothing.
  if (!tenantId) {
    redirect('/aicrm/login');
  }

  return (
    <main className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-6xl mx-auto space-y-8">
        {/*
          ONE UNIFIED DASHBOARD.

          Previously this page mounted five panels inline (ModelManager,
          ContactManager, WorkflowManager, FunnelBuilder, SocialStudio) while 23 more
          components — roughly 3,700 lines of finished UI including Vault, TeamManager,
          CampaignManager, TaskManager, PipelineBoard and PropertyManager — had zero
          imports anywhere and were completely unreachable.

          `DashboardShell` consolidates every panel onto this single page, grouped into
          tabs ranked by value (CRM Core -> Growth -> AI & Automation -> Team & Security ->
          Help). Each tab is code-split and only loads when opened, so unifying the
          surface did not turn first paint into a download of everything.

          `tenantId` is passed down from the verified session above. Panels that scope
          queries by tenant receive it here; the shell forwards it to every tab so no
          panel can accidentally render against a placeholder tenant.
        */}
        <DashboardShell tenantId={tenantId} />
      </div>
    </main>
  );
}
