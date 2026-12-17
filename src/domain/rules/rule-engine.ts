import type { Finding } from "../models/index.js";
import { sortFindings } from "../sorting/index.js";
import {
  apiExportChangeRule,
  changeInventoryRule,
  configManifestChangeRule,
  docsReviewAdvisoryRule,
  impactReverseImporterRule
} from "./core-rules.js";
import type { AnalysisRule, RuleContext } from "./rule-types.js";

export const DEFAULT_MVP_RULES: readonly AnalysisRule[] = [
  changeInventoryRule,
  impactReverseImporterRule,
  configManifestChangeRule,
  apiExportChangeRule,
  docsReviewAdvisoryRule
];

/**
 * Evaluates pure analysis rules against normalized context, suppressing any finding
 * that lacks concrete evidence, and returns deterministically sorted findings.
 */
export function evaluateRules(
  context: RuleContext,
  rules: readonly AnalysisRule[] = DEFAULT_MVP_RULES
): Finding[] {
  const collected: Finding[] = [];

  for (const rule of rules) {
    const produced = rule.evaluate(context);
    for (const finding of produced) {
      if (finding.evidence.length === 0) {
        continue;
      }
      collected.push(finding);
    }
  }

  return sortFindings(collected);
}
