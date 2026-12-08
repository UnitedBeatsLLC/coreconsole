#!/usr/bin/env node
/**
 * Prepare and start the `output: 'standalone'` deploy artifact.
 *
 * WHY THIS SCRIPT EXISTS:
 *
 * `next.config.ts` sets `output: 'standalone'`, but `npm start` runs `next start` —
 * which prints a warning that it does not work with the standalone configuration and
 * tells us to run `node .next/standalone/server.js` instead. It happens to boot today,
 * which is luck, not a supported path. This script is the supported one.
 *
 * THE TRAP IT AVOIDS: `next build` produces `.next/standalone/` containing `server.js`,
 * `node_modules`, `package.json`, `.env` and `.next/` — but it does **NOT** copy:
 *
 *     .next/static   -> the hashed CSS/JS/font chunks
 *     public/        -> the static assets referenced by <Image> / <link>
 *
 * Running `node .next/standalone/server.js` straight after a build therefore serves
 * HTML that references `/aicrm/_next/static/...` and every one of those requests 404s.
 * The page "loads" as an unstyled skeleton and looks broken, while the server logs
 * look perfectly healthy. That failure mode is easy to misdiagnose as a code bug.
 *
 * So this script stages the two missing trees before starting, which is what every
 * Next standalone deployment has to do and what `next start` would have done for us.
 *
 * USAGE:
 *     node scripts/start-standalone.mjs            # stage + start
 *     node scripts/start-standalone.mjs --stage    # stage only (for packaging a deploy)
 *
 * PORT: taken from PORT env, default 3010. HOSTNAME: from HOSTNAME env (standalone
 * binds it explicitly; if unset, Node would otherwise listen on all interfaces).
 *
 * Cross-platform on purpose: written in Node rather than a shell script because this
 * repo is developed on Windows and deployed on Linux, and `cp -r` behaves differently
 * enough between the two to be a real footgun.
 */
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const standalone = join(root, '.next', 'standalone');

const STAGE_ONLY = process.argv.includes('--stage');

/**
 * Copy a directory tree, replacing the destination so we never mix stale hashed
 * asset names from a previous build with the current one — a stale `_next/static`
 * chunk is a broken page with a healthy-looking server, exactly the bug above.
 */
function stage(from, to, label) {
  if (!existsSync(from)) {
    console.error(`  MISSING ${label}: ${from}`);
    console.error('  Run `npm run build` first — there is nothing to deploy.');
    process.exit(1);
  }
  if (existsSync(to)) rmSync(to, { recursive: true, force: true });
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
  console.log(`  staged ${label}`);
}

if (!existsSync(join(standalone, 'server.js'))) {
  console.error(`No deploy artifact at ${standalone}\\server.js`);
  console.error('Run `npm run build` first.');
  process.exit(1);
}

console.log('Staging standalone assets…');
stage(join(root, '.next', 'static'), join(standalone, '.next', 'static'), '.next/static');
stage(join(root, 'public'), join(standalone, 'public'), 'public/');

if (STAGE_ONLY) {
  console.log('Staged only (--stage). Deploy tree is ready to package.');
  process.exit(0);
}

const port = process.env.PORT || '3010';
const hostname = process.env.HOSTNAME || '0.0.0.0';

console.log(`Starting standalone server on http://${hostname}:${port} …`);

const child = spawn(process.execPath, ['server.js'], {
  cwd: standalone,
  stdio: 'inherit',
  env: { ...process.env, PORT: port, HOSTNAME: hostname },
});

// Forward the signals a process manager sends so a supervisor can stop us cleanly.
// Without this, a supervisor's SIGTERM kills the parent and leaves the Node server
// orphaned holding the port — which then looks like "port already in use" next boot.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
child.on('exit', (code) => process.exit(code ?? 0));
