import type { AnalysisResult } from "../../domain/index.js";
import { loadAndValidateReportInput } from "../../infrastructure/reporters/index.js";
import type { DevTraceConfig } from "../../shared/config/index.js";
import { analyzeProject } from "./analyze-project.js";

export interface GenerateReportInput {
  readonly targetPath: string;
  readonly config: DevTraceConfig;
  readonly toolName: string;
  readonly toolVersion: string;
  readonly inputPath?: string;
  readonly baseRef?: string;
  readonly signal?: AbortSignal;
}

/**
 * Produces an `AnalysisResult` for the `report` command either by loading and
 * validating a saved DevTrace JSON artifact (`--input`) or by running a fresh
 * read-only analysis.
 */
export async function generateReport(input: GenerateReportInput): Promise<AnalysisResult> {
  if (input.inputPath !== undefined) {
    return loadAndValidateReportInput(input.inputPath);
  }

  return analyzeProject({
    targetPath: input.targetPath,
    config: input.config,
    toolName: input.toolName,
    toolVersion: input.toolVersion,
    mode: "working-tree",
    ...(input.baseRef !== undefined ? { baseRef: input.baseRef } : {}),
    ...(input.signal !== undefined ? { signal: input.signal } : {})
  });
}
