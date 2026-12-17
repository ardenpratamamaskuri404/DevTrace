# Supported JS/TS Syntax & Static Limitations Matrix

This specification documents the exact JavaScript and TypeScript syntax supported by DevTrace's `typescript-javascript` static analyzer (`v1.0.0`), how module specifiers are resolved, and which constructs are intentionally not evaluated.

DevTrace is **syntax-only, offline, and read-only**: it uses TypeScript's `ts.createSourceFile` with bounded AST traversal (max depth `128`, max visited nodes `25,000` per file) and never runs type-checking programs, bundlers, or user code.

## 1. Supported file extensions

| Extension | Script Kind | Parsed |
|---|---|---|
| `.ts`, `.mts`, `.cts` | TypeScript | Yes |
| `.tsx` | TSX | Yes |
| `.js`, `.mjs`, `.cjs` | JavaScript | Yes |
| `.jsx` | JSX | Yes |
| `.d.ts` | TypeScript declarations | Excluded from default `include` unless matched |
| Non-JS/TS (`.json`, `.md`, `.yml`, etc.) | Not AST-parsed | Tracked for Git change & config/docs rules (`CONFIG-001`, `DOCS-001`, `CHANGE-001`) |

## 2. Import & dependency syntax matrix

| Syntax | Example | Supported | Resolution Kind |
|---|---|---|---|
| Static ES named / default / namespace import | `import { a } from "./mod.js"` | Yes | `static-import` |
| Side-effect ES import | `import "./polyfill.js"` | Yes | `static-import` |
| Type-only ES import | `import type { Foo } from "./types.js"` | Yes | `static-import` |
| Static re-export (`export ... from`) | `export { a } from "./mod.js"` / `export * from "./mod.js"` | Yes | `re-export` |
| Static CommonJS `require` with string literal | `const x = require("./helper")` | Yes | `static-require` |
| Static `require` with no-substitution template literal | ``require(`./helper`)`` | Yes | `static-require` |
| Dynamic `import(...)` | `await import("./lazy.js")` / `import(expr)` | **No** (recorded in `limitations`) | Skipped |
| Computed / dynamic `require(expr)` | `require(pathVar)` / ``require(`./${name}`)`` | **No** (recorded in `limitations`) | Skipped |
| `import.meta.glob` / Webpack `require.context` | `import.meta.glob("./*.ts")` | **No** | Skipped |

## 3. Export extraction matrix (`API-001`)

| Syntax | Example | Extracted Export Name | Export Kind |
|---|---|---|---|
| Exported function / class / enum | `export function sum() {}` | `sum` | `value` |
| Exported `const` / `let` / `var` identifier | `export const VERSION = "1.0.0"` | `VERSION` | `value` |
| Exported interface / type alias | `export interface User {}` | `User` | `type` |
| Default export declaration / assignment | `export default class App {}` / `export default fn` | `default` | `default` |
| Named export clause | `export { foo, bar as baz }` | `foo`, `baz` | `value` |
| Re-export clause | `export { x } from "./x.js"` | `x` | `re-export` |
| Namespace re-export | `export * as utils from "./utils.js"` | `utils` | `re-export` |
| Wildcard re-export | `export * from "./utils.js"` | `*` | `re-export` |
| Destructured variable export | `export const { a, b } = obj` | **No** (conservative omission) | Not extracted |
| CommonJS `module.exports = ...` / `exports.foo = ...` | `module.exports = { a }` | **No** | Not extracted |

## 4. Module specifier resolution rules

1. **Node.js built-ins** (`node:fs`, `fs`, `path`, etc.): classified as `builtin`; not resolved on disk.
2. **Bare package specifiers** (`typescript`, `@scope/pkg`): classified as `package`; `node_modules/` is never traversed.
3. **Relative specifiers** (`./...`, `../...`):
   - Normalized strictly within canonical project root; any specifier escaping root (`../...` outside project) is marked `unresolved`.
   - **NodeNext / ESM TypeScript remapping:** `.js` probes `[.ts, .tsx, .js, .jsx]`, `.jsx` probes `[.tsx, .jsx]`, `.mjs` probes `[.mts, .mjs]`, `.cjs` probes `[.cts, .cjs]`.
   - **Extensionless probe order:** `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`.
   - **Directory barrel probe order:** `index.ts`, `index.tsx`, `index.mts`, `index.js`, `index.jsx`, `index.mjs`.
   - **Not resolved in `v1.0.0`:** `tsconfig.json` `paths`/`baseUrl` aliases, `package.json` `exports`/`imports` subpath maps, Yarn PnP virtual paths, and bundler-specific custom aliases (recorded honestly as `package` or `unresolved`).

## 5. Reverse-importer traversal & safety limits

- Default traversal depth is `1` (direct importers only), configurable via `--max-depth` or `devtrace.config.json` up to a hard security ceiling of `3`.
- Cyclic module graphs are handled deterministically with visited-set BFS and never infinite-loop.
- Files exceeding `maxFileSizeBytes` (default `1 MiB`, hard ceiling `5 MiB`), binary files, symlinks/junctions, and hard secret-denylisted files (`.env*`, private keys, certificates, credentials) are skipped and recorded in `skippedFiles`.
- Malformed JS/TS syntax emits a non-fatal diagnostic warning rather than crashing the run.
