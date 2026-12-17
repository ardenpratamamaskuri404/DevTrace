import {
  REPORT_SCHEMA_VERSION,
  compareCodeUnits,
  sortChanges,
  sortEvidence,
  sortFindings,
  sortSkippedFiles,
  type AnalysisResult,
  type AnalyzerInfo,
  type Finding
} from "../../domain/index.js";
import { redactSecrets, sanitizeSingleLineText } from "../../shared/security/index.js";

function clean(value: string): string {
  return redactSecrets(sanitizeSingleLineText(value));
}

function sortAnalyzers(analyzers: readonly AnalyzerInfo[]): AnalyzerInfo[] {
  return [...analyzers]
    .map((item) => ({
      id: clean(item.id),
      version: clean(item.version)
    }))
    .sort((a, b) => compareCodeUnits(a.id, b.id) || compareCodeUnits(a.version, b.version));
}

function normalizeFinding(finding: Finding): Finding {
  return {
    id: clean(finding.id),
    ruleId: clean(finding.ruleId),
    title: clean(finding.title),
    description: clean(finding.description),
    severity: finding.severity,
    confidence: finding.confidence,
    impact: finding.impact,
    paths: [...new Set(finding.paths.map((p) => clean(p)))].sort(compareCodeUnits),
    evidence: sortEvidence(
      finding.evidence.map((ev) => ({
        kind: ev.kind,
        path: clean(ev.path),
        ...(ev.line !== undefined ? { line: ev.line } : {}),
        ...(ev.column !== undefined ? { column: ev.column } : {}),
        ...(ev.symbol !== undefined ? { symbol: clean(ev.symbol) } : {}),
        detail: clean(ev.detail)
      }))
    ),
    recommendation: clean(finding.recommendation),
    limitations: finding.limitations.map((item) => clean(item))
  };
}

/**
 * Produces a canonical, deterministically ordered, secret-redacted `AnalysisResult`
 * conforming to `schemaVersion: "1.0"`.
 */
export function normalizeAnalysisResult(result: AnalysisResult): AnalysisResult {
  const analyzers = sortAnalyzers(result.analyzers);
  const changes = sortChanges(
    result.changes.map((c) => ({
      path: clean(c.path),
      status: c.status,
      ...(c.oldPath !== undefined ? { oldPath: clean(c.oldPath) } : {}),
      changeSource: c.changeSource,
      binary: c.binary
    }))
  );
  const findings = sortFindings(result.findings.map(normalizeFinding));
  const skippedFiles = sortSkippedFiles(
    result.skippedFiles.map((s) => ({
      path: clean(s.path),
      reason: s.reason
    }))
  );
  const warnings = [...new Set(result.warnings.map((w) => clean(w)))].sort(compareCodeUnits);
  const limitations = [...new Set(result.limitations.map((l) => clean(l)))];

  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    tool: {
      name: clean(result.tool.name),
      version: clean(result.tool.version)
    },
    analyzers,
    project: {
      root: ".",
      name: clean(result.project.name),
      gitRepository: result.project.gitRepository
    },
    scope: {
      kind: result.scope.kind,
      base: result.scope.base !== null ? clean(result.scope.base) : null,
      target: result.scope.target !== null ? clean(result.scope.target) : null,
      include: result.scope.include.map((p) => clean(p)),
      exclude: result.scope.exclude.map((p) => clean(p)),
      maxFileSizeBytes: result.scope.maxFileSizeBytes,
      relationshipDepth: result.scope.relationshipDepth
    },
    summary: {
      changedFiles: changes.length,
      findings: findings.length,
      skippedFiles: skippedFiles.length
    },
    changes,
    findings,
    skippedFiles,
    warnings,
    limitations
  };
}

/**
 * Serializes an `AnalysisResult` to deterministic, canonical pretty-printed JSON.
 */
export function serializeAnalysisResultJson(result: AnalysisResult): string {
  const normalized = normalizeAnalysisResult(result);
  return `${JSON.stringify(normalized, null, 2)}\n`;
}
