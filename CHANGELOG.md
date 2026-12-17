# Changelog

All notable changes to **DevTrace** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (see [docs/product/VERSIONING.md](docs/product/VERSIONING.md)).

## [1.0.0] - 2026-12-18

First stable public release of **DevTrace** (`@ardenpratamamaskuri404/devtrace`).

### Added
- **CLI & Branded Terminal UX:**
  - Full `analyze`, `compare`, and `report` commands with strict flag validation, `--help`, `--version`, `--no-color`, `--json`, `--quiet`, `--verbose`, `--config`, `--output`, `--force`, `--title`, and `--fail-on <low|medium|high>`.
  - Logo-matched Electric Blue → Indigo → Violet terminal banner and severity badges with automatic plain-text fallback for non-TTY, `--no-color`, `NO_COLOR`, `--json`, and `--quiet`.
  - Clean `SIGINT` / `SIGTERM` `AbortController` cancellation returning exit code `130`.
- **Safe Discovery & Hardened Git Adapter:**
  - Canonical root containment (`realpath` + `lstat`), symlink/Windows junction blocking, POSIX path normalization, and Windows reserved device-name guards (`CON`, `PRN`, `AUX`, `NUL`, `COM1–COM9`, `LPT1–LPT9`).
  - Bounded deterministic file scanner with non-overridable hard secret-file denylist (`.env*`, private keys, certificates, credentials) and binary detection.
  - Hardened Git runner (`spawn` with `shell: false`, ref flag-injection validation, `--end-of-options`, `--`, hook/fsmonitor/ext-diff neutralization, NUL-delimited `-z` output parsing, timeouts, and `maxBuffer` limits).
  - Normalized `ChangeSet` collection for `working-tree`, `staged`, `commit-range`, and non-Git `snapshot` scopes.
- **Static JS/TS Analysis & Deterministic Rule Engine:**
  - Bounded syntax-only AST parser (`ts.createSourceFile`, iterative traversal with depth `64` and node `25,000` caps) extracting static imports, re-exports, static `require()`, and top-level exports.
  - Conservative in-memory relative module resolver (NodeNext `.js -> .ts` remapping, extension and barrel probing, cycle-safe BFS reverse-importer index up to depth `3`).
  - Five deterministic, evidence-backed pure domain rules: `CHANGE-001`, `IMPACT-001`, `CONFIG-001`, `API-001`, and `DOCS-001`.
- **Canonical JSON & Sanitized Markdown Reporters:**
  - Byte-for-byte deterministic JSON serializer (`schemaVersion: "1.0"`) with strict `--input` schema, size, depth, version, and prototype-pollution validation (exit code `5` on violation).
  - Sanitized 10-section Markdown report renderer with HTML/Markdown escaping and ANSI-first secret redaction.
  - Atomic `--output` file writer enforcing `--force` overwrite guards and refusing symlinks, junctions, `.git/`, and OS-reserved device names.
- **Documentation, Examples & Quality Gates:**
  - Runnable TypeScript sample corpus under `examples/sample-ts-app/` and full supported syntax matrix in `docs/specs/SUPPORTED-SYNTAX.md`.
  - Cross-platform CI matrix (Linux, macOS, Windows on Node.js 20 & 22 LTS), CodeQL v4, Dependency Review, Dependabot, `<= 300`-line file cap, and 114 unit/integration/security/E2E tests.
  - Automated GitHub Packages release workflow (`.github/workflows/release.yml`).
