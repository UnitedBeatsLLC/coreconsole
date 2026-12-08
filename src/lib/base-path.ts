/**
 * The one place that knows the URL prefix this app is mounted under.
 *
 * WHY THIS EXISTS: Next.js `basePath` rewrites `<Link>`, the router, and asset
 * URLs — but it does NOT touch absolute URLs built by hand with `new URL(...)`.
 * Any code that redirects with `new URL('/foo', request.url)` therefore lands on
 * `/foo`, which is OUTSIDE the mounted app and 404s. That is exactly what the
 * social OAuth callback was doing: after connecting (or failing to connect) an
 * account it sent the user to `/?socialError=...`, a dead page instead of the
 * dashboard.
 *
 * `src/middleware.ts` had already been bitten by this and carried its own copy of
 * the constant. Duplicated knowledge of a URL prefix is how the next occurrence
 * gets missed, so both now import from here.
 *
 * Keep in sync with `basePath` in `next.config.ts`.
 */
export const BASE_PATH = '/aicrm';

/** Prefix a root-relative app path so it survives a hand-built absolute URL. */
export function withBasePath(path: string): string {
  // Accept '/foo', 'foo', and '/' without producing '//' or double-prefixing.
  const normalised = path.startsWith('/') ? path : `/${path}`;
  return `${BASE_PATH}${normalised === '/' ? '/' : normalised}`;
}
