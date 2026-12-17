import type { Evidence, Finding } from "../models/index.js";
import { compareCodeUnits } from "../sorting/index.js";
import type { AnalysisRule, RuleContext } from "./rule-types.js";

const CONFIG_FILENAMES = new Set([
  "package.json",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "devtrace.config.json"
]);

const SOURCE_EXT_RE = /\.(?:[cm]?[jt]sx?)$/i;
const DOCS_PATH_RE = /(?:^|\/)(?:docs\/|readme(?:\.[^/]+)?$|changelog(?:\.[^/]+)?$)|\.md$/i;
const TSCONFIG_RE = /(?:^|\/)tsconfig(?:\.[^/]+)?\.json$/i;
const TOOLING_CONFIG_RE = /(?:^|\/)(?:eslint|vite|next|webpack|rollup|babel)\.config\.[^/]+$/i;

function getBaseName(posixPath: string): string {
  const idx = posixPath.lastIndexOf("/");
  return idx === -1 ? posixPath : posixPath.slice(idx + 1);
}

function isConfigFile(posixPath: string): boolean {
  const base = getBaseName(posixPath).toLowerCase();
  return (
    CONFIG_FILENAMES.has(base) ||
    TSCONFIG_RE.test(posixPath) ||
    TOOLING_CONFIG_RE.test(posixPath)
  );
}

export const changeInventoryRule: AnalysisRule = {
  id: "CHANGE-001",
  evaluate(context: RuleContext): readonly Finding[] {
    if (context.changes.length === 0) {
      return [];
    }

    const evidence: Evidence[] = context.changes.map((item) => ({
      kind: "git-status",
      path: item.path,
      detail:
        item.oldPath !== undefined
          ? `${item.status} from ${item.oldPath} (${item.changeSource})`
          : `${item.status} (${item.changeSource})`
    }));

    return [
      {
        id: "CHANGE-001:inventory",
        ruleId: "CHANGE-001",
        title: `Changed file inventory (${String(context.changes.length)} file(s))`,
        description: `Detected ${String(context.changes.length)} changed file(s) within the active analysis scope.`,
        severity: "info",
        confidence: "high",
        impact: "unknown",
        paths: context.changes.map((c) => c.path),
        evidence,
        recommendation: "Review the changed file inventory to verify scope matches intent.",
        limitations: [
          "Lists repository file changes only; does not assess runtime behavior or test coverage."
        ]
      }
    ];
  }
};

export const impactReverseImporterRule: AnalysisRule = {
  id: "IMPACT-001",
  evaluate(context: RuleContext): readonly Finding[] {
    const findings: Finding[] = [];

    for (const changed of context.changes) {
      const importers = context.reverseImportersByTarget.get(changed.path);
      if (importers === undefined || importers.length === 0) {
        continue;
      }

      const direct = importers.filter((m) => m.depth === 1);
      const indirect = importers.filter((m) => m.depth > 1);

      if (direct.length > 0) {
        const affectedPaths = [changed.path, ...direct.map((d) => d.importer)];
        const evidence: Evidence[] = direct.map((d) => ({
          kind: "import-edge",
          path: d.importer,
          line: d.line,
          column: d.column,
          symbol: d.specifier,
          detail: `Directly imports ${changed.path} via "${d.specifier}"`
        }));

        findings.push({
          id: `IMPACT-001:direct:${changed.path}`,
          ruleId: "IMPACT-001",
          title: `Direct static dependents of ${changed.path} (${String(direct.length)})`,
          description: `${String(direct.length)} discovered module(s) directly import or re-export ${changed.path}.`,
          severity: direct.length >= 3 ? "high" : "medium",
          confidence: "high",
          impact: "direct",
          paths: affectedPaths,
          evidence,
          recommendation: `Inspect direct importers of ${changed.path} and run targeted tests covering their contracts.`,
          limitations: [
            "Covers statically discoverable relative JS/TS imports only; misses dynamic imports, runtime reflection, and external consumers."
          ]
        });
      }

      if (indirect.length > 0) {
        const affectedPaths = [changed.path, ...indirect.map((d) => d.importer)];
        const evidence: Evidence[] = indirect.map((d) => ({
          kind: "import-edge",
          path: d.importer,
          line: d.line,
          column: d.column,
          symbol: d.specifier,
          detail: `Indirectly depends on ${changed.path} via ${d.via} (depth ${String(d.depth)})`
        }));

        findings.push({
          id: `IMPACT-001:indirect:${changed.path}`,
          ruleId: "IMPACT-001",
          title: `Indirect static dependents of ${changed.path} (${String(indirect.length)})`,
          description: `${String(indirect.length)} discovered module(s) transitively depend on ${changed.path} within depth ${String(context.relationshipDepth)}.`,
          severity: "low",
          confidence: "medium",
          impact: "indirect",
          paths: affectedPaths,
          evidence,
          recommendation: `Review transitive dependents of ${changed.path} if public exports or side effects changed.`,
          limitations: [
            `Transitive traversal is capped at depth ${String(context.relationshipDepth)} and represents source linkage, not proven runtime execution.`
          ]
        });
      }
    }

    return findings;
  }
};

