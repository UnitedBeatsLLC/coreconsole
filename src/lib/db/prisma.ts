import { PrismaClient } from '@prisma/client'
import { existsSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'

/**
 * Database adapter selection.
 *
 * - SQLite (default, development): uses the libsql driver adapter with
 *   `file:./dev.db`
 * - PostgreSQL (production): uses the pg driver adapter when
 *   DATABASE_URL starts with `postgresql://` or `postgres://`
 *
 * Set DATABASE_URL accordingly in your environment.
 */

/**
 * Is this directory a Next build artifact rather than the real project root?
 *
 * WHY THIS CHECK EXISTS (2026-12-10): `next build` with this Next/Prisma pair
 * DOES copy `prisma/` into `.next/standalone/`. An earlier comment here claimed
 * it never does, and that false claim is exactly why the walk-up started
 * matching on its first iteration again: cwd is `.next/standalone`, the marker
 * `prisma/schema.prisma` is sitting right there, and `projectRoot()` returned
 * the deploy tree. `file:./dev.db` then resolved to `.next/standalone/dev.db`,
 * which SQLite helpfully created empty (0 bytes) while the real 430 KB database
 * sat at the repo root. `/api/health` reported `schema: "missing"` and every
 * login 500'd.
 *
 * Build output is never the project root, no matter what markers it contains.
 */
function isBuildArtifact(dir: string): boolean {
  const normalized = dir.replace(/\\/g, '/');
  return normalized.includes('/.next/');
}

/**
 * Anchor for relative `file:` SQLite paths.

 *
 * WHY THIS IS NOT JUST `process.cwd()`: libsql resolves a bare `file:./dev.db` against
 * the current working directory, and the working directory is NOT stable across ways of
 * running this app:
 *
 *   - `next dev` / `next start`  -> cwd is the repo root   -> ./dev.db is the real DB
 *   - `node .next/standalone/server.js` (the documented deploy path)
 *                              -> cwd is .next/standalone -> ./dev.db DOES NOT EXIST
 *
 * In the second case SQLite did not fail — it silently CREATED a new empty database at
 * `.next/standalone/dev.db` (0 bytes) while the real 430 KB one with 38 tables sat unused
 * at the repo root. Every query then failed with `SQLITE_ERROR: no such table: main.User`.
 * Worse, a liveness check that only ran `SELECT 1` reported the database as healthy,
 * because `SELECT 1` succeeds against an empty schema.
 *
 * So we anchor relative paths to the PROJECT ROOT, found by walking up from cwd for a
 * marker that is present exactly once at the root. This is the same failure class as the
 * middleware-discovery bug: a relative path that happens to work from the default entry
 * point and silently breaks from another.
 *
 * If an absolute `file:` path is given, it is used as-is — deployments that know where
 * their database lives should not be second-guessed.
 */
function projectRoot(): string {
  let dir = process.cwd()
  for (let i = 0; i < 8; i++) {
    // `prisma/schema.prisma` is the marker, and ONLY that one.
    //
    // AN EARLIER VERSION ALSO ACCEPTED `VERSION.md`. That was wrong and it defeated
    // the whole function: `next build` COPIES `VERSION.md` into `.next/standalone/`,
    // so the walk-up matched on its first iteration and returned `.next/standalone` —
    // exactly the wrong directory this code exists to avoid. The result was another
    // empty database next to the real one, identical to the bug it was meant to fix.
    // The schema probe in `/api/health` caught it (`schema: "missing"`), which is the
    // entire reason that check now verifies a table and not merely `SELECT 1`.
    //
    // `prisma/schema.prisma` IS copied into `.next/standalone` as of this Next +
    // Prisma pair (verified 2026-12-10), so it can match in the deploy tree.
    // `isBuildArtifact` is what keeps that from becoming the project root.
    // AND `prisma/schema.prisma` itself is no longer safe alone either (see
    // `isBuildArtifact` above): this Next version copies it into the standalone
    // tree, so a walk-up from cwd `.next/standalone` matched the deploy copy and
    // resolved `file:./dev.db` to an empty file there. Skip build artifacts while
    // walking so the marker can only ever match at the real project root.
    if (!isBuildArtifact(dir) && existsSync(join(dir, 'prisma', 'schema.prisma'))) {
      return dir
    }
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  // Could not locate the root (e.g. a slim image with no schema checked in). Returning
  // cwd keeps the old behaviour rather than failing hard, because a Postgres deployment
  // never reaches this branch anyway.
  return process.cwd()
}

/**
 * Turn a `file:` URL into one with an absolute path, so where the process was started
 * stops deciding which database file is opened.
 */
function resolveSqliteUrl(raw: string): string {
  const filePath = raw.slice('file:'.length).replace(/^\/\//, '')
  if (isAbsolute(filePath)) return `file:${filePath}`
  return `file:${resolve(projectRoot(), filePath)}`
}

const url = process.env.DATABASE_URL || 'file:./dev.db'
const isPostgres = url.startsWith('postgresql://') || url.startsWith('postgres://')

let adapter

if (isPostgres) {
  // Dynamic import so SQLite deps aren't required in prod-only PG deploys
  const { PrismaPg } = await import('@prisma/adapter-pg')
  adapter = new PrismaPg({ connectionString: url })
} else {
  const { PrismaLibSql } = await import('@prisma/adapter-libsql')
  adapter = new PrismaLibSql({ url: resolveSqliteUrl(url) })
}

// Exported so `/api/health` can report which file it is actually talking to. Without
// this, an empty-database failure looks identical to a healthy one from the outside.
export const resolvedDatabaseTarget = isPostgres ? 'postgresql' : resolveSqliteUrl(url).slice('file:'.length)

const prismaClientSingleton = () => {
  return new PrismaClient({ adapter })
}

declare const globalThis: {
  prismaGlobal: ReturnType<typeof prismaClientSingleton>;
} & typeof global;

const prisma = globalThis.prismaGlobal ?? prismaClientSingleton()

export default prisma

if (process.env.NODE_ENV !== 'production') globalThis.prismaGlobal = prisma
