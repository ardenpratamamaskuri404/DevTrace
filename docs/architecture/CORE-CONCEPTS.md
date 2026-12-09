# Core Concepts and Domain Model

This document defines the canonical domain vocabulary and data contracts shared across DevTrace's `domain/`, `application/`, and `reporters/` layers.

## Repository / Project

A directory containing a software project. It may or may not be a Git repository.

- `root`: canonicalized root label (displayed as `"."` in deterministic serialized reports to avoid leaking machine-specific absolute paths).
- `name`: sanitized project name derived from `package.json` `name` or directory basename.
- `gitRepository`: `boolean` indicating whether valid Git metadata was detected at or above the project root.

## AnalysisScope

Defines the exact inputs and constraints governing one analysis run:
- `kind`: `"working-tree"` | `"staged"` | `"commit-range"` | `"snapshot"` (non-Git directory scan).
- `base`: base Git ref (e.g., `"HEAD"`, `"main"`) or `null` for non-Git snapshots.
- `target`: target Git ref (e.g., `"feature/x"`) or `null` when inspecting working tree/staged/snapshot.
- `include`: effective include globs.
- `exclude`: effective exclude globs (plus built-in defaults).
- `maxFileSizeBytes`: effective per-file limit (bounded by hard ceiling).
- `relationshipDepth`: effective graph depth (default `1` in MVP).

Every report must record its effective scope.

## ChangeSet and ChangedFile

A `ChangeSet` is a deterministically sorted list of `ChangedFile` entries:

- `path`: repository-relative POSIX-normalized path (`/` separators, no leading `./` or drive letters).
- `status`: `"added"` | `"modified"` | `"deleted"` | `"renamed"` | `"copied"` | `"untracked"` | `"unknown"`.
- `oldPath`: optional normalized previous path (present for `renamed` / `copied`).
- `changeSource`: `"working-tree"` | `"staged"` | `"commit-range"` | `"snapshot"`.
- `binary`: `boolean` indicating binary or non-parseable content.

## Module

A source file identified by its normalized repository-relative path. MVP supports JavaScript and TypeScript modules (`.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.mts`, `.cts`).

## Relationship

A statically discovered directed edge between modules:

`importer (source path) -> imported (resolved relative path or external package specifier)`

Relationships are evidence of source-level linkage only, never proof of runtime execution.

## Evidence

Concrete, sanitized data supporting a finding:
- `kind`: `"changed-file"` | `"import-edge"` | `"export-symbol"` | `"manifest-field"` | `"git-status"` | `"config-key"`.
- `path`: repository-relative normalized path.
- `line`: optional 1-based line number (only when reliably mapped by the parser).
- `column`: optional 1-based column number.
- `symbol`: optional exported/imported symbol or specifier name.
- `detail`: concise, secret-redacted factual note (never full raw file contents).

## Severity and Confidence

### Severity (`high` > `medium` > `low` > `info`)
Indicates review prioritization priority—**not** security exploitability:
- `high`: direct impact on multiple dependents, public API removals/changes, or critical dependency/config changes with high evidence.
- `medium`: direct reverse-importer impact (`IMPACT-001`) or manifest change (`CONFIG-001`).
- `low`: limited-scope modification or advisory observation.
- `info`: factual inventory observation (`CHANGE-001`).

### Confidence (`high` | `medium` | `low`)
Describes how directly static evidence supports the finding (not a statistical probability):
- `high`: directly observed fact (Git status, static import/export AST node).
- `medium`: plausible relationship inferred from static structure.
- `low`: heuristic/advisory signal (e.g., `DOCS-001`).

A `high` severity label must never be assigned solely from `low`-confidence heuristics.

## Impact classification

- `direct`: changed module is directly imported/re-exported by another discovered module.
- `indirect`: relationship across multiple edges (only when multi-hop traversal is explicitly enabled and labeled).
- `possible`: heuristic rule highlights a review area without proving a static dependency.
- `unknown`: static analysis cannot establish linkage (e.g., dynamic imports, unsupported syntax).

## Finding

Structured output produced by a deterministic rule:
- `id`: deterministic report-scoped ID (e.g., derived from `ruleId` + sorted primary path/index).
- `ruleId`: stable identifier (e.g., `IMPACT-001`).
- `title`: concise human-readable summary.
- `description`: factual explanation of what was observed.
- `severity`: `"info"` | `"low"` | `"medium"` | `"high"`.
- `confidence`: `"high"` | `"medium"` | `"low"`.
- `impact`: `"direct"` | `"indirect"` | `"possible"` | `"unknown"`.
- `paths`: sorted repository-relative normalized paths involved.
- `evidence`: sorted array of `Evidence` records.
- `recommendation`: actionable human review step (never an auto-patch).
- `limitations`: explicit caveats for this finding.

## SkippedFile

Records any file excluded or skipped during analysis:
- `path`: repository-relative normalized path (or redacted category label if sensitive).
- `reason`: `"secret-denylist"` | `"excluded-glob"` | `"binary"` | `"oversized"` | `"symlink-blocked"` | `"reserved-name"` | `"unsupported-extension"` | `"budget-exceeded"` | `"permission-error"`.

## AnalysisResult

The complete output contract (serialized per [Report Format](../specs/REPORT-FORMAT.md)):
- `schemaVersion`: `"1.0"`
- `tool`: `{ name, version }`
- `analyzers`: array of `{ id, version }`
- `project`: `{ root, name, gitRepository }`
- `scope`: `AnalysisScope`
- `summary`: `{ changedFiles, findings, skippedFiles }`
- `changes`: `ChangedFile[]`
- `findings`: `Finding[]`
- `skippedFiles`: `SkippedFile[]`
- `warnings`: `string[]` (parser/Git/non-fatal warnings, sanitized)
- `limitations`: `string[]` (run-wide static analysis caveats)
- Optional `generatedAt` timestamp (excluded from deterministic snapshot comparisons).

## Determinism guarantee

Given identical repository contents, Git state, CLI options, configuration, tool version, and analyzer versions, `AnalysisResult` must be identical:
- All paths use POSIX `/` separators and are sorted lexicographically by code unit.
- Findings are sorted by severity (`high` > `medium` > `low` > `info`), then `ruleId`, then primary `path`, then `id`.
- Evidence is sorted by `path`, `line`, `column`, and `kind`.
