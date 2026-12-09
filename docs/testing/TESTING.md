# Testing Strategy

## 1. Goals

Testing verifies **security**, **correctness**, **determinism**, **cross-platform portability**, and **rule evidence quality** while respecting the `<= 300`-line limit on test files.

## 2. Test layers

### Unit tests (`tests/unit/`)
Test pure domain and utility logic in isolation:
- POSIX path normalization and Windows reserved-name checks.
- Git `-z` status/diff output parsing and ref validation.
- Change classification and deterministic sorting.
- Individual rules (`CHANGE-001`, `IMPACT-001`, `CONFIG-001`, `API-001`, `DOCS-001`).
- Severity vs confidence separation.
- Secret pattern redaction, ANSI stripping, and Markdown escaping.
- Config schema validation, precedence, and hard security ceilings.

### Integration tests (`tests/integration/`)
Test module boundaries with real temp directories and temporary Git repositories:
- Safe Git adapter against temporary repos (spaces, Unicode, staged/unstaged, ref-to-ref).
- File scanner against nested directories, ignores, binary files, and scan budgets.
- TS syntax-only parser & conservative module resolver against JS/TS fixtures.
- Relationship index construction (`depth = 1`).
- JSON and Markdown report generation and `--input` schema validation.

### End-to-end CLI tests (`tests/e2e/`)
Execute the compiled CLI binary against fixture repositories and assert:
- Exact exit codes (`0, 1, 2, 3, 4, 5, 130`).
- Clean `stdout` (valid JSON under `--json` / `--format json`) vs `stderr` diagnostics.
- Atomic `--output` file creation and `--force` behavior.
- Zero modifications to source files in the target repository.

### Security & safety tests (`tests/security/`)
Dedicated adversarial test suite covering every threat in [Security Policy](../security/SECURITY.md):
- **Git safety:** refs starting with `-` rejected; `--` separator enforced; malicious `.git/config` (`core.fsmonitor`, `diff.external`, `textconv`) never executes commands; `shell: false` verified.
- **Path & symlink containment:** `../` traversal, POSIX symlinks pointing outside root, symlink loops, and Windows junctions/reserved names blocked safely.
- **Secret isolation:** `.env`, `.env.local`, `*.pem`, `*.key`, `.npmrc` never read even with `--include "**/*"`; `package.json` `https://user:token@...` URLs and token strings redacted from all outputs/errors.
- **Input & config hardening:** prototype-pollution keys (`__proto__`, `constructor`, `prototype`) rejected in `devtrace.config.json` and `report --input`; oversized config values clamped or rejected by hard ceilings.
- **Output injection:** filenames/package names containing `\x1b[31m`, `<script>`, or `[click](javascript:...)` sanitized in terminal and Markdown reports.
- **Resource exhaustion:** oversized files, file-count budget limits, and deeply nested ASTs (`((((...))))`) fail gracefully without crashing.
- **Cancellation & write safety:** `SIGINT` terminates child Git processes; `--output` refuses writing into `.git/` or through symlinks.

## 3. Fixture matrix (`tests/fixtures/`)

Include reproducible fixtures for:
- ESM & CommonJS JavaScript (`import`, `export ... from`, static `require`).
- TypeScript imports, type-only exports, and `index.ts` barrel resolution.
- Added, modified, deleted, renamed, copied, and untracked Git states.
- Filenames with spaces and Unicode characters.
- Unresolved relative imports and dynamic `import(expr)`.
- Malformed JS/TS syntax.
- Binary files and oversized files.
- Symlinks, traversal attempts, and secret files (`.env`, `.key`).
- Non-Git project directory.

## 4. Cross-platform CI matrix

CI runs on every Pull Request across:
- **OS:** Windows, macOS, Linux.
- **Node.js:** `20` LTS and `22` LTS.

Tests must never hardcode `/` filesystem paths on disk assertions or assume POSIX-only shell utilities.

## 5. Determinism tests

For identical fixture state and options:
- Normalized JSON output must be byte-identical across repeated runs and across Windows/macOS/Linux.
- Enumeration order of `fs.readdir` must not affect output ordering.
- Volatile timestamps are excluded or controlled via injected test clocks.

## 6. Rule quality gates

Every rule requires:
- Positive fixtures (finding emitted with accurate evidence).
- Negative fixtures (no false-positive finding).
- Edge-case fixtures (malformed/unresolved/empty inputs).
- Documented limitations verified in output.

## 7. Release gates

A release candidate passes only when:
- All unit, integration, E2E, determinism, and security tests pass across Windows, macOS, and Linux.
- All files under `src/` and `tests/` pass the `<= 300`-line check.
- Dependency vulnerability audit has no unresolved high/critical findings.
- `npm pack --dry-run`, `CHANGELOG.md`, and docs verification pass.
