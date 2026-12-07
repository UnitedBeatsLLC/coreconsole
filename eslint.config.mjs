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
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated Prisma client — vendored output, not hand-authored source.
    "src/generated/**",
    "node_modules/**",
  ]),
]);

export default eslintConfig;
