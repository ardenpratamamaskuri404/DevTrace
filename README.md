<p align="center">
  <img src="assets/DevTrace-logo.png" alt="DevTrace — Understand Changes. Predict Impact." width="520" />
</p>

<h1 align="center">DevTrace</h1>

<p align="center">
  <strong>Understand Changes. Predict Impact.</strong><br />
  Local-first, offline-by-default CLI to inspect Git changes, trace static JS/TS module impact, and generate deterministic Markdown &amp; JSON review reports.
</p>

<p align="center">
  <a href="https://github.com/ardenpratamamaskuri404/DevTrace/releases/tag/v1.0.0"><img src="https://img.shields.io/badge/release-v1.0.0%20stable-2D8CFF?style=flat-square" alt="Release v1.0.0" /></a>
  <a href="https://github.com/ardenpratamamaskuri404/DevTrace/actions/workflows/ci.yml"><img src="https://github.com/ardenpratamamaskuri404/DevTrace/actions/workflows/ci.yml/badge.svg" alt="CI Status" /></a>
  <a href="https://github.com/ardenpratamamaskuri404/DevTrace/actions/workflows/codeql.yml"><img src="https://github.com/ardenpratamamaskuri404/DevTrace/actions/workflows/codeql.yml/badge.svg" alt="CodeQL Security" /></a>
  <a href="https://github.com/ardenpratamamaskuri404/DevTrace/pkgs/npm/devtrace"><img src="https://img.shields.io/badge/GitHub%20Packages-@ardenpratamamaskuri404%2Fdevtrace-5E60CE?style=flat-square" alt="GitHub Packages" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-8B5CF6?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20%20LTS-38BDF8?style=flat-square" alt="Node.js >= 20 LTS" />
</p>

---

## Overview

A single edit rarely stays isolated. Removing an exported helper can silently break downstream modules; updating `package.json` or `tsconfig.json` can alter build and runtime behavior across the entire repository.

**DevTrace `v1.0.0`** inspects your local Git diff (working tree, staged index, or commit range), parses JavaScript and TypeScript modules strictly in syntax-only mode, traces reverse-importer relationships, evaluates deterministic evidence-backed rules, and emits sanitized terminal, JSON (`schemaVersion: "1.0"`), or 10-section Markdown review reports—**100% locally, offline, and read-only**.

## Key Capabilities

| Capability | Description |
|---|---|
| **Git Change Inspection** | Analyzes working-tree, `--staged`, or `--base .. --target` commit ranges via NUL-delimited (`-z`) Git commands; falls back cleanly to snapshot discovery in non-Git directories. |
| **Static JS/TS Impact Tracing** | Uses bounded TypeScript AST parsing (`ts.createSourceFile`) to resolve relative imports, NodeNext `.js -> .ts` remappings, barrel files, and reverse importers up to depth `3`. |
| **Deterministic Rule Engine** | Evaluates five evidence-backed rules (`CHANGE-001`, `IMPACT-001`, `CONFIG-001`, `API-001`, `DOCS-001`) with explicit confidence, impact level, and caveats. |
| **Canonical JSON & Markdown Reports** | Emits byte-for-byte deterministic JSON (`schemaVersion: "1.0"`) and sanitized 10-section Markdown reports safe for GitHub PRs and CI logs. |
| **CI Quality Gates** | Supports `--fail-on <low\|medium\|high>` threshold exit codes (`0` pass, `1` threshold met) and clean `SIGINT`/`SIGTERM` cancellation (`130`). |
| **Security-First Design** | Zero network requests, zero target script execution, hard secret-file denylist (`.env*`, keys, certs), symlink/junction/Windows device guards, and atomic `--output` writes. |

---

## Installation

**Requirements:** Node.js `>= 20` LTS and Git (optional for non-Git snapshot analysis, required for `compare`).

### Option 1 — Install from GitHub Packages (Recommended)

Configure npm to resolve the `@ardenpratamamaskuri404` scope from GitHub Packages:

```bash
echo "@ardenpratamamaskuri404:registry=https://npm.pkg.github.com" >> ~/.npmrc
npm install -g @ardenpratamamaskuri404/devtrace@1.0.0
```

Verify the installation:

```bash
devtrace --version
# DevTrace 1.0.0
```

