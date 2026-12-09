# CLI Specification

This document defines the public command-line interface contract for **DevTrace**.

## 1. General syntax

```text
devtrace <command> [path] [options]
```

Global options:
- `-h, --help`: show command help and exit `0`.
- `-V, --version`: show CLI version and exit `0`.
- `--no-color`: disable ANSI terminal colors.
- `--json`: shorthand alias for `--format json` (rejected with exit code `2` if combined with a non-`json` `--format`).
- `--quiet`: suppress progress/informational stderr banners.
- `--verbose`: emit diagnostic details (still subject to secret redaction and ANSI sanitization).
- `--config <path>`: load an explicit JSON configuration file.
- `--force`: allow overwriting an existing `--output` file (never bypasses symlink or `.git/` write protections).

## 2. `analyze`

Analyze a project directory, inspect Git working-tree or ref changes (or fall back to snapshot discovery in non-Git directories), trace direct static dependencies, and output findings.

```bash
devtrace analyze [path]
devtrace analyze . --format json
devtrace analyze . --output ./analysis.md
devtrace analyze . --base main --fail-on high
```

Options:
- `[path]`: target repository or directory (default: `.`).
- `--base <ref>`: compare working tree against a specific Git reference.
- `--include <glob>`: include matching relative paths; repeatable.
- `--exclude <glob>`: exclude matching relative paths; repeatable.
- `--format <terminal|markdown|json>`: output format (default: `terminal`).
- `--output <file>`: write output to file instead of stdout.
- `--force`: overwrite `--output` if it exists.
- `--max-file-size <bytes>`: override default `1048576` bytes (capped at hard ceiling `5242880`).
- `--max-depth <number>`: cap relationship traversal depth (default: `1`, capped at hard ceiling `3`).
- `--fail-on <low|medium|high>`: exit with code `1` if any finding meets or exceeds the given severity.

Behavior:
- Read-only and offline by default.
- Never executes project scripts or Git external diff/fsmonitor hooks.
- Always summarizes skipped files, warnings, and analysis limitations.

## 3. `compare`

Compare two Git references, staged changes, or working-tree changes against a base reference.

```bash
devtrace compare
devtrace compare --base main --target HEAD
devtrace compare --base v1.0.0 --target feature/example
devtrace compare --base main --working-tree
devtrace compare --staged
```

Options:
- `[path]`: target Git repository path (default: `.`).
- `--base <ref>`: base Git reference (defaults to `HEAD` when `--staged` or `--working-tree` is active and `HEAD` exists; fails with exit code `3` if no valid base exists).
- `--target <ref>`: target Git reference for ref-to-ref comparison.
- `--working-tree`: compare `--base` against the current working tree (default mode when neither `--target` nor `--staged` is set).
- `--staged`: compare staged index changes against `HEAD`.
- `--include <glob>`: include matching relative paths; repeatable.
- `--exclude <glob>`: exclude matching relative paths; repeatable.
- `--format <terminal|markdown|json>`: output format (default: `terminal`).
- `--output <file>`: write output to file.
- `--force`: overwrite `--output` if it exists.
- `--max-file-size <bytes>`: override default file-size limit (capped at hard ceiling).
- `--max-depth <number>`: cap relationship traversal depth (capped at hard ceiling).
- `--fail-on <low|medium|high>`: exit with code `1` when findings meet or exceed severity.

Validation rules:
- `--target`, `--working-tree`, and `--staged` are mutually exclusive (exit code `2` if combined).
- Refs starting with `-` or containing control characters are rejected (exit code `2`).
- Never auto-fetches remote refs.
- Fails with exit code `3` if the target is not a Git repository or `git` is unavailable.

## 4. `report`

Render a formatted report from a fresh analysis (equivalent to `analyze [path]`) or from a previously saved DevTrace JSON result.

```bash
devtrace report [path] --format markdown --output report.md
devtrace report --input analysis.json --format markdown
devtrace report --input analysis.json --format json --output normalized.json
```

