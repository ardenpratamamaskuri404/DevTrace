<p align="center">
  <img src="assets/DevTrace-logo.png" alt="DevTrace — Understand Changes. Predict Impact." width="520" />
</p>

# DevTrace

**Understand Changes. Predict Impact.**

DevTrace is an open-source, local-first command-line tool that helps developers understand software changes, inspect potential impact, and produce actionable change reports.

> Local-first CLI to inspect Git changes, trace static JS/TS module impact, and generate deterministic Markdown/JSON review reports—offline by default.

## Why DevTrace?

A code change rarely affects only the file being edited. A change to an exported function can affect its callers; a modified API schema can affect clients; a configuration change can alter build or runtime behavior.

DevTrace aims to make those relationships easier to inspect before changes are merged.

## Product principles

- **Local-first:** source code is analyzed on the developer's machine.
- **Offline by default:** core commands do not require an account, cloud service, or API key.
- **Evidence-based:** findings include the evidence and rule that produced them.
- **Conservative:** potential impact is labeled as potential, not presented as a proven runtime failure.
- **Read-only by default:** analysis does not modify project files.
- **AI optional:** AI may explain existing findings, but it is not required for core analysis.
- **Open and extensible:** contributors can improve analyzers, rules, reporters, and documentation.

## Planned capabilities

| Capability | Purpose | MVP |
|---|---|---|
| Project discovery | Identify supported project metadata | Yes |
| Change analysis | Inspect Git changes and project state | Yes |
| Impact hints | Find statically discoverable relationships | Limited |
| Reports | Export Markdown and JSON reports | Yes |
| History comparison | Compare two Git references or snapshots | Yes, basic |
| Plugin API | Add third-party analyzers | Later |
| AI explanations | Explain findings through an opt-in provider | Later |

## Quick start (development)

Requirements: Node.js `>= 20` LTS and npm.

```bash
git clone https://github.com/ardenpratamamaskuri404/DevTrace.git
cd DevTrace
npm install
npm run build
npm link

devtrace --help
devtrace analyze .
devtrace compare
devtrace report --format markdown
```

The commands above describe the intended CLI. They become executable as implementation lands.

## Example workflow

```bash
# Inspect the current project
devtrace analyze .

# Compare the working tree with the current branch base
devtrace compare

# Write a report without changing source files
devtrace report --format markdown --output ./devtrace-report.md
```

Exact options are defined in [CLI Specification](docs/specs/CLI-SPECIFICATION.md).

## Documentation

- [Documentation Index](docs/INDEX.md)
- [Product Requirements](docs/product/PRODUCT-REQUIREMENTS.md)
- [Architecture](docs/architecture/ARCHITECTURE.md)
- [Core Concepts](docs/architecture/CORE-CONCEPTS.md)
- [Analysis Pipeline](docs/architecture/ANALYSIS-PIPELINE.md)
- [CLI Specification](docs/specs/CLI-SPECIFICATION.md)
- [Report Format](docs/specs/REPORT-FORMAT.md)
- [Plugin System](docs/extensions/PLUGIN-SYSTEM.md)
- [Optional AI Integration](docs/extensions/AI-INTEGRATION.md)
- [Security](docs/security/SECURITY.md)
- [Privacy](docs/security/PRIVACY.md)
- [Testing Strategy](docs/testing/TESTING.md)
- [Roadmap](docs/product/ROADMAP.md)
- [Contributing](CONTRIBUTING.md)
- [Governance](GOVERNANCE.md)
- [Versioning](docs/product/VERSIONING.md)

## Scope and limitations

DevTrace is not a full program verifier, runtime monitor, penetration-testing tool, or replacement for unit/integration tests, linters, type checkers, or dedicated security scanners. Static analysis can miss behavior that depends on runtime data, dynamic imports, reflection, generated code, or external systems.

Findings should be treated as review guidance and validated with the project's normal test and review process.

## License

MIT. See [LICENSE](LICENSE).
