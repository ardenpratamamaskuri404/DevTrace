import type { ChangeSet, Finding } from "../models/index.js";

export interface ReverseImporterRecord {
  readonly importer: string;
  readonly via: string;
  readonly depth: number;
  readonly specifier: string;
  readonly line: number;
  readonly column: number;
}

export interface ExportDiffRecord {
  readonly path: string;
  readonly addedExports: readonly string[];
  readonly removedExports: readonly string[];
}

export interface RuleContext {
  readonly changes: ChangeSet;
  readonly reverseImportersByTarget: ReadonlyMap<string, readonly ReverseImporterRecord[]>;
  readonly exportDiffs: readonly ExportDiffRecord[];
  readonly relationshipDepth: number;
}

export interface AnalysisRule {
  readonly id: string;
  readonly evaluate: (context: RuleContext) => readonly Finding[];
}
