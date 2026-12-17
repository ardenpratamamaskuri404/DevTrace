import {
  ReportIoError,
  type AnalysisScope,
  type AnalyzerInfo,
  type ChangeSource,
  type ChangeStatus,
  type ChangedFile,
  type Confidence,
  type Evidence,
  type EvidenceKind,
  type Finding,
  type ImpactLevel,
  type ProjectInfo,
  type ScopeKind,
  type Severity,
  type SkippedFile,
  type SkippedReason,
  type ToolInfo
} from "../../domain/index.js";
import { isPlainObject } from "../../shared/security/index.js";

const SCOPE_KINDS = new Set<ScopeKind>(["working-tree", "staged", "commit-range", "snapshot"]);
const CHANGE_STATUSES = new Set<ChangeStatus>([
  "added",
  "modified",
  "deleted",
  "renamed",
  "copied",
  "untracked",
  "unknown"
]);
const CHANGE_SOURCES = new Set<ChangeSource>([
  "working-tree",
  "staged",
  "commit-range",
  "snapshot"
]);
const SEVERITIES = new Set<Severity>(["info", "low", "medium", "high"]);
const CONFIDENCES = new Set<Confidence>(["high", "medium", "low"]);
const IMPACTS = new Set<ImpactLevel>(["direct", "indirect", "possible", "unknown"]);
const EVIDENCE_KINDS = new Set<EvidenceKind>([
  "changed-file",
  "import-edge",
  "export-symbol",
  "manifest-field",
  "git-status",
  "config-key"
]);
const SKIPPED_REASONS = new Set<SkippedReason>([
  "secret-denylist",
  "excluded-glob",
  "binary",
  "oversized",
  "symlink-blocked",
  "reserved-name",
  "unsupported-extension",
  "budget-exceeded",
  "permission-error"
]);

export function assertAllowedKeys(
  record: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  context: string
): void {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      throw new ReportIoError(`Unexpected key "${key}" in ${context}.`);
    }
  }
}

export function requirePlainRecord(value: unknown, context: string): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new ReportIoError(`${context} must be a JSON object.`);
  }
  return value;
}

export function requireString(value: unknown, context: string): string {
  if (typeof value !== "string") {
    throw new ReportIoError(`${context} must be a string.`);
  }
  return value;
}

export function requireNonNegInt(value: unknown, context: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new ReportIoError(`${context} must be a non-negative integer.`);
  }
  return value;
}

export function requireBoolean(value: unknown, context: string): boolean {
  if (typeof value !== "boolean") {
    throw new ReportIoError(`${context} must be a boolean.`);
  }
  return value;
}

export function requireStringArray(value: unknown, context: string): string[] {
  if (!Array.isArray(value)) {
    throw new ReportIoError(`${context} must be an array of strings.`);
  }
  return value.map((item, idx) => requireString(item, `${context}[${String(idx)}]`));
}

function requireEnum<T extends string>(
  value: unknown,
  allowed: ReadonlySet<T>,
  context: string
): T {
  const str = requireString(value, context);
  if (!allowed.has(str as T)) {
    throw new ReportIoError(`${context} has invalid value "${str}".`);
  }
  return str as T;
}

export function parseToolInfo(value: unknown): ToolInfo {
  const obj = requirePlainRecord(value, "tool");
  assertAllowedKeys(obj, new Set(["name", "version"]), "tool");
  return {
    name: requireString(obj["name"], "tool.name"),
    version: requireString(obj["version"], "tool.version")
  };
}

export function parseAnalyzers(value: unknown): AnalyzerInfo[] {
  if (!Array.isArray(value)) {
    throw new ReportIoError("analyzers must be an array.");
  }
  return value.map((item, idx) => {
    const obj = requirePlainRecord(item, `analyzers[${String(idx)}]`);
    assertAllowedKeys(obj, new Set(["id", "version"]), `analyzers[${String(idx)}]`);
    return {
      id: requireString(obj["id"], `analyzers[${String(idx)}].id`),
      version: requireString(obj["version"], `analyzers[${String(idx)}].version`)
    };
  });
}

export function parseProjectInfo(value: unknown): ProjectInfo {
  const obj = requirePlainRecord(value, "project");
  assertAllowedKeys(obj, new Set(["root", "name", "gitRepository"]), "project");
  return {
    root: requireString(obj["root"], "project.root"),
    name: requireString(obj["name"], "project.name"),
    gitRepository: requireBoolean(obj["gitRepository"], "project.gitRepository")
  };
}

