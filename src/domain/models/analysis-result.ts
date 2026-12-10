import type { ChangeSet } from "./changes.js";
import type { Finding, SkippedFile } from "./finding.js";
import type { AnalysisScope, AnalyzerInfo, ProjectInfo, ToolInfo } from "./scope.js";

export const REPORT_SCHEMA_VERSION = "1.0" as const;

export type ReportFormat = "terminal" | "markdown" | "json";

export type FailOnThreshold = "low" | "medium" | "high";

export interface AnalysisSummary {
  readonly changedFiles: number;
  readonly findings: number;
  readonly skippedFiles: number;
}

export interface AnalysisResult {
  readonly schemaVersion: typeof REPORT_SCHEMA_VERSION;
  readonly tool: ToolInfo;
  readonly analyzers: readonly AnalyzerInfo[];
  readonly project: ProjectInfo;
  readonly scope: AnalysisScope;
  readonly summary: AnalysisSummary;
  readonly changes: ChangeSet;
  readonly findings: readonly Finding[];
  readonly skippedFiles: readonly SkippedFile[];
  readonly warnings: readonly string[];
  readonly limitations: readonly string[];
}
