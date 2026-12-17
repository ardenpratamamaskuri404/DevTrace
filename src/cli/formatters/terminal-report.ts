import type { AnalysisResult } from "../../domain/index.js";
import { redactSecrets, sanitizeSingleLineText } from "../../shared/security/index.js";
import { renderBrandBanner } from "./banner.js";
import {
  formatSeverityBadge,
  styleHeading,
  styleMuted,
  type ColorLevel
} from "./theme.js";

function clean(text: string): string {
  return redactSecrets(sanitizeSingleLineText(text));
}

/**
 * Renders a human-friendly terminal summary of an `AnalysisResult` using the
 * DevTrace logo-matched theme (or clean plain text when `colorLevel === "none"`).
 */
export function renderTerminalAnalysis(
  result: AnalysisResult,
  options: { readonly colorLevel: ColorLevel; readonly quiet?: boolean }
): string {
  const level = options.colorLevel;
  const lines: string[] = [];

  if (options.quiet !== true) {
    lines.push(renderBrandBanner(result.tool.version, level));
    lines.push("");
  }

  const scopeLabel =
    result.scope.base !== null && result.scope.target !== null
      ? `${result.scope.kind} (${result.scope.base}..${result.scope.target})`
      : result.scope.base !== null
        ? `${result.scope.kind} (base: ${result.scope.base})`
        : result.scope.kind;

  lines.push(styleHeading("PROJECT & SCOPE", level));
  lines.push(`  Project : ${clean(result.project.name)} (git: ${result.project.gitRepository ? "yes" : "no"})`);
  lines.push(`  Scope   : ${clean(scopeLabel)}`);
  lines.push(
    `  Summary : ${String(result.summary.changedFiles)} changed | ${String(result.summary.findings)} finding(s) | ${String(result.summary.skippedFiles)} skipped`
  );
  lines.push("");

  lines.push(styleHeading("FINDINGS", level));
  if (result.findings.length === 0) {
    lines.push(styleMuted("  No findings detected for the current scope.", level));
  } else {
    for (const finding of result.findings) {
      const badge = formatSeverityBadge(finding.severity, level);
      lines.push(
        `  ${badge} ${finding.ruleId} — ${clean(finding.title)} ${styleMuted(`(confidence: ${finding.confidence}, impact: ${finding.impact})`, level)}`
      );
      lines.push(`    ${clean(finding.description)}`);
      for (const ev of finding.evidence.slice(0, 5)) {
        const loc = ev.line !== undefined ? `:${String(ev.line)}` : "";
        lines.push(styleMuted(`    - ${clean(ev.path)}${loc}: ${clean(ev.detail)}`, level));
      }
      if (finding.evidence.length > 5) {
        lines.push(
          styleMuted(`    - ...and ${String(finding.evidence.length - 5)} more evidence item(s)`, level)
        );
      }
      lines.push(`    Action: ${clean(finding.recommendation)}`);
    }
  }

  if (result.warnings.length > 0) {
    lines.push("");
    lines.push(styleHeading("WARNINGS", level));
    for (const warning of result.warnings) {
      lines.push(`  - ${clean(warning)}`);
    }
  }

  if (result.limitations.length > 0) {
    lines.push("");
    lines.push(styleHeading("LIMITATIONS", level));
    for (const limitation of result.limitations) {
      lines.push(styleMuted(`  - ${clean(limitation)}`, level));
    }
  }

  return lines.join("\n");
}
