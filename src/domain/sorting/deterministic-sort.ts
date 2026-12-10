import type { FailOnThreshold } from "../models/analysis-result.js";
import type { ChangedFile } from "../models/changes.js";
import type { Evidence, Finding, Severity, SkippedFile } from "../models/finding.js";

export const SEVERITY_RANK: Readonly<Record<Severity, number>> = {
  info: 0,
  low: 1,
  medium: 2,
  high: 3
};

/**
 * Locale-independent code-unit string comparator for cross-platform determinism.
 */
export function compareCodeUnits(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

export function meetsSeverityThreshold(
  severity: Severity,
  threshold: FailOnThreshold
): boolean {
  return SEVERITY_RANK[severity] >= SEVERITY_RANK[threshold];
}

export function sortEvidence(evidence: readonly Evidence[]): Evidence[] {
  return [...evidence].sort((a, b) => {
    return (
      compareCodeUnits(a.path, b.path) ||
      (a.line ?? 0) - (b.line ?? 0) ||
      (a.column ?? 0) - (b.column ?? 0) ||
      compareCodeUnits(a.kind, b.kind) ||
      compareCodeUnits(a.symbol ?? "", b.symbol ?? "")
    );
  });
}

export function sortFindings(findings: readonly Finding[]): Finding[] {
  return findings
    .map((finding) => ({
      ...finding,
      paths: [...finding.paths].sort(compareCodeUnits),
      evidence: sortEvidence(finding.evidence)
    }))
    .sort((a, b) => {
      return (
        SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
        compareCodeUnits(a.ruleId, b.ruleId) ||
        compareCodeUnits(a.paths[0] ?? "", b.paths[0] ?? "") ||
        compareCodeUnits(a.id, b.id)
      );
    });
}

export function sortChanges(changes: readonly ChangedFile[]): ChangedFile[] {
  return [...changes].sort((a, b) => {
    return (
      compareCodeUnits(a.path, b.path) ||
      compareCodeUnits(a.status, b.status) ||
      compareCodeUnits(a.oldPath ?? "", b.oldPath ?? "")
    );
  });
}

export function sortSkippedFiles(skipped: readonly SkippedFile[]): SkippedFile[] {
  return [...skipped].sort((a, b) => {
    return compareCodeUnits(a.path, b.path) || compareCodeUnits(a.reason, b.reason);
  });
}
