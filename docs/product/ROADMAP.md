# Roadmap

This roadmap defines the phased delivery plan, per-milestone deliverables, and exit criteria for **DevTrace**.

Every milestone should be developed on a dedicated branch, committed atomically per logical unit, and merged via Pull Request (see [CONTRIBUTING.md](../../CONTRIBUTING.md) and [AGENTS.md](../../AGENTS.md)) with every source/test file kept at **<= 300 lines**.

## Phase 0 — Product foundation (Completed / Housekeeping)

- [x] Define local-first, offline-by-default, and AI-optional product principles.
- [x] Define modular architecture, domain model, CLI contract, and report schema.
- [x] Establish GitHub repository (`ardenpratamamaskuri404/DevTrace`).
- [x] Add MIT `LICENSE`, community files, issue templates, PR template, and `AGENTS.md` engineering rules.
- [x] Harden security, privacy, pipeline, and testing specifications.
- [ ] Confirm npm package name availability before initial public release.

## Phase 1 — CLI, configuration & CI foundation

*Goal: Bootstrap a strict TypeScript codebase with safe CLI routing, config validation, sanitization utilities, and cross-platform CI.*

- [x] **PR 1.1 — Project scaffold & quality gates:** Initialize `package.json` (`engines: >=20`), `tsconfig.json` (`strict: true`), linter/formatter, test runner, and a `<= 300`-line file check script.
- [x] **PR 1.2 — Cross-platform CI:** Add GitHub Actions workflow testing Windows, macOS, and Linux on Node.js 20 & 22 LTS.
- [x] **PR 1.3 — Core domain types & errors:** Implement framework-free models in `src/domain/models/` (`AnalysisResult`, `Finding`, `Evidence`, `ChangeSet`, `Scope`) and typed exit-code error classes (`0, 1, 2, 3, 4, 5, 130`).
- [x] **PR 1.4 — Security & sanitization primitives:** Implement ANSI/control-char stripping, Markdown escaping, secret pattern redaction, and prototype-pollution-safe JSON parsing.
- [ ] **PR 1.5 — Configuration loader & validator:** Implement `devtrace.config.json` / `--config` loading with strict schema validation, precedence rules, and non-bypassable hard security ceilings.
- [ ] **PR 1.6 — CLI router & branded terminal output:** Implement command parser (`analyze`, `compare`, `report`), `--help`, `--version`, `--no-color`, `--json`, `--quiet`, `--verbose`, logo-matched terminal banner & blue-to-violet color theme, and safe terminal logging.

*Phase 1 exit criteria:* `devtrace --help` and `--version` run across all three OSes; invalid configs/flags return exit code `2`; unit tests cover config ceilings and sanitizers.

## Phase 2 — Safe discovery, Git adapter & MVP analysis

*Goal: Read repositories safely, collect Git changes without injection/hook risk, parse JS/TS statically, and evaluate core rules.*

- [ ] **PR 2.1 — Path containment & Windows safety:** Implement canonical root resolution (`realpath`), `lstat` symlink/junction checks, POSIX path normalization, and Windows reserved device-name guards.
- [ ] **PR 2.2 — File scanner & hard secret denylist:** Implement bounded directory walker with default excludes, hard secret-file read blocklist (`.env*`, keys, certs, credentials), binary detection, and aggregate scan caps (file count, depth, bytes).
- [ ] **PR 2.3 — Safe Git adapter:** Implement `spawn`/`execFile` Git wrapper (`shell: false`, ref validation, `--`, `--no-ext-diff`, `--no-textconv`, `-c core.fsmonitor=false`, NUL-delimited `-z` parsing, timeouts, `Ctrl+C` process termination).
- [ ] **PR 2.4 — ChangeSet normalization:** Map Git working-tree, staged, untracked, renamed, copied, and deleted statuses into normalized `ChangedFile` entries; handle non-Git directories gracefully.
- [ ] **PR 2.5 — Bounded JS/TS static parser:** Extract static `import`, `export ... from`, and top-level exported declarations using the TypeScript compiler API with AST depth/node budgets and non-fatal syntax warnings.
- [ ] **PR 2.6 — Conservative module resolver & reverse index:** Resolve relative imports against normalized project-root paths, track unresolved/package specifiers, and build direct reverse-importer edges (`depth = 1`).
- [ ] **PR 2.7 — MVP rule engine:** Implement deterministic pure rules (`CHANGE-001`, `IMPACT-001`, `CONFIG-001`, `API-001`, `DOCS-001`) with strict evidence requirements and limitation annotations.

