# Security Policy

Security is DevTrace's **top priority**. Every target repository, configuration file, and report `--input` JSON must be treated as untrusted input.

## 1. Core security objectives

- **Read-only analysis:** never modify analyzed source files, `.git/`, or repository state.
- **Zero target code execution:** never execute project scripts, `npm install`, lifecycle hooks, Git external diff/fsmonitor drivers, or untrusted plugins.
- **Zero shell interpolation:** never pass user or repository data through a shell.
- **Offline by default:** core commands never make outbound network requests.
- **Zero secret disclosure:** block secret files from being read and redact credentials in all outputs/logs.
- **Bounded resource usage:** prevent DoS through strict file, scan, AST, and process limits.

## 2. Threat model

### Protected assets
- Developer machine, shell session, and local filesystem outside `projectRoot`.
- User credentials, `.env` secrets, SSH/signing keys, and environment variables.
- Repository integrity and generated report outputs.
- Optional post-MVP AI provider credentials.

### Threats & attack vectors
1. **Malicious Git metadata / hooks:** `.git/config` `core.fsmonitor`, `diff.external`, `.gitattributes` `textconv`, or `protocol.ext`.
2. **Git option/argument injection:** `--base --upload-pack=...` or filenames starting with `-`.
3. **Path traversal & symlink escapes:** `../` traversal, POSIX symlinks, Windows directory junctions/reparse points, symlink loops, and Windows reserved device names (`CON`, `NUL`, etc.).
4. **Symlink overwrite via `--output`:** tricking `devtrace` into writing over `~/.ssh/authorized_keys` or `.git/hooks/*`.
5. **Secret leakage:** reading `.env*`, keys, certificates, or emitting credentials inside `package.json` URLs, source excerpts, or error messages.
6. **Untrusted config / JSON abuse:** malicious `devtrace.config.json` raising resource limits or injecting `__proto__`/`constructor`/`prototype` keys.
7. **Resource exhaustion (DoS):** huge files, 100k+ file-count bombs, deeply nested/minified JS ASTs, catastrophic ReDoS regexes, or unbounded Git stdout.
8. **Output injection:** ANSI terminal escape sequences (`\x1b[...]`) or Markdown/HTML injection in malicious filenames or package names.
9. **Post-MVP threats:** malicious third-party plugins and prompt injection inside repository text sent to optional AI providers.

## 3. Mandatory safeguards

### Filesystem & containment
- Canonicalize `projectRoot` once using `fs.realpath`.
- Check `fs.lstat` before every file/directory traversal; reject symlinks and Windows junctions/reparse points escaping `projectRoot` (or disable symlink following by default).
- Verify `fs.realpath(target)` remains prefixed by `projectRoot + path.sep`.
- Reject/skip Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`) before opening.
- Enforce non-overridable secret-file content-read denylist: `.env`, `.env.*`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `id_rsa*`, `id_ed25519*`, `id_ecdsa*`, `.npmrc`, `.pypirc`, `.netrc`, `credentials*.json`, `*secret*.json`.
- Enforce aggregate caps (`maxFileSizeBytes <= 5 MiB`, total scanned files `<= 20,000`, total bytes read `<= 128 MiB`, directory depth `<= 40`).

### Output file writes (`--output`)
- Never overwrite existing files unless `--force` is supplied.
- Reject `--output` targets inside `.git/` or targets whose `lstat` is a symlink.
- Write atomically where supported (write temp file with restrictive permissions + rename, or `O_EXCL` create).

### Process execution (`git` only)
- Invoke only `git` via `spawn`/`execFile` with fixed argument arrays and `shell: false`.
- Validate all ref inputs (reject empty refs, control characters, or refs starting with `-`).
- Pass `--end-of-options` (where supported) and `--` before file paths.
- Neutralize untrusted `.git/config` execution vectors: `-c core.fsmonitor=false`, `-c diff.external=`, `-c protocol.ext.allow=never`, `--no-ext-diff`, `--no-textconv`.
- Enforce timeouts, output `maxBuffer` limits, and `SIGINT`/`SIGTERM` child cleanup.

### Parsing, config & JSON hardening
- Use syntax-only TypeScript AST parsing (`createSourceFile`); never evaluate JS or config expressions.
- Enforce AST traversal depth and node-count budgets per file.
- Use linear-time / ReDoS-safe glob and redaction matching.
- Parse `devtrace.config.json` and `report --input` with bounded size/depth and strip/reject `__proto__`, `constructor`, and `prototype`.
- Enforce hard security ceilings regardless of repository `devtrace.config.json` values.

### Output sanitization & redaction
- Redact `user:pass@` URL credentials, API keys (`ghp_`, `sk-`, `AKIA`, etc.), JWTs, `Bearer` headers, and private-key blocks in findings, metadata, and error strings.
- Never print `process.env` values.
- Strip control characters / ANSI escapes before terminal printing; escape unsafe Markdown/HTML constructs in Markdown reports.

### Future AI & Plugins (Deferred)
- **AI:** off by default, explicit opt-in, dry-run payload preview, minimal sanitized payloads, prompt-injection delimiting, never execute AI-suggested commands/patches.
- **Plugins:** disabled in MVP; future plugins execute with user privileges unless a verified isolation sandbox is built and threat-modeled first.

## 4. Vulnerability reporting

Do not disclose exploitable vulnerability details in public issues before maintainers can investigate and patch them. Report vulnerabilities privately via GitHub's private vulnerability reporting on `https://github.com/ardenpratamamaskuri404/DevTrace` or the maintainer contact in [.github/SECURITY.md](../../.github/SECURITY.md).

## 5. Pre-release security review checklist

Before every release:
- Audit npm dependencies and lockfile (`npm audit`, license review).
- Run full unit, integration, E2E, and security/safety suites on Windows, macOS, and Linux.
- Verify `npm pack --dry-run` contains no secrets or local artifacts.
- Review all `execFile`/`spawn` calls, path-containment helpers, and redaction filters.
- Confirm every source/test file adheres to the `<= 300`-line modularity cap.
