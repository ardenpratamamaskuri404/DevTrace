# Privacy Policy

## 1. Default offline & local-first behavior

In core MVP mode:
- All analysis runs locally on the developer's machine.
- No account, API key, or cloud registration is required.
- Zero telemetry, analytics, or crash reports are collected or transmitted.
- Zero source code or repository metadata is uploaded.
- Zero outbound network requests are performed by `analyze`, `compare`, or `report`.

## 2. Files accessed

DevTrace reads only within the canonicalized `projectRoot` (plus explicit `--config` / `--input` files requested by the user):
- Supported JS/TS source files within configured scope and budgets.
- Git metadata and diffs via safe local `git` plumbing commands.
- Supported manifests (`package.json`, `tsconfig*.json`) for rule evaluation (e.g., `CONFIG-001`), with credential redaction on URLs/fields.

### Secret file prohibition
DevTrace must **never** read the contents of `.env`, `.env.*`, private keys (`*.pem`, `*.key`, `id_rsa*`, `id_ed25519*`), certificates, `.npmrc`, `.netrc`, or credential files during ordinary analysis—even if matched by `--include` globs.

## 3. Files written

- By default, results are printed to `stdout` and nothing is written to disk.
- Output files are written only when the user explicitly supplies `--output <file>` (and `--force` if overwriting).
- No cache or temporary state is persisted inside the analyzed repository.

## 4. Optional external services (Post-MVP)

If optional AI explanation providers are added in Phase 6:
- They remain strictly disabled by default and require explicit opt-in per invocation or user setting.
- Display the destination provider and exact minimized payload via dry-run preview before transmission.
- Never transmit full repositories, `.env` values, secrets, or ignored files.
- Provide clear CLI/config flags to disable external integrations globally.

## 5. Accuracy of privacy claims

Never claim DevTrace is "100% private" or "zero network" for modes where optional AI or external providers are explicitly enabled. Always document network behavior per command and mode.