*Phase 2 exit criteria:* `devtrace analyze .` works on both Git and non-Git JS/TS fixtures; safety tests prove zero shell execution, zero `.env` reads, and clean handling of symlinks and malformed syntax.

## Phase 3 — Compare, deterministic reports & hardening

*Goal: Complete `compare` and `report`, lock down JSON/Markdown contracts, and verify full security and determinism.*

- [ ] **PR 3.1 — `compare` use case:** Support `--base`, `--target`, `--working-tree`, `--staged`, mutual-exclusivity checks, and explicit default (`HEAD` vs working tree).
- [ ] **PR 3.2 — Deterministic JSON serializer & `--input` validator:** Output `schemaVersion: "1.0"` with canonical lexicographical sorting; validate `--input` size, depth, version, and keys.
- [ ] **PR 3.3 — Sanitized Markdown reporter & safe file writer:** Render the 10-section Markdown report with ANSI/HTML escaping, atomic `--output` writes, symlink/dir-`.git/` rejection, and `--force` guard.
- [ ] **PR 3.4 — Threshold exit codes & E2E CLI suite:** Implement `--fail-on <low|medium|high>` (exit code `1`), full CLI integration tests, determinism snapshots, and security attack-fixture tests.

*Phase 3 exit criteria:* All MVP acceptance criteria in [PRD](PRODUCT-REQUIREMENTS.md) pass on Windows, macOS, and Linux CI.

## Phase 4 — Stabilization & `v1.0.0` Stable Release

*Goal: Harden real-world ergonomics, validate precision, and ship the first stable `v1.0.0` release.*

- [ ] **PR 4.1 — Fixture corpus & examples:** Add realistic JS/TS monorepo/package example fixtures and usage walkthroughs.
- [ ] **PR 4.2 — Supported syntax & limitations matrix:** Publish exact supported/unsupported JS/TS import/export syntax matrix.
- [ ] **PR 4.3 — Precision tuning & `v1.0.0` release gate:** Address false positives/negatives, run dependency/license/package dry-run security checks, verify all cross-platform CI gates, and publish `v1.0.0` stable.

## Phase 5 — Extensibility (`v1.1.0+`, Post-v1)

*Goal: Stabilize internal analyzer/rule ports and expand ecosystem support without breaking `v1.0.0` contracts.*

- [ ] Stabilize analyzer, rule, and reporter TypeScript interfaces.
- [ ] Add opt-in framework/workspace and additional language analyzers driven by validated user demand.
- [ ] Finalize versioned plugin API and complete plugin threat-model review before enabling external plugin loading.

## Phase 6 — Optional AI explanations (`v1.2.0+`, Post-v1)

*Goal: Add strictly opt-in human-friendly explanations without compromising offline deterministic core analysis.*

- [ ] Implement provider-neutral `ExplanationProvider` interface.
- [ ] Require explicit opt-in, dry-run payload preview, and strict secret redaction.
- [ ] Enforce prompt-injection delimiting and structured output validation.
- [ ] Verify core commands remain 100% offline with zero network attempts.

## Prioritization principles

1. **Security & safety** over convenience.
2. **Correctness & determinism** over feature count.
3. **Evidence quality** over impressive wording.
4. **Cross-platform behavior** over OS-specific shortcuts.
5. **Validated community needs** over speculative integrations.

## Out of scope (Not planned)

Hosted dashboards, mandatory user accounts, cloud scanning services, automatic source-code rewriting, and centralized plugin marketplaces are not part of the roadmap.
