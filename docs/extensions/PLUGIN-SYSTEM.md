# Plugin System (Post-MVP / Deferred)

## Status

**Planned for Phase 5; strictly disabled in MVP.**

Core analysis contracts, domain models, and security boundaries must stabilize before introducing third-party executable code.

## 1. Intended extension points

A future plugin API will allow contributors to register:
- Language analyzers (beyond built-in JS/TS).
- Framework-specific rules.
- Custom report formatters.
- Opt-in metadata providers.

## 2. Design & security principles

- Explicit installation and user opt-in per plugin (never auto-discovered from analyzed target repositories).
- Versioned plugin API (`apiVersion`) validated prior to activation.
- Declared capability permissions (filesystem, analyzer, reporter; zero implicit network/shell access).
- Zero automatic network downloads during analysis.
- Isolated error boundaries so plugin failures cannot corrupt core deterministic findings.

## 3. Illustrative TypeScript contract

```ts
export interface DevTracePlugin {
  id: string;
  version: string;
  apiVersion: string;
  displayName: string;
  capabilities: string[];
  register(context: PluginContext): void | Promise<void>;
}

export interface PluginContext {
  registerAnalyzer(analyzer: Analyzer): void;
  registerRule(rule: Rule): void;
  registerReporter?(reporter: Reporter): void;
}
```

Final interfaces will be frozen only after Phase 4 domain types stabilize.

## 4. Trust model

A Node.js plugin running in-process executes with the privileges of the current user. Never claim a plugin is "sandboxed" unless a verified OS/VM/worker isolation boundary is implemented and audited.

Before activation, DevTrace must:
- Display plugin name, source, version, and declared capabilities.
- Require explicit user enablement in user/global configuration (never from an untrusted repo's `devtrace.config.json`).
- Verify package integrity where supported and provide one-step disable/removal.

## 5. MVP policy

Until Phase 5 is implemented and threat-modeled:
- All analyzers and rules live inside this repository.
- Never `import()` or `require()` modules from an analyzed repository.
- Never execute `package.json` scripts or third-party plugin code.
