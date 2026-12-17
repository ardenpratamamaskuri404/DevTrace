import {
  ValidationError,
  type AnalysisResult
} from "../../domain/index.js";
import type { CollectChangeMode } from "../../infrastructure/git/index.js";
import type { DevTraceConfig } from "../../shared/config/index.js";
import { analyzeProject } from "./analyze-project.js";

export interface CompareChangesInput {
  readonly targetPath: string;
  readonly config: DevTraceConfig;
  readonly toolName: string;
  readonly toolVersion: string;
  readonly baseRef?: string;
  readonly targetRef?: string;
  readonly workingTree?: boolean;
  readonly staged?: boolean;
  readonly signal?: AbortSignal;
}

/**
 * Resolves comparison mode (`commit-range`, `staged`, or default `working-tree`
 * against `HEAD`) and executes Git-required DevTrace analysis.
 */
export async function compareChanges(input: CompareChangesInput): Promise<AnalysisResult> {
  const hasTarget = input.targetRef !== undefined;
  const isWorkingTree = input.workingTree === true;
  const isStaged = input.staged === true;

  const selectedModes = Number(hasTarget) + Number(isWorkingTree) + Number(isStaged);
  if (selectedModes > 1) {
    throw new ValidationError(
      'Options "--target", "--working-tree", and "--staged" are mutually exclusive.'
    );
  }

  let mode: CollectChangeMode;
  if (hasTarget) {
    mode = "commit-range";
  } else if (isStaged) {
    mode = "staged";
  } else {
    mode = "working-tree";
  }

  const resolvedBase = input.baseRef ?? "HEAD";

  return analyzeProject({
    targetPath: input.targetPath,
    config: input.config,
    toolName: input.toolName,
    toolVersion: input.toolVersion,
    mode,
    baseRef: resolvedBase,
    ...(input.targetRef !== undefined ? { targetRef: input.targetRef } : {}),
    requireGit: true,
    ...(input.signal !== undefined ? { signal: input.signal } : {})
  });
}