export function parseScope(value: unknown): AnalysisScope {
  const obj = requirePlainRecord(value, "scope");
  assertAllowedKeys(
    obj,
    new Set([
      "kind",
      "base",
      "target",
      "include",
      "exclude",
      "maxFileSizeBytes",
      "relationshipDepth"
    ]),
    "scope"
  );
  const baseVal = obj["base"];
  const targetVal = obj["target"];
  if (baseVal !== null && typeof baseVal !== "string") {
    throw new ReportIoError("scope.base must be a string or null.");
  }
  if (targetVal !== null && typeof targetVal !== "string") {
    throw new ReportIoError("scope.target must be a string or null.");
  }
  return {
    kind: requireEnum(obj["kind"], SCOPE_KINDS, "scope.kind"),
    base: baseVal,
    target: targetVal,
    include: requireStringArray(obj["include"], "scope.include"),
    exclude: requireStringArray(obj["exclude"], "scope.exclude"),
    maxFileSizeBytes: requireNonNegInt(obj["maxFileSizeBytes"], "scope.maxFileSizeBytes"),
    relationshipDepth: requireNonNegInt(obj["relationshipDepth"], "scope.relationshipDepth")
  };
}

export function parseChanges(value: unknown): ChangedFile[] {
  if (!Array.isArray(value)) {
    throw new ReportIoError("changes must be an array.");
  }
  const allowed = new Set(["path", "status", "oldPath", "changeSource", "binary"]);
  return value.map((item, idx) => {
    const label = `changes[${String(idx)}]`;
    const obj = requirePlainRecord(item, label);
    assertAllowedKeys(obj, allowed, label);
    const oldPath =
      obj["oldPath"] !== undefined ? requireString(obj["oldPath"], `${label}.oldPath`) : undefined;
    return {
      path: requireString(obj["path"], `${label}.path`),
      status: requireEnum(obj["status"], CHANGE_STATUSES, `${label}.status`),
      ...(oldPath !== undefined ? { oldPath } : {}),
      changeSource: requireEnum(obj["changeSource"], CHANGE_SOURCES, `${label}.changeSource`),
      binary: requireBoolean(obj["binary"], `${label}.binary`)
    };
  });
}

function parseEvidenceList(value: unknown, context: string): Evidence[] {
  if (!Array.isArray(value)) {
    throw new ReportIoError(`${context} must be an array.`);
  }
  const allowed = new Set(["kind", "path", "line", "column", "symbol", "detail"]);
  return value.map((item, idx) => {
    const label = `${context}[${String(idx)}]`;
    const obj = requirePlainRecord(item, label);
    assertAllowedKeys(obj, allowed, label);
    const line = obj["line"] !== undefined ? requireNonNegInt(obj["line"], `${label}.line`) : undefined;
    const column =
      obj["column"] !== undefined ? requireNonNegInt(obj["column"], `${label}.column`) : undefined;
    const symbol =
      obj["symbol"] !== undefined ? requireString(obj["symbol"], `${label}.symbol`) : undefined;
    return {
      kind: requireEnum(obj["kind"], EVIDENCE_KINDS, `${label}.kind`),
      path: requireString(obj["path"], `${label}.path`),
      ...(line !== undefined ? { line } : {}),
      ...(column !== undefined ? { column } : {}),
      ...(symbol !== undefined ? { symbol } : {}),
      detail: requireString(obj["detail"], `${label}.detail`)
    };
  });
}

export function parseFindings(value: unknown): Finding[] {
  if (!Array.isArray(value)) {
    throw new ReportIoError("findings must be an array.");
  }
  const allowed = new Set([
    "id",
    "ruleId",
    "title",
    "description",
    "severity",
    "confidence",
    "impact",
    "paths",
    "evidence",
    "recommendation",
    "limitations"
  ]);
  return value.map((item, idx) => {
    const label = `findings[${String(idx)}]`;
    const obj = requirePlainRecord(item, label);
    assertAllowedKeys(obj, allowed, label);
    return {
      id: requireString(obj["id"], `${label}.id`),
      ruleId: requireString(obj["ruleId"], `${label}.ruleId`),
      title: requireString(obj["title"], `${label}.title`),
      description: requireString(obj["description"], `${label}.description`),
      severity: requireEnum(obj["severity"], SEVERITIES, `${label}.severity`),
      confidence: requireEnum(obj["confidence"], CONFIDENCES, `${label}.confidence`),
      impact: requireEnum(obj["impact"], IMPACTS, `${label}.impact`),
      paths: requireStringArray(obj["paths"], `${label}.paths`),
      evidence: parseEvidenceList(obj["evidence"], `${label}.evidence`),
      recommendation: requireString(obj["recommendation"], `${label}.recommendation`),
      limitations: requireStringArray(obj["limitations"], `${label}.limitations`)
    };
  });
}

export function parseSkippedFiles(value: unknown): SkippedFile[] {
  if (!Array.isArray(value)) {
    throw new ReportIoError("skippedFiles must be an array.");
  }
  return value.map((item, idx) => {
    const label = `skippedFiles[${String(idx)}]`;
    const obj = requirePlainRecord(item, label);
    assertAllowedKeys(obj, new Set(["path", "reason"]), label);
    return {
      path: requireString(obj["path"], `${label}.path`),
      reason: requireEnum(obj["reason"], SKIPPED_REASONS, `${label}.reason`)
    };
  });
}
