# Optional AI Integration (Post-MVP / Deferred)

## Status

**Planned for Phase 6; not required for MVP.**

DevTrace's core value is deterministic, offline static analysis. AI is strictly an optional presentation/explanation layer and must never be treated as ground truth for dependency existence or change safety.

## 1. Intended use

When explicitly opted in by the user, AI may:
- Explain deterministic findings in plain language.
- Summarize an existing `AnalysisResult`.
- Suggest review questions or test-checklist ideas derived from collected evidence.

## 2. Provider-neutral architecture

```ts
export interface ExplanationProvider {
  explain(input: {
    finding: Finding;
    evidence: Evidence[];
    projectContext?: SanitizedProjectContext;
  }): Promise<Explanation>;
}
```

The application layer depends solely on `ExplanationProvider`, keeping core logic decoupled from vendor SDKs.

## 3. Explicit opt-in & credential safety

- Disabled by default (`analyze`, `compare`, and `report` make zero network calls).
- Requires explicit user opt-in via CLI flag/user configuration—never enabled automatically by a repository's `devtrace.config.json`.
- Provide a `--dry-run` payload preview showing exact sanitized fields before transmission.
- Never store API keys in `devtrace.config.json` or generated reports.

## 4. Data minimization

Send only:
- `ruleId`, sanitized `title`, `description`, `severity`, `confidence`, and `impact`.
- Sanitized `Evidence` records and minimal relevant symbol names.

Never send:
- Whole repositories or full source files by default.
- `.env*`, private keys, credentials, or ignored files.

## 5. Prompt-injection & output handling

Repository source comments, filenames, and README text are untrusted input that may contain prompt-injection payloads:
- Clearly delimit repository evidence blocks from system instructions.
- Never grant the model shell, filesystem, or tool-execution privileges.
- Label all model outputs clearly as **AI-generated commentary**, separate from deterministic findings.
- Never auto-apply AI-suggested patches or execute suggested commands.
- Validate response schema/size and preserve deterministic reports if a provider call fails.

## 6. Offline guarantee

All core commands (`analyze`, `compare`, `report`) must pass automated offline tests verifying zero outbound network attempts when AI is not explicitly invoked.
