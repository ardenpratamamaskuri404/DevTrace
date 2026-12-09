# Architecture

## 1. Architectural style

DevTrace uses a **modular monolith** packaged as a single Node.js CLI (`>= 20` LTS) written in strict TypeScript (`strict: true`).

Separating internal modules by responsibility avoids microservice/daemon complexity while keeping clean boundaries for future analyzers, reporters, and optional post-MVP extensions. There is no required backend, database, daemon, or remote server.

## 2. High-level architecture

```mermaid
flowchart TD
    U[Developer] --> CLI[CLI / Command Router]
    CLI --> APP[Application Use Cases]
    APP --> DISC[Repository Discovery]
    APP --> GIT[Safe Git Adapter]
    APP --> SCAN[Bounded File Scanner]
    APP --> PARSE[Static Language Analyzer]
    APP --> GRAPH[Relationship Index]
    APP --> RULES[Deterministic Rule Engine]
    APP --> REPORT[Report Builder & Sanitizers]
    GIT --> FS[Local Repository]
    SCAN --> FS
    PARSE --> FS
    REPORT --> OUT[Terminal / Markdown / JSON]
    AI[Optional AI Provider] -. Post-MVP Explicit Opt-in .-> EXPLAIN[Finding Explanation]
    APP -.-> EXPLAIN
```

## 3. Layers and responsibilities

### CLI layer (`src/cli/`)
- Parse and validate CLI flags and arguments.
- Load and validate config (`devtrace.config.json` / `--config`) with precedence and security ceilings.
- Invoke the requested application use case.
- Render terminal/Markdown/JSON output or write safe `--output` files.
- Map typed application errors and threshold checks to stable exit codes (`0, 1, 2, 3, 4, 5, 130`).
- **Constraint:** Must not contain Git parsing, AST traversal, or rule evaluation logic.

### Application layer (`src/application/`)
- Orchestrates use cases:
  - `AnalyzeProject`
  - `CompareChanges`
  - `GenerateReport`
- Defines TypeScript ports/interfaces for filesystem access, Git operations, language analyzers, rules, and reporters.
- Coordinates bounded concurrency, cancellation (`AbortSignal`), and limitation/warning aggregation.

### Domain layer (`src/domain/`)
- Contains pure, framework-free models (`Repository`, `AnalysisScope`, `ChangedFile`, `ChangeSet`, `ModuleReference`, `Relationship`, `Finding`, `Evidence`, `SkippedFile`, `AnalysisResult`).
- Contains pure deterministic rules (`CHANGE-001`, `IMPACT-001`, `CONFIG-001`, `API-001`, `DOCS-001`), severity/confidence classification, and deterministic sorting/ID generation.
- **Constraint:** Zero imports from Node `fs`, `child_process`, CLI parsers, or external infrastructure SDKs.

### Infrastructure layer (`src/infrastructure/`)
- `filesystem/`: canonical path containment (`lstat` + `realpath`), Windows junction/reserved-name guards, hard secret-file denylist, binary detection, atomic `--output` writer.
- `git/`: `execFile`/`spawn` wrapper (`shell: false`, option/hook neutralization, NUL-delimited parsing, timeouts, `AbortSignal` cleanup).
- `parsers/`: bounded TypeScript compiler API static parser.
- `reporters/`: JSON serializer, Markdown renderer, secret redactor, ANSI/Markdown sanitizer.
- `ai/`: reserved for post-MVP opt-in `ExplanationProvider` adapters.

### Analyzers (`src/analyzers/`)
- `javascript/` and `typescript/` static import/export extractors and conservative relative module resolution.

### Shared (`src/shared/`)
- Config schema & defaults, redaction helpers, logging, path normalization, and error types.

## 4. Target source layout

```text
src/
  cli/
    commands/
    formatters/
    errors/
  application/
    use-cases/
    ports/
  domain/
    models/
    rules/
    sorting/
  infrastructure/
    filesystem/
    git/
    parsers/
    reporters/
    ai/
  analyzers/
    javascript/
    typescript/
  shared/
    config/
    logging/
    paths/
    security/
tests/
  unit/
  integration/
  e2e/
  security/
  fixtures/
docs/
  architecture/
  extensions/
  product/
  security/
  specs/
  testing/
```

### File size & modularity rule
- Every source file under `src/` and every test file under `tests/` **must stay at <= 300 lines**.
- Cohesive sub-tasks (e.g., argument parsing, path canonicalization, Git NUL parser, individual rule evaluators, Markdown section renderers) must be placed in separate, single-purpose modules.

## 5. Dependency direction

Dependencies strictly point inward:

- `cli` -> `application`, `shared`
- `infrastructure` -> `application` (ports), `domain` (models), `shared`
- `analyzers` -> `application` (ports), `domain` (models), `shared`
- `application` -> `domain`, `shared`
- `domain` -> (no outward layer dependencies)

## 6. Runtime execution flow

1. Parse and validate CLI arguments and flags.
2. Resolve and canonicalize target path (`realpath`); verify directory/file validity.
3. Load and validate configuration (`CLI > --config > root devtrace.config.json > defaults`) enforcing hard security ceilings.
4. Detect Git availability and inspect repository state without running repo hooks.
5. Collect changed files (`ChangeSet`) and normalize paths to POSIX relative form.
6. Walk/scan supported files under aggregate scan budgets, hard secret denylist, binary detection, and symlink/junction containment.
7. Parse supported JS/TS files statically within AST node/depth budgets.
8. Build conservative direct module relationship index (`importer -> imported`).
9. Run pure deterministic rules; attach concrete evidence, severity, confidence, impact, and limitations.
10. Redact secrets and sanitize untrusted strings; sort results deterministically.
11. Render terminal, Markdown, or JSON output (writing atomically to `--output` only if explicitly requested and safe).
12. Exit with deterministic status code.

## 7. Storage and external processes

- **Storage:** Stateless in MVP; no database or cache files written inside target repositories.
- **External processes:** Only the `git` binary may be invoked, strictly via `spawn`/`execFile` with `shell: false`, explicit `cwd`, ref validation (no leading `-`), `--end-of-options`/`--`, `--no-ext-diff`, `--no-textconv`, `-c core.fsmonitor=false`, `-c diff.external=`, `-c protocol.ext.allow=never`, bounded `maxBuffer`, timeouts, and `Ctrl+C` cleanup.

## 8. Cross-platform portability

Use Node `path` / `fs/promises` APIs rather than POSIX assumptions. Verify:
- Windows drive letters, backslashes, case-insensitivity, directory junctions, and reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`).
- macOS/Linux case-sensitive filesystems and POSIX symlinks.
- Unicode filenames and paths containing spaces.

## 9. Key architectural decisions

| Decision | Choice | Reason |
|---|---|---|
| Deployment | Local CLI, no server | Zero hosting/privacy overhead |
| Architecture | Modular monolith (`<= 300` lines/file) | Simple distribution, strict boundaries |
| Runtime | Node.js `>= 20` LTS | Cross-platform stability and modern APIs |
| Language | TypeScript (`strict: true`) | Compile-time safety and explicit port contracts |
| Analysis | Deterministic static AST | Offline, reproducible, read-only |
| AI | Deferred optional adapter | Zero vendor lock-in; core stays independent |
| Plugins | Deferred post-MVP | Avoid untrusted code execution before API stabilizes |
