# Report Format

## 1. Design goals

DevTrace reports must be:
- **Human-readable** for pull requests and local reviews.
- **Machine-parseable** with a versioned, validated JSON schema.
- **Evidence-backed** with explicit rule IDs, file paths, and caveats.
- **Deterministic** across repeated runs and operating systems.
- **Safe to render** (secret-redacted and sanitized against terminal/Markdown injection).

## 2. JSON report contract (`schemaVersion: "1.0"`)

```json
{
  "schemaVersion": "1.0",
  "tool": {
    "name": "DevTrace",
    "version": "0.1.0"
  },
  "analyzers": [
    {
      "id": "typescript-javascript",
      "version": "0.1.0"
    }
  ],
  "project": {
    "root": ".",
    "name": "example-project",
    "gitRepository": true
  },
  "scope": {
    "kind": "working-tree",
    "base": "HEAD",
    "target": null,
    "include": ["src/**/*.{js,jsx,ts,tsx}"],
    "exclude": ["node_modules/**", "dist/**"],
    "maxFileSizeBytes": 1048576,
    "relationshipDepth": 1
  },
  "summary": {
    "changedFiles": 2,
    "findings": 1,
    "skippedFiles": 0
  },
  "changes": [],
  "findings": [],
  "skippedFiles": [],
  "warnings": [],
  "limitations": []
}
```

### Top-level fields
- `schemaVersion`: string (`"1.0"`). Reject unsupported major versions during `devtrace report --input`.
- `tool`: `{ name: string, version: string }`.
- `analyzers`: sorted list of `{ id: string, version: string }`.
- `project`: `{ root: ".", name: string, gitRepository: boolean }` (never exposes host user home directory paths by default).
- `scope`: effective `AnalysisScope`.
- `summary`: `{ changedFiles: number, findings: number, skippedFiles: number }`.
- `changes`: deterministically sorted `ChangedFile[]`.
- `findings`: deterministically sorted `Finding[]`.
- `skippedFiles`: deterministically sorted `SkippedFile[]`.
- `warnings`: sanitized non-fatal diagnostic strings.
- `limitations`: explicit caveats for the run.

## 3. Finding & Evidence schemas

### Finding
- `id`: deterministic ID within the report (e.g., `IMPACT-001:src/utils.ts`).
- `ruleId`: stable rule identifier (`CHANGE-001`, `IMPACT-001`, etc.).
- `title`: concise sanitized title.
- `description`: factual explanation of observed evidence.
- `severity`: `"info"` | `"low"` | `"medium"` | `"high"`.
- `confidence`: `"high"` | `"medium"` | `"low"`.
- `impact`: `"direct"` | `"indirect"` | `"possible"` | `"unknown"`.
- `paths`: sorted repository-relative POSIX paths.
- `evidence`: sorted `Evidence[]`.
- `recommendation`: human review action (never an automatic patch).
- `limitations`: array of rule-specific caveats.

### Evidence
- `kind`: `"changed-file"` | `"import-edge"` | `"export-symbol"` | `"manifest-field"` | `"git-status"` | `"config-key"`.
- `path`: repository-relative POSIX path.
- `line`: optional 1-based line number (omitted if unavailable).
- `column`: optional 1-based column number (omitted if unavailable).
- `symbol`: optional symbol/specifier string.
- `detail`: concise, secret-redacted factual note.

## 4. Secret redaction & output sanitization

- All paths must be repository-relative POSIX paths (`/` separators, no drive letters).
- Never include raw `.env*` or private-key file contents.
- Redact credentials (`https://user:pass@host` -> `https://[REDACTED]@host`), API tokens (`ghp_*`, `sk-*`, `AKIA*`, JWTs, `Bearer ...`), and PEM blocks before serializing.
- Strip ASCII control characters (`0x00–0x1F`, `0x7F`) and ANSI escape sequences (`\x1b[...]`) from untrusted repository strings.
- In Markdown output, escape Markdown link/HTML payloads (`<`, `>`, `[`, `]`, backticks) inside untrusted project names, file paths, and symbol names.

## 5. Markdown report sections

Markdown output renders in fixed section order:
1. Title and generation metadata (`tool`, `schemaVersion`).
2. Project and resolved comparison `scope`.
3. Executive `summary` table (changed files, findings by severity, skipped files).
4. Changed file inventory (`changes`).
5. Findings grouped by severity (`high` -> `medium` -> `low` -> `info`).
6. Evidence and affected paths per finding.
7. Recommended review actions.
8. Skipped files (grouped/listed with reasons) and warnings.
9. Analysis limitations.
10. Tool and analyzer versions.

## 6. Deterministic sorting rules

- **Paths:** lexicographical code-unit sort (`a < b ? -1 : a > b ? 1 : 0`) over normalized POSIX `/` paths—independent of OS locale or filesystem traversal order.
- **Findings:** severity rank (`high` > `medium` > `low` > `info`), then `ruleId`, then `paths[0]`, then `id`.
- **Evidence:** `path`, then `line ?? 0`, then `column ?? 0`, then `kind`, then `symbol ?? ""`.
- **Timestamps:** omit volatile timestamps from default deterministic JSON snapshots (or inject a test clock in tests).

## 7. Schema compatibility

- Increment major `schemaVersion` (`2.0`) only for breaking field removals or semantic changes.
- Additive optional fields do not break minor compatibility.
- `devtrace report --input` must validate schema structure, reject prototype-pollution keys, and reject unknown major `schemaVersion` values with exit code `5`.