### Option 2 — Install from Release Tarball or Source

```bash
git clone https://github.com/ardenpratamamaskuri404/DevTrace.git
cd DevTrace
npm ci --ignore-scripts
npm run build
npm link

devtrace --help
```

---

## Quick Start

```bash
# 1. Analyze current repository (branded terminal summary)
devtrace analyze .

# 2. Compare staged changes before committing
devtrace compare --staged

# 3. Compare two Git refs and fail CI on high-severity findings
devtrace compare --base main --target HEAD --fail-on high

# 4. Save canonical JSON artifact without touching repo files
devtrace analyze . --json --output ./devtrace-analysis.json

# 5. Render a sanitized 10-section Markdown review report from saved JSON
devtrace report --input ./devtrace-analysis.json --format markdown --output ./devtrace-report.md --title "PR Impact Review"
```

See [examples/README.md](examples/README.md) for a complete walkthrough with a runnable TypeScript sample app.

---

## Commands

### `devtrace analyze [path]`
Inspects a repository (working tree vs `HEAD` or `--base <ref>`, or snapshot mode if not a Git repo), traces static JS/TS impact, and prints or saves results.

| Flag | Description |
|---|---|
| `--base <ref>` | Compare working tree against a specific Git reference |
| `--include <glob>` | Repeatable relative glob filter to include |
| `--exclude <glob>` | Repeatable relative glob filter to exclude |
| `--format <terminal\|markdown\|json>` | Output format (default: `terminal`) |
| `--json` | Shorthand alias for `--format json` |
| `--output <file>` | Write output atomically to a file instead of `stdout` |
| `--force` | Allow overwriting an existing `--output` file |
| `--max-file-size <bytes>` | Per-file read cap (default: `1048576`, hard ceiling: `5242880`) |
| `--max-depth <1..3>` | Reverse-importer traversal depth (default: `1`, hard ceiling: `3`) |
| `--fail-on <low\|medium\|high>` | Exit with code `1` when any finding meets or exceeds severity |

### `devtrace compare [path]`
Git-required comparison supporting commit ranges, staged changes, or working-tree changes (defaults to `HEAD` vs working tree).

| Flag | Description |
|---|---|
| `--base <ref>` | Base Git ref (defaults to `HEAD`) |
| `--target <ref>` | Target Git ref for ref-to-ref comparison |
| `--working-tree` | Compare `--base` against current working tree |
| `--staged` | Compare staged index changes against `--base` |

> `--target`, `--working-tree`, and `--staged` are mutually exclusive (exit code `2` if combined).

### `devtrace report [path]`
Renders a formatted `markdown` (default) or `json` report from a fresh analysis or a previously validated `--input <file>` JSON artifact.

| Flag | Description |
|---|---|
| `--input <file>` | Load and strictly validate a saved DevTrace `schemaVersion: "1.0"` JSON file |
| `--title <text>` | Custom report heading (sanitized against ANSI/Markdown/HTML injection) |
| `--format <markdown\|json>` | Output format (default: `markdown`) |
| `--output <file>` | Write output atomically to disk (requires `--force` to overwrite) |

Global flags across all commands: `-h, --help`, `-V, --version`, `--no-color`, `--json`, `--quiet`, `--verbose`, `--config <path>`, `--force`.

---

## Built-in Deterministic Rules

| Rule ID | Severity | Trigger Condition |
|---|---|---|
| `CHANGE-001` | `info` | Summarizes the changed-file inventory with Git status and change source evidence. |
| `IMPACT-001` | `medium` | Reports downstream JS/TS modules statically importing a modified or deleted file. |
| `CONFIG-001` | `medium` | Flags edits to critical manifest, compiler, bundler, or CI workflow files (`package.json`, `tsconfig*.json`, `.github/workflows/*`, etc.). |
| `API-001` | `high` | Detects removed top-level exported values/types compared against the base Git reference. |
| `DOCS-001` | `info` | Suggests reviewing documentation when source modules change without accompanying `README` or `docs/` updates. |

---

## Configuration (`devtrace.config.json`)

DevTrace optionally loads a `version: 1` JSON configuration from the project root or via `--config <path>` (precedence: **CLI flags > `--config` > project-root `devtrace.config.json` > built-in defaults**):