Options:
- `[path]`: target project path when `--input` is omitted (default: `.`).
- `--input <file>`: load a saved DevTrace JSON result (bounded size/depth; rejects prototype-pollution keys and unsupported `schemaVersion`).
- `--base <ref>`: optional base ref when running fresh analysis (rejected with exit code `2` if combined with `--input`).
- `--format <markdown|json>`: output format (default: `markdown`).
- `--output <file>`: destination path.
- `--force`: overwrite `--output` if it exists.
- `--title <text>`: optional custom report title (stripped of ANSI/control chars and Markdown/HTML injection payloads).

## 5. Exit codes

| Code | Meaning |
|---|---|
| `0` | Command succeeded; no configured failure threshold met |
| `1` | Analysis completed and at least one finding met `--fail-on <severity>` |
| `2` | Invalid CLI arguments, mutually exclusive flags, or invalid configuration |
| `3` | Repository, path containment, or Git availability/ref error |
| `4` | Unexpected internal analysis failure |
| `5` | Report input/output read or write failure |
| `130` | Interrupted by user (`SIGINT` / `Ctrl+C`) |

## 6. Configuration (`devtrace.config.json`)

Optional JSON file at project root (`devtrace.config.json`) or passed explicitly via `--config <path>`.

### Precedence (highest to lowest)
1. Explicit CLI flags.
2. Explicit `--config <path>` file.
3. Project-root `devtrace.config.json` (if present).
4. Built-in safe defaults.

### Schema (`version: 1`)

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

### Configuration security rules
- Treat project-root `devtrace.config.json` as untrusted input.
- Unknown keys, invalid types, or prototype-pollution keys (`__proto__`, `constructor`, `prototype`) must fail validation with exit code `2`.
- Never evaluate configuration as JavaScript.
- Configuration cannot raise `maxFileSizeBytes` (> `5 MiB`) or `relationshipDepth` (> `3`) past hard security ceilings, bypass secret-file denylists, or enable network/AI/plugin execution implicitly.

## 7. Output and file-writing rules

- Write to `stdout` when `--output` is omitted; write diagnostics/errors to `stderr` so `--json` stdout stays machine-parseable.
- Never overwrite an existing `--output` file without `--force`.
- Refuse writing `--output` through a symlink or into `.git/`.
- Write output files atomically (temporary file in destination directory + rename, or `O_EXCL` create when `--force` is unset).
- Sanitize ANSI escape sequences from untrusted repository strings in terminal output, and escape unsafe Markdown/HTML constructs in Markdown reports.
- Never emit environment variable values or unredacted secret patterns.

## 8. Terminal branding & color theme

Human-facing terminal output (`--format terminal`, `--help`) should reflect the visual identity of [DevTrace-logo.png](../../assets/DevTrace-logo.png):

- **Terminal Logo & Banner:**
  - Compact header featuring the `<>` trace mark and speed-streak motif (`===D` / `<>`), the `DevTrace` wordmark, and the tagline `"Understand Changes. Predict Impact."` (rendered on `--help` and interactive terminal summaries).
  - Uses clean ASCII/Unicode box/glyph fallbacks so it renders reliably in Windows Terminal, PowerShell, macOS Terminal, and Linux shells.
- **Brand Color Palette (Truecolor with ANSI 256 / 16-color fallback):**
  - `Dev` wordmark & primary headings: Bright White / terminal default foreground.
  - `Trace` accent & trace gradient: Electric Blue (`#2D8CFF` / `#38BDF8`) → Indigo (`#5E60CE`) → Violet (`#8B5CF6`).
  - Dividers, metadata, & tagline: Muted Slate (`#94A3B8`).
  - Severity badges (always paired with explicit text labels for color-blind accessibility):
    - `HIGH`: Coral Red (`#F43F5E`)
    - `MEDIUM`: Amber (`#F59E0B`)
    - `LOW`: Sky Cyan (`#38BDF8`)
    - `INFO`: Violet / Slate (`#8B5CF6`)
- **Strict suppression rules:**
  - Respect `--no-color`, the standard `NO_COLOR` environment variable, and non-TTY output automatically (plain text with no ANSI codes).
  - Never print decorative banners or ANSI codes when `--json`, `--format json`, `--format markdown`, or `--quiet` is active.
