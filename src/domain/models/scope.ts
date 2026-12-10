export type ScopeKind = "working-tree" | "staged" | "commit-range" | "snapshot";

export interface ToolInfo {
  readonly name: string;
  readonly version: string;
}

export interface AnalyzerInfo {
  readonly id: string;
  readonly version: string;
}

export interface ProjectInfo {
  readonly root: string;
  readonly name: string;
  readonly gitRepository: boolean;
}

export interface AnalysisScope {
  readonly kind: ScopeKind;
  readonly base: string | null;
  readonly target: string | null;
  readonly include: readonly string[];
  readonly exclude: readonly string[];
  readonly maxFileSizeBytes: number;
  readonly relationshipDepth: number;
}
