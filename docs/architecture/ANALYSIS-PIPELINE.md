# Analysis Pipeline

## 1. Overview

DevTrace transforms a local repository and selected change scope into deterministic, evidence-backed findings without executing repository code.

```mermaid
flowchart TD
    A[Input path, config & CLI options] --> B[Validate options & security ceilings]
    B --> C[Canonicalize project root]
    C --> D[Detect Git & collect ChangeSet]
    D --> E[Scan files with denylist & budgets]
    E --> F[Parse static JS/TS syntax]
    F --> G[Resolve local modules & build index]
    G --> H[Run pure deterministic rules]
    H --> I[Redact secrets & sanitize strings]
    I --> J[Sort deterministically]
    J --> K[Render terminal / Markdown / JSON]
```

## 2. Repository discovery and containment

- Resolve input path and canonicalize via `fs.realpath` to establish the immutable `projectRoot`.
- Confirm the resolved path exists and is a readable directory (or supported file within a valid root).
- Detect `.git` metadata using safe Git probing (`git rev-parse --show-toplevel` with `shell: false`).
- Enforce root containment on every subsequent filesystem read: verify `lstat` (rejecting symlinks and Windows directory junctions/reparse points escaping or looping outside `projectRoot`) and confirm `realpath` stays inside `projectRoot`.
- Reject Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`).

## 3. Change collection (Git adapter)

All Git commands run via `execFile`/`spawn` with `shell: false`, explicit `cwd`, timeout (e.g., 15s default), bounded `maxBuffer` (e.g., 16 MiB), and `AbortSignal` cleanup on `Ctrl+C`.

Mandatory hardening on every Git call:
- Validate user-supplied refs (`--base`, `--target`): reject empty values, whitespace/control chars, or any ref starting with `-`.
- Pass `--end-of-options` (where supported) and always pass `--` before path arguments.
- Disable untrusted repository hooks and external helpers: `-c core.fsmonitor=false -c diff.external= -c protocol.ext.allow=never --no-ext-diff --no-textconv`.
- Use NUL-delimited (`-z`) plumbing output (`git status --porcelain=v1 -z`, `git diff-index --name-status -z`, `git diff-tree -r --name-status -z`) to handle spaces and Unicode filenames safely.
- Never auto-fetch remote branches. Always record and display the resolved `scope` (`working-tree`, `staged`, `commit-range`, or `snapshot`).

## 4. File filtering, secret denylist & scan budgets

### Default directory exclusions
- `.git`, `node_modules`, `dist`, `build`, `.next`, `.nuxt`, `out`, `coverage`, `.cache`, `.turbo`

User `--include` flags may inspect build/generated folders if explicitly requested, **except** security-critical restrictions which cannot be overridden.

### Hard content-read denylist (Non-overridable)
DevTrace must **never open or read the contents** of matching files, even if specified via `--include` or `devtrace.config.json`:
- `.env`, `.env.*`
- `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`
- `id_rsa*`, `id_ed25519*`, `id_ecdsa*`
- `.npmrc`, `.pypirc`, `.netrc`, `credentials*.json`, `*secret*.json`

If such a file appears in Git status, it may be recorded as skipped (`reason: "secret-denylist"`) without reading its contents.

### Resource budgets (Defaults & Hard Ceilings)
- Per-file size: default `1 MiB` (`1_048_576` bytes), hard ceiling `5 MiB`.
- Maximum scanned files per run: default `5,000`, hard ceiling `20,000`.
- Maximum total bytes read per run: default `64 MiB`, hard ceiling `128 MiB`.
- Maximum directory traversal depth: default `20`, hard ceiling `40`.
- Binary detection: skip files containing NUL bytes in initial sample chunk.

All skipped files must be counted and reported in `skippedFiles`.

## 5. Static parsing

Use the TypeScript compiler API (`typescript.createSourceFile`) strictly in **syntax-only AST mode** without program type-checking execution or loading plugins/transformers.

Extract only statically determinable syntax:
- Static `import ... from "..."` and side-effect `import "..."`
- `export ... from "..."` re-exports
- Static `require("...")` with literal string arguments (labeled as CommonJS static import)
- Top-level exported declarations (`export function`, `export class`, `export const`, `export type`, `export interface`, `export default`)

Explicitly **do not** claim resolution for:
- Dynamic `import(expr)` with non-literal expressions
- Computed `require(expr)`
- Runtime-only path aliases without available configuration
- Virtual or generated modules not present on disk

Enforce AST traversal depth and node-count budgets per file so minified or pathologically nested files emit a file warning (`warnings`) rather than crashing or hanging.

## 6. Conservative module resolution

For relative specifiers (`./...`, `../...`):
1. Resolve relative to the importing file's directory.
2. Probe extensions in deterministic order: `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`.
3. Probe directory index files: `index.ts`, `index.tsx`, `index.mts`, `index.js`, `index.jsx`, `index.mjs`.
4. Canonicalize and verify the target stays inside `projectRoot`.
5. Normalize to POSIX relative path.

For bare package specifiers (e.g., `zod`, `node:fs`):
- Record as external/builtin package reference; do not traverse into `node_modules`.

Unresolved relative imports are recorded explicitly as unresolved edges/warnings, never guessed.

## 7. Relationship index

Build an in-memory directed adjacency index:
- `importsOf[module] -> Set<target>`
- `importersOf[module] -> Set<importer>`

Default traversal depth in MVP is `1` (direct reverse importers). Any multi-hop traversal (`--max-depth > 1`, capped by hard ceiling `3`) must label findings as `impact: "indirect"` with depth metadata.

## 8. Deterministic rules

Rules are pure functions `(context) => Finding[]` with stable IDs, documented severity/confidence criteria, and strict evidence checks (no evidence = no finding):

| Rule ID | Trigger | Default Severity | Default Confidence | Impact | Limitations |
|---|---|---|---|---|---|
| `CHANGE-001` | Modified/added/deleted/renamed files in `ChangeSet` | `info` | `high` | `unknown` | Lists file changes only; does not assess runtime behavior |
| `IMPACT-001` | Discovered module directly imports/re-exports a changed module | `medium` | `high` | `direct` | Covers static relative imports only; misses dynamic/runtime callers |
| `CONFIG-001` | `package.json`, `tsconfig*.json`, or lockfile/config changed | `medium` | `high` | `possible` | Flags potential build/dependency impact without running build scripts |
| `API-001` | Top-level exported symbol set differs between base and target (when Git diff/AST provides both) | `high` (removed/renamed) / `medium` (added) | `medium` | `possible` | Syntax-level export check; does not inspect deep type compatibility |
| `DOCS-001` | Source modules changed without corresponding docs/README update | `low` | `low` | `possible` | Heuristic reminder only; not every code change requires doc edits |

## 9. Failure handling

- Invalid/non-existent input path: fail with exit code `3` and sanitized error message.
- Non-Git directory: `analyze` falls back to `snapshot` mode with a warning; `compare` fails with exit code `3` explaining Git is required.
- Missing `git` executable: fail Git-dependent commands with exit code `3`; non-Git `analyze` may proceed if applicable.
- Syntax error in a single source file: record file warning, skip AST edges for that file, continue run.
- Permission error on a file: record skipped file (`permission-error`) and continue if safe.
- Report write error (`--output`): fail with exit code `5`; never report success.

## 10. Performance & cancellation safeguards

- Deduplicate parsed files within a run (parse each file at most once).
- Bound filesystem/parser concurrency (e.g., max 8 concurrent reads).
- Use linear-time / ReDoS-safe glob and redaction matching.
- Handle `SIGINT`/`SIGTERM` cleanly: abort in-flight Git child processes and exit with `130`.
