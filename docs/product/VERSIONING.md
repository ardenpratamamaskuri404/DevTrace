# Versioning and Compatibility

## 1. Semantic Versioning

DevTrace follows Semantic Versioning (`MAJOR.MINOR.PATCH`) starting from `1.0.0`:

- **MAJOR:** breaking changes to CLI commands/flags, configuration schema, JSON report schema (`schemaVersion`), analyzer/plugin APIs, or minimum Node.js LTS version.
- **MINOR:** backward-compatible features, new non-breaking rules, or optional report fields.
- **PATCH:** backward-compatible bug fixes, security patches, and documentation updates.

Before `1.0.0` (`0.x.y`), contracts may evolve between minor releases, but breaking changes must be documented in `CHANGELOG.md` and release notes.

## 2. Compatibility surfaces

Track compatibility explicitly across:
- CLI commands, flags, and exit codes (`0, 1, 2, 3, 4, 5, 130`).
- `devtrace.config.json` schema (`"version": 1`).
- JSON report contract (`"schemaVersion": "1.0"`).
- Internal/future analyzer and plugin interfaces.
- Supported Node.js LTS versions (`>= 20` LTS).

## 3. Deprecation policy

Before removing a stable option or field:
1. Mark it deprecated in documentation and CLI help.
2. Document the replacement path.
3. Emit a non-fatal deprecation warning where appropriate (without corrupting `--json` stdout).
4. Remove only in the next major version, unless an urgent security vulnerability requires faster removal.

## 4. Release checklist

- Update package version and `CHANGELOG.md`.
- Complete the pre-release security checklist in [Security Policy](../security/SECURITY.md).
- Verify all unit, integration, determinism, security, and E2E tests pass on Windows, macOS, and Linux.
- Verify every source/test file respects the `<= 300`-line rule.
- Inspect `npm pack --dry-run` contents to ensure no secrets, scratch files, or test artifacts leak.
- Verify `README.md`, `CLI-SPECIFICATION.md`, and `--help` output match.
- Tag release in Git and publish release notes.
