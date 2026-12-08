import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  // Mounted under /aicrm/ on the production domain (nginx reverse proxy).
  // basePath makes Next emit prefix-correct asset URLs, Link/router paths,
  // and auth redirects (same pattern as leadg/foreclosureworkflow).
  basePath: '/aicrm',
  // BUILD VALIDATION IS ON. It used to be disabled:
  //   typescript: { ignoreBuildErrors: true },
  //   eslint: { ignoreDuringBuilds: true },
  // justified by "prisma/seed.ts has type mismatches against the schema". That
  // justification no longer holds — `npx tsc --noEmit` is clean across the whole
  // project including seed.ts (tsconfig includes `**/*.ts`), and eslint is clean.
  //
  // WHY THIS MATTERS: with validation off, `next build` will happily ship a type
  // error or a lint error straight to production, and the first anyone hears about
  // it is a runtime failure. The original bug that motivated the switch was a real
  // one, but silencing the whole build to get past a single file trades a loud
  // build failure for a quiet production one. If seed.ts ever drifts again, fix or
  // explicitly exclude THAT file — do not re-disable the gate for everything.

  // Pin Turbopack root to this app: without it Next walks up past the
  // submodule boundary, infers the parent CRM repo as workspace root, and
  // never discovers the middleware file — the deployed build shipped with an
  // EMPTY middleware manifest, so the JWT auth guard never ran (pages + contact
  // APIs public). The file was originally named `src/proxy.ts`, which is not a
  // Next.js convention name and compounded the discovery failure; it is now
  // `src/middleware.ts` (commit dfb072c). Same fix as foreclosureworkflow
  // 357b3eb / leadcaller.
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
