---
description: Engineering, security, workflow, and file-size rules for DevTrace development.
---

# DevTrace Engineering Rules

All work in `DevTrace` (`https://github.com/ardenpratamamaskuri404/DevTrace`) must follow these rules without exception.

## 1. Security First (Priority #1)

- **Read-only & offline core:** Never execute analyzed repository code, npm lifecycle scripts, build scripts, or arbitrary plugins. Core commands must make zero outbound network requests.
- **Git command safety:** Invoke `git` only via `spawn`/`execFile` with explicit argument arrays and `shell: false`.
  - Reject refs starting with `-` and pass `--end-of-options` (where supported) plus `--` before file paths.
  - Disable untrusted repo hooks/drivers: `--no-ext-diff`, `--no-textconv`, `-c core.fsmonitor=false`, `-c diff.external=`, `-c protocol.ext.allow=never`.
  - Enforce timeouts, output `maxBuffer` limits, and kill child processes on cancellation.
- **Filesystem containment:** Canonicalize (`realpath`) project root, verify `lstat` before reads, and enforce root boundaries. Block symlink/Windows junction escapes and OS-reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`).
- **Hard secret denylist:** Never read contents of `.env`, `.env.*`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `id_rsa*`, `id_ed25519*`, `.npmrc`, `.pypirc`, `.netrc`, or `credentials*.json`—even if `--include` or repo config matches them.
- **Untrusted config & JSON input:** Treat `devtrace.config.json` and `report --input` JSON as untrusted. Reject unknown keys and prototype-pollution keys (`__proto__`, `constructor`, `prototype`). Repo-local config must never raise limits above hard security ceilings or disable secret protections.
- **Safe output & redaction:** Redact tokens, JWTs, `Bearer` headers, key blocks, and `user:pass@` URLs in all findings/logs. Sanitize ANSI escape codes and unsafe Markdown/HTML payloads. Refuse `--output` writes through symlinks or into `.git/`, and require `--force` to overwrite existing files.

## 2. File Size & Modularity

- **300-line hard limit:** Every source file under `src/` and every test file under `tests/` must be **<= 300 lines**.
- If a file approaches 300 lines, split cohesive responsibilities into focused modules/helpers before committing.

## 3. Architecture & Language Standards

- **Runtime & language:** Node.js `>= 20` LTS, TypeScript with `strict: true`.
- **Dependency direction:** Keep `domain/` pure and free of CLI, Git, or filesystem dependencies (`CLI -> Application -> Domain <- Infrastructure`).
- **Determinism:** Sort paths (POSIX `/` normalized), findings, and evidence consistently across Windows, macOS, and Linux.
- **Honest limitations:** Never fabricate evidence or claim runtime certainty from static analysis.

## 4. Git, Commit, and Pull Request Workflow

- Work on focused branches from `main` (`feat/...`, `fix/...`, `docs/...`, `test/...`, `chore/...`) aligned with [docs/product/ROADMAP.md](docs/product/ROADMAP.md).
- Commit per logical change or file unit with clear conventional commit messages (e.g., `feat(cli): ...`, `fix(git): ...`, `docs(security): ...`) so progress is traceable.
- Open a Pull Request for each milestone/task using [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md) after type-checks, lint, security/safety tests, and `<= 300`-line checks pass.
- **Branch cleanup after PR merge:** Once a Pull Request is merged into `main`, switch back to `main`, pull updates, and delete the finished feature branch both locally and on `origin` before starting the next feature branch.
