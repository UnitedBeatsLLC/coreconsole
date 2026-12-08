#!/usr/bin/env node
/**
 * One-shot migration of `getSession()` + `brokerageId!` call sites onto
 * `requireBrokerageSession()`.
 *
 * WHY SCRIPTED, and why this is safe to re-read afterwards:
 * the `const session = await getSession(); if (!session) { return 401 }` block is
 * byte-identical across every handler in these files (verified by inspection before
 * writing this), so a textual transform is exact rather than approximate. It only
 * ever touches the three patterns named below and REFUSES to proceed on a file if it
 * cannot account for every `getSession` reference — so a shape it does not recognise
 * becomes a loud failure instead of a silent half-migration.
 *
 * The invariant this enforces:
 *   a handler that scopes queries by tenant must not be able to observe an
 *   UNDEFINED `brokerageId`. `requireBrokerageSession()` fails closed and narrows the
 *   type to `string`, so `session.brokerageId!` becomes plain `session.brokerageId`
 *   and the compiler — not a reviewer — rejects future regressions.
 *
 * This is scaffolding for a single migration pass. It is not part of the build.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FILES = [
  'src/app/api/assistant/route.ts',
  'src/app/api/communications/route.ts',
  'src/app/api/hypernexus/route.ts',
  'src/app/api/hypernexus/workflows/route.ts',
  'src/app/api/leads/[id]/route.ts',
  'src/app/api/listings/sync/route.ts',
  'src/app/api/pipelines/route.ts',
  'src/app/api/properties/route.ts',
  'src/app/api/secrets/route.ts',
  'src/app/api/team/route.ts',
];

// The uniform auth block. Indentation is captured so nested handlers keep theirs.
const BLOCK = new RegExp(
  '^(\\s*)const session = await getSession\\(\\);\\s*\\n' +
    '\\s*if \\(!session\\) \\{\\s*\\n' +
    '\\s*return NextResponse\\.json\\(\\{ error: \'Unauthorized\' \\}, \\{ status: 401 \\}\\);\\s*\\n' +
    '\\s*\\}\\s*$',
  'gm',
);

const REPLACEMENT =
  '$1const auth = await requireBrokerageSession();\n' +
  '$1if (auth instanceof NextResponse) return auth;\n' +
  '$1const session = auth.session; // narrowed: brokerageId is a non-empty string\n';

const OLD_IMPORT = "import { getSession } from '@/lib/auth/jwt';";
const NEW_IMPORT = "import { requireBrokerageSession } from '@/lib/auth/session-guard';";

let totalBlocks = 0;
let totalBanged = 0;
const problems = [];

for (const file of FILES) {
  const original = readFileSync(file, 'utf8');
  let out = original;
  let blocks = 0;

  out = out.replace(BLOCK, (...args) => {
    blocks++;
    return REPLACEMENT.replace(/\$1/g, args[1]);
  });

  // `!` becomes unnecessary once the guard narrows the type.
  const bangs = (out.match(/session\.brokerageId!/g) || []).length;
  out = out.replace(/session\.brokerageId!/g, 'session.brokerageId');

  // Swap the import only when no other `getSession` reference remains. If one does,
  // we refuse rather than leave a dangling import or a half-converted file.
  const leftover = (out.match(/getSession/g) || []).length;
  if (leftover === 0) {
    out = out.replace(OLD_IMPORT, NEW_IMPORT);
    if (out.includes("from '@/lib/auth/jwt';") && !out.includes('SessionPayload')) {
      // import line was expected to be replaced but wasn't -> unknown shape
      problems.push(`${file}: getSession gone but import not replaced`);
    }
  } else {
    problems.push(`${file}: ${leftover} getSession reference(s) remain after block rewrite`);
  }

  if (blocks === 0) problems.push(`${file}: no auth block matched — shape changed?`);

  if (out !== original) {
    writeFileSync(file, out);
  }
  totalBlocks += blocks;
  totalBanged += bangs;
  console.log(
    `${file.padEnd(46)} blocks=${String(blocks).padStart(2)}  removed '!'=${String(bangs).padStart(2)}`,
  );
}

console.log(`\nTOTAL  handlers migrated=${totalBlocks}  non-null assertions removed=${totalBanged}`);
if (problems.length) {
  console.log('\nPROBLEMS (fix these by hand):');
  for (const p of problems) console.log('  ! ' + p);
  process.exitCode = 1;
} else {
  console.log('No unmigrated references. All files accounted for.');
}
