import ModelManager from '@/components/ModelManager';
import ContactManager from '@/components/ContactManager';
import WorkflowManager from '@/components/WorkflowManager';
import FunnelBuilder from "@/components/FunnelBuilder";
import SocialStudio from "@/components/SocialStudio";

// SECURITY: without this, Next statically prerenders the dashboard root and serves
// it from the Full Route Cache (`x-nextjs-cache: HIT`, `x-nextjs-prerender: 1`,
// `s-maxage=31536000`) AHEAD of the middleware auth gate. Verified: an unauthenticated
// GET /aicrm returned 200 with the full 24 KB dashboard shell, including with a
// cache-busting query string, while every other protected route (e.g. /contacts)
// correctly 307'd to /aicrm/login. The middleware matcher DOES match `/aicrm` (checked
// against the compiled middleware-manifest regexp), so this is Next serving the
// prerendered root from cache before the gate runs — not a matcher exclusion.
//
// Forcing the route dynamic makes middleware run per-request and restore the
// redirect. No data was ever exposed here (every one of this page's API fetches
// returns 401 unauthenticated) — this closes the leaked *shell*, not a data path.
// ALTERNATIVE CONSIDERED: moving the gate into the layout via a server-side session
// check. Rejected for now — it duplicates middleware logic in two places; the
// single-source fix is to let middleware do its one job.
export const dynamic = 'force-dynamic';

export default function Home() {
  // TODO(P1): replace this hardcoded tenant with the authenticated session's
  // tenantId. It is a leftover from local MVP testing and reaches the shipped
  // dashboard; every child component scopes its queries by it, so it must come
  // from the verified JWT, never from a constant. Tracked in TODO.md.
  const dummyTenantId = "tenant-123";

  return (
    <main className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-4xl mx-auto space-y-8">
        <ModelManager />
        <ContactManager />
        <WorkflowManager tenantId={dummyTenantId} />

        <FunnelBuilder tenantId={dummyTenantId} />
        <SocialStudio tenantId={dummyTenantId} />
      </div>
    </main>
  );
}
