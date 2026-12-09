# Product Requirements Document (PRD)

## 1. Product summary

**DevTrace** is a local-first CLI that explains what changed in a software repository, identifies statically discoverable relationships that may be affected, and produces a review-ready report.

It is designed for individual developers, maintainers, and engineering teams who want a repeatable, evidence-backed change-inspection workflow without adopting a hosted service or transmitting source code externally.

## 2. Problem statement

When a developer modifies code, a raw Git diff shows line-level edits but omits broader structural context:

- Which modules directly import or re-export the changed module?
- Did an exported symbol, manifest dependency, or configuration file change?
- Which areas warrant closer review or additional testing?
- What is the scope of changes between two Git references or in the working tree?
- How can a reviewer obtain a concise, reproducible, evidence-backed summary?

Answering these manually with ad-hoc searches is slow and inconsistent.

## 3. Product vision

Make change impact easier to understand by turning local repository changes into structured, explainable, deterministic evidence.

## 4. Goals

1. Analyze a supported repository locally without modifying project files or executing repository code.
2. Identify changed files and classify change types accurately from Git or filesystem state.
3. Extract statically discoverable JS/TS import and export relationships within bounded safety limits.
4. Surface potential impact areas with transparent rule IDs, evidence, confidence labels, and explicit limitations.
5. Compare two Git references, staged changes, or the working tree against a base reference.
6. Export deterministic Markdown and versioned JSON reports suitable for reviews and CI pipelines.
7. Maintain a modular architecture capable of supporting additional analyzers and opt-in AI explanations in later phases.

## 5. Non-goals

The initial product will not:

- Prove that a change is safe or unsafe at runtime.
- Guarantee detection of every affected execution path (e.g., dynamic imports, reflection, DI containers, RPC/network boundaries).
- Execute project code, test runners, build scripts, or `npm install` during analysis.
- Automatically edit source code or commit changes.
- Upload repositories to a hosted service or collect telemetry.
- Require an AI provider, API key, account, or remote server.
- Replace unit/integration tests, linters, type checkers, SAST, or human code review.
- Claim semantic understanding for unsupported languages.

## 6. Target users

### Primary
- Individual developers working in JavaScript/TypeScript repositories.
- Maintainers reviewing pull requests locally before merging.
- Contributors onboarding into unfamiliar codebases.

### Secondary
- Engineering teams seeking consistent PR/CI change summaries.
- Open-source maintainers triaging broad multi-file changes.
- Tooling authors building custom analyzers or report integrations (post-MVP).

## 7. User stories

- As a developer, I want to analyze the current repository so I can understand changed files and direct static dependents.
- As a reviewer, I want to compare a branch against a base reference (`main` or `HEAD`) so I can see the exact scope of a change.
- As a maintainer, I want potentially affected modules listed with file/symbol evidence so I can prioritize review.
- As a developer, I want a sanitized Markdown report that I can attach to a Pull Request.
- As a CI user, I want deterministic JSON output and predictable exit codes (`0`..`5`, `130`, and explicit `--fail-on` threshold) so I can automate checks.
- As a privacy- and security-conscious user, I want analysis to remain offline, read-only, and free of secret leakage.
- As a contributor, I want clear architecture boundaries, a `<= 300`-line file modularity rule, and documented analyzer contracts.

## 8. MVP scope (Phases 1–3)

### Included
- Repository and project-root discovery with canonical path containment.
- Git availability detection and safe plumbing execution (`shell: false`, option-injection and hook protections).
- Working-tree, staged, and ref-to-ref change classification (`added`, `modified`, `deleted`, `renamed`, `copied`, `untracked`, `unknown`).
- Bounded JS/TS discovery (`.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.mts`, `.cts`).
- Static `import` / `export ... from` / exported-declaration extraction.
- Direct reverse-importer lookup (`depth = 1` by default).
- Evidence-backed rules (`CHANGE-001`, `IMPACT-001`, `CONFIG-001`, `API-001`, `DOCS-001`).
- Deterministic terminal, Markdown, and JSON (`schemaVersion: "1.0"`) output.
- Hard secret-file denylist, secret redaction, and ANSI/Markdown sanitization.

