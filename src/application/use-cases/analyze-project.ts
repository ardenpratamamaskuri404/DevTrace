import {
  buildRelationshipIndex,
  findReverseImporters
} from "../../analyzers/index.js";
import {
  REPORT_SCHEMA_VERSION,
  compareCodeUnits,
  evaluateRules,
  sortChanges,
  sortSkippedFiles,
  type AnalysisResult,
  type Finding,
  type ReverseImporterRecord,
  type SkippedFile
} from "../../domain/index.js";
import {
  resolveProjectRoot,
  scanProjectFiles
} from "../../infrastructure/filesystem/index.js";
import {
  collectRepositoryChanges,
  type CollectChangeMode
} from "../../infrastructure/git/index.js";
import {
  JS_TS_ANALYZER_ID,
  JS_TS_ANALYZER_VERSION,
  parseJsTsSource,
  type ParsedModuleInfo
} from "../../infrastructure/parsers/index.js";
import type { DevTraceConfig } from "../../shared/config/index.js";
import {
  isHardSecretDenylistedPath,
  redactSecrets,
  sanitizeSingleLineText
} from "../../shared/security/index.js";
import { computeExportDiffs } from "./export-diff.js";

export interface AnalyzeProjectInput {
  readonly targetPath: string;
  readonly config: DevTraceConfig;
  readonly toolName: string;
  readonly toolVersion: string;
  readonly mode?: CollectChangeMode;
  readonly baseRef?: string;
  readonly targetRef?: string;
  readonly requireGit?: boolean;
  readonly signal?: AbortSignal;
}

function sanitizeFinding(finding: Finding): Finding {
  return {
    ...finding,
    title: sanitizeSingleLineText(redactSecrets(finding.title)),
    description: sanitizeSingleLineText(redactSecrets(finding.description)),
    recommendation: sanitizeSingleLineText(redactSecrets(finding.recommendation)),
    paths: finding.paths.map((p) => sanitizeSingleLineText(p)),
    evidence: finding.evidence.map((ev) => ({
      ...ev,
      path: sanitizeSingleLineText(ev.path),
      ...(ev.symbol !== undefined
        ? { symbol: sanitizeSingleLineText(redactSecrets(ev.symbol)) }
        : {}),
      detail: sanitizeSingleLineText(redactSecrets(ev.detail))
    })),
    limitations: finding.limitations.map((l) => sanitizeSingleLineText(l))
  };
}

/**
 * Executes the read-only, offline DevTrace analysis pipeline and returns a
 * deterministic, secret-redacted `AnalysisResult`.
 */
export async function analyzeProject(input: AnalyzeProjectInput): Promise<AnalysisResult> {
  const root = await resolveProjectRoot(input.targetPath);
  const collected = await collectRepositoryChanges({
    canonicalRoot: root.canonicalRoot,
    mode: input.mode ?? "working-tree",
    ...(input.baseRef !== undefined ? { baseRef: input.baseRef } : {}),
    ...(input.targetRef !== undefined ? { targetRef: input.targetRef } : {}),
    ...(input.requireGit !== undefined ? { requireGit: input.requireGit } : {}),
    ...(input.signal !== undefined ? { signal: input.signal } : {})
  });

  const scan = await scanProjectFiles({
    canonicalRoot: root.canonicalRoot,
    include: input.config.include,
    exclude: input.config.exclude,
    maxFileSizeBytes: input.config.maxFileSizeBytes,
    ...(input.signal !== undefined ? { signal: input.signal } : {})
  });

  const parsedModules: ParsedModuleInfo[] = [];
  const parsedByPath = new Map<string, ParsedModuleInfo>();
  const warnings: string[] = [...collected.warnings, ...scan.warnings];
  let totalDynamicImports = 0;
  let totalDynamicRequires = 0;

  for (const file of scan.files) {
    const parsed = parseJsTsSource({ filePath: file.path, content: file.content });
    parsedModules.push(parsed);
    parsedByPath.set(file.path, parsed);
    totalDynamicImports += parsed.dynamicImportCount;
    totalDynamicRequires += parsed.dynamicRequireCount;
    warnings.push(...parsed.warnings);
  }

  const index = buildRelationshipIndex(parsedModules);
  const reverseImportersByTarget = new Map<string, readonly ReverseImporterRecord[]>();
  const depth = input.config.analysis.relationshipDepth;

  for (const changed of collected.changes) {
    const matches = findReverseImporters(index, changed.path, depth);
    if (matches.length > 0) {
      reverseImportersByTarget.set(
        changed.path,
        matches.map((m) => ({
          importer: m.importer,
          via: m.via,
          depth: m.depth,
          specifier: m.edge.specifier,
          line: m.edge.line,
          column: m.edge.column
        }))
      );
    }
  }

  const exportDiffs = await computeExportDiffs({
    gitTopLevel: collected.gitTopLevel,
    canonicalRoot: root.canonicalRoot,
    baseRef: collected.base,
    targetRef: collected.target,
    changes: collected.changes,
    parsedByPath,
    maxFileSizeBytes: input.config.maxFileSizeBytes,
    ...(input.signal !== undefined ? { signal: input.signal } : {})
  });

  const findings = evaluateRules({
    changes: collected.changes,
    reverseImportersByTarget,
    exportDiffs,
    relationshipDepth: depth
  }).map(sanitizeFinding);

  const secretSkippedFromChanges: SkippedFile[] = collected.changes
    .filter((c) => isHardSecretDenylistedPath(c.path))
    .map((c) => ({ path: c.path, reason: "secret-denylist" }));

  const skippedMap = new Map<string, SkippedFile>();
  for (const s of [...scan.skippedFiles, ...secretSkippedFromChanges]) {
    skippedMap.set(`${s.path}:${s.reason}`, s);
  }
  const skippedFiles = sortSkippedFiles([...skippedMap.values()]);

  const limitations: string[] = [
    "Static analysis covers supported JS/TS import/export syntax only and does not prove runtime behavior."
  ];
  if (totalDynamicImports > 0 || totalDynamicRequires > 0) {
    limitations.push(
      `Skipped ${String(totalDynamicImports)} dynamic import() and ${String(totalDynamicRequires)} computed require() expression(s) that cannot be resolved statically.`
    );
  }
  if (index.unresolvedImports.length > 0) {
    limitations.push(
      `${String(index.unresolvedImports.length)} relative import specifier(s) could not be resolved within project scope.`
    );
  }
  if (!collected.gitRepository) {
    limitations.push("Git metadata unavailable; change-based rules could not compare revisions.");
  }

  const changes = sortChanges(collected.changes);
  const cleanWarnings = [...new Set(warnings.map((w) => sanitizeSingleLineText(redactSecrets(w))))].sort(
    compareCodeUnits
  );

  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    tool: { name: input.toolName, version: input.toolVersion },
    analyzers: [{ id: JS_TS_ANALYZER_ID, version: JS_TS_ANALYZER_VERSION }],
    project: {
      root: ".",
      name: root.projectName,
      gitRepository: collected.gitRepository
    },
    scope: {
      kind: collected.scopeKind,
      base: collected.base,
      target: collected.target,
      include: [...input.config.include],
      exclude: [...input.config.exclude],
      maxFileSizeBytes: input.config.maxFileSizeBytes,
      relationshipDepth: depth
    },
    summary: {
      changedFiles: changes.length,
      findings: findings.length,
      skippedFiles: skippedFiles.length
    },
    changes,
    findings,
    skippedFiles,
    warnings: cleanWarnings,
    limitations
  };
}
