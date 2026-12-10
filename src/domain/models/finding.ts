export type Severity = "info" | "low" | "medium" | "high";

export type Confidence = "high" | "medium" | "low";

export type ImpactLevel = "direct" | "indirect" | "possible" | "unknown";

export type EvidenceKind =
  | "changed-file"
  | "import-edge"
  | "export-symbol"
  | "manifest-field"
  | "git-status"
  | "config-key";

export interface Evidence {
  readonly kind: EvidenceKind;
  readonly path: string;
  readonly line?: number | undefined;
  readonly column?: number | undefined;
  readonly symbol?: string | undefined;
  readonly detail: string;
}

export interface Finding {
  readonly id: string;
  readonly ruleId: string;
  readonly title: string;
  readonly description: string;
  readonly severity: Severity;
  readonly confidence: Confidence;
  readonly impact: ImpactLevel;
  readonly paths: readonly string[];
  readonly evidence: readonly Evidence[];
  readonly recommendation: string;
  readonly limitations: readonly string[];
}

export type SkippedReason =
  | "secret-denylist"
  | "excluded-glob"
  | "binary"
  | "oversized"
  | "symlink-blocked"
  | "reserved-name"
  | "unsupported-extension"
  | "budget-exceeded"
  | "permission-error";

export interface SkippedFile {
  readonly path: string;
  readonly reason: SkippedReason;
}
