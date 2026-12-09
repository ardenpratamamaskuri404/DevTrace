# Contributing to DevTrace

Thank you for considering a contribution.

DevTrace is an independent open-source project. Contributions of code, tests, documentation, issue triage, examples, and design feedback are welcome.

## Before you start

1. Read the README and relevant architecture documents.
2. Search existing issues and pull requests.
3. For substantial changes, open an issue or discussion first.
4. Do not include secrets, private repository data, or copyrighted material you do not have permission to contribute.

## Development setup

Requirements: Node.js `>= 20` LTS and npm.

```bash
git clone https://github.com/ardenpratamamaskuri404/DevTrace.git
cd DevTrace
npm install
npm run build
npm test
```

The scripts are targets for the initial implementation and will be verified in CI as the project is scaffolded.

## Branch, commit, and Pull Request workflow

Every code or documentation change should go through a clean, traceable process so project progress is easy to review:

1. Fork or branch from `main` using a descriptive branch name:
   - `feat/<short-topic>` for new capabilities
   - `fix/<short-topic>` for bug fixes
   - `docs/<short-topic>` for documentation updates
   - `test/<short-topic>` for fixture or test additions
   - `chore/<short-topic>` for tooling, CI, or dependency maintenance
2. Keep each PR focused on a single milestone or task from [the Roadmap](docs/product/ROADMAP.md).
3. Commit per logical change or file unit with clear, conventional commit messages (e.g., `feat(cli): add argument parser`, `fix(git): disable external diff drivers`, `docs(security): document symlink checks`). Avoid bundling unrelated changes into a single commit.
4. Run formatting, linting, type checks, and tests locally before opening a Pull Request.
5. Update relevant documentation when behavior, CLI options, or schemas change.
6. Open a Pull Request targeting `main` using `.github/PULL_REQUEST_TEMPLATE.md` with context, rationale, security considerations, and test evidence.
7. Once the Pull Request is merged into `main`, sync your local `main` branch and delete the merged feature branch (both locally and on remote) before starting the next task.

## Code and security expectations

- **300-line file limit:** Keep every source file under `src/` (and individual test files under `tests/`) at **at most 300 lines**. If a module approaches 300 lines, split cohesive responsibilities into smaller, well-named modules or helpers before submitting a PR.
- **Security first:**
  - Never execute analyzed repository code, npm lifecycle scripts, or external diff/hook commands.
  - Use `spawn`/`execFile` with explicit argument arrays and `shell: false`; always pass `--` before file paths and validate Git refs against option injection.
  - Enforce project-root containment (`lstat` + `realpath`) and block reading secret files (`.env*`, private keys, certificates, credentials).
  - Sanitize untrusted repository strings before rendering terminal output or Markdown reports.
- **TypeScript & architecture:**
  - Use TypeScript strict mode (`strict: true`).
  - Keep `domain/` independent of CLI, Git, and filesystem libraries (see [Architecture](docs/architecture/ARCHITECTURE.md)).
  - Keep output deterministic across Windows, macOS, and Linux.
  - Attach evidence and limitations to every finding; treat unsupported syntax honestly.
  - Avoid adding dependencies for trivial functionality; every new dependency requires security/license review.

## Analyzer and rule contributions

A new analyzer or rule should include:
- Clear problem statement.
- Stable identifier.
- Supported syntax or input scope.
- Positive and negative fixtures.
- Evidence format.
- Known limitations.
- Performance considerations.
- Documentation.

Rules must not make unsupported claims about runtime behavior.

## Pull Request checklist

- [ ] The change has a clear purpose linked to an issue or roadmap item.
- [ ] Commits are atomic and follow conventional prefixes (`feat`, `fix`, `docs`, `test`, `chore`).
- [ ] Every modified/added source file is **<= 300 lines**.
- [ ] Tests cover expected, edge, and security/safety behavior.
- [ ] No secrets or personal data are included.
- [ ] Documentation is updated.
- [ ] CLI behavior and exit codes are documented if changed.
- [ ] Security and privacy implications are considered.
- [ ] Output remains deterministic where expected.

## Review process

Maintainers may request changes, ask for tests, or close contributions that are out of scope, unsafe, unmaintainable, or inconsistent with project principles.

Be respectful and assume good intent. See CODE_OF_CONDUCT.md.