export const configManifestChangeRule: AnalysisRule = {
  id: "CONFIG-001",
  evaluate(context: RuleContext): readonly Finding[] {
    const configChanges = context.changes.filter((c) => isConfigFile(c.path));
    if (configChanges.length === 0) {
      return [];
    }

    return configChanges.map((item) => ({
      id: `CONFIG-001:${item.path}`,
      ruleId: "CONFIG-001",
      title: `Project configuration or manifest changed: ${item.path}`,
      description: `Configuration file ${item.path} was ${item.status}, which may affect dependencies, build settings, or tooling behavior.`,
      severity: "medium",
      confidence: "high",
      impact: "possible",
      paths: [item.path],
      evidence: [
        {
          kind: getBaseName(item.path).toLowerCase() === "package.json" ? "manifest-field" : "config-key",
          path: item.path,
          detail: `Configuration file ${item.status} (${item.changeSource})`
        }
      ],
      recommendation: `Review ${item.path} changes carefully and verify build, lint, and test runs.`,
      limitations: [
        "Flags configuration edits without executing project build or package scripts."
      ]
    }));
  }
};

export const apiExportChangeRule: AnalysisRule = {
  id: "API-001",
  evaluate(context: RuleContext): readonly Finding[] {
    const findings: Finding[] = [];

    for (const diff of context.exportDiffs) {
      const removed = [...diff.removedExports].sort(compareCodeUnits);
      const added = [...diff.addedExports].sort(compareCodeUnits);
      if (removed.length === 0 && added.length === 0) {
        continue;
      }

      const evidence: Evidence[] = [
        ...removed.map((symbol): Evidence => ({
          kind: "export-symbol",
          path: diff.path,
          symbol,
          detail: `Exported symbol "${symbol}" removed compared to base ref`
        })),
        ...added.map((symbol): Evidence => ({
          kind: "export-symbol",
          path: diff.path,
          symbol,
          detail: `Exported symbol "${symbol}" added compared to base ref`
        }))
      ];

      const hasRemovals = removed.length > 0;
      findings.push({
        id: `API-001:${diff.path}`,
        ruleId: "API-001",
        title: hasRemovals
          ? `Exported symbol(s) removed in ${diff.path}`
          : `Exported symbol(s) added in ${diff.path}`,
        description: hasRemovals
          ? `Static export comparison detected ${String(removed.length)} removed and ${String(added.length)} added top-level export(s) in ${diff.path}.`
          : `Static export comparison detected ${String(added.length)} newly added top-level export(s) in ${diff.path}.`,
        severity: hasRemovals ? "high" : "medium",
        confidence: "medium",
        impact: "possible",
        paths: [diff.path],
        evidence,
        recommendation: hasRemovals
          ? `Verify all internal and external callers of removed exports in ${diff.path} before merging.`
          : `Confirm newly exported symbols in ${diff.path} are intentional and documented.`,
        limitations: [
          "Syntax-level top-level export name diff only; does not perform full TypeScript structural type-compatibility checking."
        ]
      });
    }

    return findings;
  }
};

export const docsReviewAdvisoryRule: AnalysisRule = {
  id: "DOCS-001",
  evaluate(context: RuleContext): readonly Finding[] {
    const sourceChanges = context.changes.filter(
      (c) => SOURCE_EXT_RE.test(c.path) && !c.path.startsWith("tests/")
    );
    if (sourceChanges.length === 0) {
      return [];
    }
    const hasDocsUpdate = context.changes.some((c) => DOCS_PATH_RE.test(c.path));
    if (hasDocsUpdate) {
      return [];
    }

    return [
      {
        id: "DOCS-001:advisory",
        ruleId: "DOCS-001",
        title: "Source code changed without documentation updates",
        description: `${String(sourceChanges.length)} JS/TS source file(s) changed with no corresponding README or Markdown documentation edits.`,
        severity: "low",
        confidence: "low",
        impact: "possible",
        paths: sourceChanges.map((c) => c.path),
        evidence: sourceChanges.map((c) => ({
          kind: "changed-file",
          path: c.path,
          detail: `Source file ${c.status} without docs change in scope`
        })),
        recommendation: "Check whether public usage docs, CLI help, or CHANGELOG entries need updating.",
        limitations: [
          "Low-confidence advisory heuristic; internal refactors and bug fixes may not require documentation edits."
        ]
      }
    ];
  }
};