```json
{
  "version": 1,
  "include": ["src/**/*.{js,jsx,ts,tsx}"],
  "exclude": ["node_modules/**", "dist/**", "coverage/**"],
  "maxFileSizeBytes": 1048576,
  "analysis": {
    "languages": ["javascript", "typescript"],
    "relationshipDepth": 1
  },
  "report": {
    "format": "terminal"
  }
}
```

Unknown keys, prototype-pollution keys (`__proto__`, `constructor`, `prototype`), and values above hard ceilings (`maxFileSizeBytes > 5 MiB`, `relationshipDepth > 3`) are rejected with exit code `2`.

---

## Exit Codes

| Code | Meaning |
|---|---|
| `0` | Success; no `--fail-on` threshold met |
| `1` | Analysis succeeded and at least one finding met `--fail-on <severity>` |
| `2` | Invalid CLI arguments, mutually exclusive flags, or invalid configuration |
| `3` | Repository, path containment, or Git ref/availability error |
| `4` | Unexpected internal analysis error |
| `5` | Report `--input` validation error or `--output` file write failure |
| `130` | Interrupted by user (`SIGINT` / `SIGTERM`) |

---

## Security & Privacy Guarantees

Security is Priority #1 in DevTrace (see [SECURITY.md](docs/security/SECURITY.md) and [PRIVACY.md](docs/security/PRIVACY.md)):

- **100% Offline & Read-Only Core:** Zero network imports (`http`/`https`/`net`/`fetch`), zero telemetry, and zero execution of target repository code or npm lifecycle scripts.
- **Hardened Git Execution:** Invokes `git` strictly via `spawn` with `shell: false`, ref flag-injection validation, `--end-of-options` + `--`, and hook neutralization (`--no-ext-diff`, `--no-textconv`, `-c core.fsmonitor=false`, `-c diff.external=`, `-c protocol.ext.allow=never`).
- **Filesystem Containment:** Canonicalizes project root (`realpath`), checks `lstat` before reads, blocks symlink/Windows junction escapes, and rejects Windows OS-reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1–COM9`, `LPT1–LPT9`).
- **Non-Overridable Secret Denylist:** Never reads contents of `.env`, `.env.*`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `id_rsa*`, `id_ed25519*`, `.npmrc`, `.pypirc`, `.netrc`, or `credentials*.json`.
- **Safe Output & Redaction:** Strips ANSI/control escapes *before* redacting tokens, JWTs, `Bearer` headers, PEM blocks, and `user:pass@` URLs; escapes Markdown/HTML payloads; refuses `--output` writes through symlinks or into `.git/`.

---

## Documentation & Wiki

- **GitHub Wiki:** [DevTrace Stable Wiki](https://github.com/ardenpratamamaskuri404/DevTrace/wiki/DevTrace)
- **Full Documentation Index:** [docs/INDEX.md](docs/INDEX.md)
- **CLI Specification:** [docs/specs/CLI-SPECIFICATION.md](docs/specs/CLI-SPECIFICATION.md)
- **Report Format (`v1.0`):** [docs/specs/REPORT-FORMAT.md](docs/specs/REPORT-FORMAT.md)
- **Supported JS/TS Syntax & Limitations:** [docs/specs/SUPPORTED-SYNTAX.md](docs/specs/SUPPORTED-SYNTAX.md)
- **Architecture & Pipeline:** [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) · [docs/architecture/ANALYSIS-PIPELINE.md](docs/architecture/ANALYSIS-PIPELINE.md)
- **Security & Privacy:** [docs/security/SECURITY.md](docs/security/SECURITY.md) · [docs/security/PRIVACY.md](docs/security/PRIVACY.md)
- **Roadmap & Changelog:** [docs/product/ROADMAP.md](docs/product/ROADMAP.md) · [CHANGELOG.md](CHANGELOG.md)

---

## Scope & Limitations

DevTrace is a conservative static review assistant—not a full type checker, runtime verifier, test runner, or penetration-testing suite. Dynamic `import()`, computed `require()`, runtime reflection, custom bundler aliases, and generated code cannot be proven statically and are transparently noted in report limitations.

## Contributing & License

Contributions are welcome! Please review [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) before opening a Pull Request.

Released under the [MIT License](LICENSE).
