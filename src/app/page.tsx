import { redirect } from 'next/navigation';
import ModelManager from '@/components/ModelManager';
import ContactManager from '@/components/ContactManager';
import WorkflowManager from '@/components/WorkflowManager';
import FunnelBuilder from "@/components/FunnelBuilder";
import SocialStudio from "@/components/SocialStudio";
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
      <div className="max-w-4xl mx-auto space-y-8">
        <ModelManager />
        <ContactManager />
        <WorkflowManager tenantId={tenantId} />

        <FunnelBuilder tenantId={tenantId} />
        <SocialStudio tenantId={tenantId} />
      </div>
    </main>
  );
}
