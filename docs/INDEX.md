# Documentation Index

Dokumentasi DevTrace disusun berdasarkan folder topik agar mudah dinavigasi oleh pengguna maupun kontributor.

## Root & Governance
- [README](../README.md) — Gambaran umum proyek, prinsip produk, dan quick start
- [Engineering Rules](../AGENTS.md) — Aturan wajib keamanan, batas `<= 300` baris/file, arsitektur, dan alur PR
- [Contributing](../CONTRIBUTING.md) — Panduan setup, branch/commit, dan Pull Request checklist
- [Governance](../GOVERNANCE.md) & [Support](../SUPPORT.md)

## `docs/product/` — Visi, Kebutuhan, & Peta Jalan
| Document | Purpose |
|---|---|
| [Product Requirements (PRD)](product/PRODUCT-REQUIREMENTS.md) | Masalah, target pengguna, scope MVP, `FR-001`..`FR-012`, dan acceptance criteria |
| [Roadmap](product/ROADMAP.md) | Rencana kerja Phase 0–6 per PR milestone beserta exit criteria |
| [Versioning](product/VERSIONING.md) | Kebijakan SemVer, compatibility surfaces, depresiasi, dan release checklist |

## `docs/architecture/` — Desain Sistem, Domain, & Pipeline
| Document | Purpose |
|---|---|
| [Architecture](architecture/ARCHITECTURE.md) | Layer modular monolith, batas `<= 300` baris/file, arah dependency, dan runtime flow |
| [Core Concepts](architecture/CORE-CONCEPTS.md) | Kosakata domain (`AnalysisResult`, `Finding`, `Evidence`, `ChangeSet`, `Scope`) |
| [Analysis Pipeline](architecture/ANALYSIS-PIPELINE.md) | Tahapan discovery, Git adapter aman, filter/denylist, AST parser, module resolver, dan rules |

## `docs/specs/` — Kontrak Publik CLI & Output
| Document | Purpose |
|---|---|
| [CLI Specification](specs/CLI-SPECIFICATION.md) | Perintah `analyze`, `compare`, `report`, opsi, exit codes, precedence & keamanan config |
| [Report Format](specs/REPORT-FORMAT.md) | Kontrak JSON (`schemaVersion: "1.0"`), skema finding, sanitasi, dan section Markdown |
| [Supported Syntax & Limitations](specs/SUPPORTED-SYNTAX.md) | Matriks sintaks impor/ekspor JS/TS yang didukung, aturan resolusi modul, dan batasan statis |

## `docs/security/` — Keamanan & Privasi (Prioritas No. 1)
| Document | Purpose |
|---|---|
| [Security Policy](security/SECURITY.md) | Threat model dan safeguard (Git, filesystem/Windows, parser, config, redaction, output) |
| [Privacy Policy](security/PRIVACY.md) | Jaminan offline-first, larangan baca `.env`/secret files, dan kebijakan layanan eksternal |

## `docs/testing/` — Verifikasi & Quality Gates
| Document | Purpose |
|---|---|
| [Testing Strategy](testing/TESTING.md) | Test pyramid, adversarial security tests, fixture matrix, determinism, dan CI matrix |

## `docs/extensions/` — Rencana Pasca-MVP
| Document | Purpose |
|---|---|
| [Plugin System](extensions/PLUGIN-SYSTEM.md) | Desain API plugin Phase 5, trust model, dan kebijakan larangan eksekusi di MVP |
| [AI Integration](extensions/AI-INTEGRATION.md) | Desain `ExplanationProvider` Phase 6, opt-in, minimisasi data, dan anti prompt-injection |