### Deferred (Phases 4–6)
- Deep transitive call graphs and runtime tracing.
- Framework-specific route/component graphs (e.g., Next.js, NestJS).
- Third-party plugin loading and versioned plugin API.
- Optional opt-in AI explanation provider (`ExplanationProvider`).
- Cloud dashboards or hosted APIs (not planned).

## 9. Functional requirements

| ID | Requirement | Priority | Acceptance Summary |
|---|---|---|---|
| FR-001 | Discover project root from supplied path | Must | Canonicalizes path (`realpath`), rejects non-existent/outside-root targets with exit code `3`. |
| FR-002 | Detect Git availability and repository status | Must | Distinguishes Git vs non-Git directories; surfaces clear guidance when Git is unavailable. |
| FR-003 | List changed files and normalize change types | Must | Uses NUL-delimited Git plumbing (`-z`) safely across spaces/Unicode paths. |
| FR-004 | Parse static JS/TS imports and exports | Must | Parses without executing code; records parser errors as file warnings, never crashes run. |
| FR-005 | Identify direct reverse importers of changed modules | Must | Resolves relative imports conservatively; reports unresolved specifiers honestly. |
| FR-006 | Attach rule ID, evidence, and limitations to every finding | Must | Suppresses findings lacking concrete evidence; separates severity from confidence. |
| FR-007 | Generate terminal, Markdown, and JSON reports | Must | Produces deterministic sorted output; requires `--force` to overwrite `--output`. |
| FR-008 | Support explicit comparison scopes (`--base`, `--target`, `--staged`, `--working-tree`) | Must | Displays resolved scope explicitly; never auto-fetches remote refs. |
| FR-009 | Enforce exclusions, resource caps, and secret denylist | Must | Blocks `.env*`/key reads even under `--include`; summarizes all skipped files by reason. |
| FR-010 | Provide stable machine-readable exit codes | Should | Implements `0, 1 (--fail-on), 2, 3, 4, 5, 130` consistently. |
| FR-011 | Support optional AI explanation via provider interface | Later | Off by default; explicit opt-in, dry-run preview, strict redaction. |
| FR-012 | Load third-party plugins safely | Later | Deferred until core contracts stabilize and plugin threat model is reviewed. |

## 10. Non-functional requirements

- **Security & Safety:** Treat target repositories as untrusted input; never execute repository scripts, lifecycle hooks, Git external diff/fsmonitor hooks, or arbitrary plugin code; enforce root path containment, secret denylists, prototype-pollution guards, and output sanitization.
- **Privacy:** Zero network requests and zero telemetry in core mode.
- **Determinism:** Identical repository state, options, and tool/analyzer versions must yield byte-identical normalized JSON output.
- **Performance:** Bounded file size, total file count, total bytes, AST complexity, and worker concurrency; support `Ctrl+C` cancellation.
- **Portability:** Support Node.js `>= 20` LTS on Windows, macOS, and Linux.
- **Accessibility:** Readable terminal output with color-independent labels and `--no-color`.
- **Maintainability:** TypeScript `strict: true`, clean inward dependencies, and **<= 300 lines per source/test file**.

## 11. Success metrics

- Fixture pass rate across positive, negative, edge-case, determinism, and security/safety suites.
- False-positive and false-negative tracking per rule (`CHANGE-001`, `IMPACT-001`, `CONFIG-001`, `API-001`, `DOCS-001`).
- Median execution time on small/medium/large JS/TS benchmark repositories.
- 100% of emitted findings backed by structured evidence and explicit limitations.

Do not publish quantitative accuracy claims until reproducible benchmark scripts and methodology are committed in the repository.

## 12. MVP release acceptance criteria

- `analyze`, `compare`, and `report` work end-to-end as specified in [CLI Specification](../specs/CLI-SPECIFICATION.md).
- Analysis is read-only and offline by default.
- All security tests pass (path escape, Windows junction/reserved names, Git option/config injection, secret leakage, config/JSON hardening, ANSI/Markdown sanitization, resource caps).
- Unsupported syntax is reported honestly in limitations/warnings.
- Unit, integration, determinism, and CLI E2E suites pass on Windows, macOS, and Linux.
- Every file under `src/` and `tests/` complies with the `<= 300`-line limit.
