// ESLint 9 flat config.
//
// WHY THIS SHAPE: `eslint-config-next` (through 15.5.x) still publishes *legacy
// eslintrc* modules — `core-web-vitals.js` and `typescript.js` each `module.exports`
// a `{ extends: [...] }` object. The previous config did `...nextVitals` /
// `...nextTs` assuming they were flat-config arrays, which throws
// `TypeError: nextVitals is not iterable` and makes `npm run lint` fail before it
// reads a single source file. FlatCompat is the supported bridge that evaluates the
// legacy `extends` chains and hands back real flat-config objects.
//
// ALTERNATIVE CONSIDERED: dropping eslint-config-next entirely and hand-writing the
// Next + React + TS rules here. Rejected — it silently drifts from the rules Next
// itself ships and expects, and the override is not worth the maintenance surface.
import { defineConfig, globalIgnores } from "eslint/config";
import { FlatCompat } from "@eslint/eslintrc";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// `resolvePluginsRelativeTo` keeps plugin resolution anchored to this repo rather
// than to wherever eslint happens to be invoked from (important in the submodule
// layout, where a parent workspace can otherwise hijack plugin lookup).
const compat = new FlatCompat({
  baseDirectory: __dirname,
  resolvePluginsRelativeTo: __dirname,
});

const eslintConfig = defineConfig([
  ...compat.extends("next/core-web-vitals"),
  ...compat.extends("next/typescript"),
  // Rule overrides — each one justified, not blanket-suppressed.
  {
    rules: {
      // `ignoreRestSiblings: true` is the exact semantic for the destructuring
      // idiom used in `src/app/api/contacts/[id]/route.ts`:
      //
      //     const { tags, ...contactData } = body;
      //
      // `tags` is NOT unused. It is destructured specifically so it is excluded
      // from `contactData`, because `tags` is a relation on Contact rather than a
      // scalar column and must never reach `prisma.contact.update({ data })`.
      // Silently dropping it is the whole point of the line.
      //
      // Without this flag the rule reports a false positive and the natural
      // "fix" is either deleting the destructuring (which then PASSES `tags`
      // through to the update and breaks the query) or sprinkling eslint-disable
      // comments at every call site. The rule flag is the correct layer to fix it
      // at: it teaches the linter the idiom instead of papering over one site.
      //
      // Scope note: this only relaxes vars bound *next to a rest property*. A
      // genuinely unused variable that is not part of a rest-sibling destructuring
      // is still reported.
      "@typescript-eslint/no-unused-vars": ["warn", { ignoreRestSiblings: true }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    // Any build output directory. `.next-verify` was a temporary distDir used to work
    // around a locked `.next` (Windows Search held a handle on a stale standalone DB);
    // linting generated bundles there produced false "boolean comparison" findings on
    // minified code that has no counterpart in `src/`. Build output is never
    // hand-authored source, whatever it is named, so never lint it.
    ".next*/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated Prisma client — vendored output, not hand-authored source.
    "src/generated/**",
    "node_modules/**",
  ]),
]);

export default eslintConfig;
