import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import {
  REPORT_SCHEMA_VERSION,
  ReportIoError,
  type AnalysisResult
} from "../../domain/index.js";
import { hasWindowsReservedDeviceName, normalizePosixPath } from "../../shared/paths/index.js";
import {
  isHardSecretDenylistedPath,
  parseSafeJson,
  sanitizeSingleLineText
} from "../../shared/security/index.js";
import { normalizeAnalysisResult } from "./json-reporter.js";
import {
  assertAllowedKeys,
  parseAnalyzers,
  parseChanges,
  parseFindings,
  parseProjectInfo,
  parseScope,
  parseSkippedFiles,
  parseToolInfo,
  requireNonNegInt,
  requirePlainRecord,
  requireString,
  requireStringArray
} from "./report-input-parsers.js";

export const MAX_REPORT_INPUT_BYTES = 5 * 1024 * 1024;
export const MAX_REPORT_INPUT_DEPTH = 24;

const TOP_LEVEL_KEYS = new Set([
  "schemaVersion",
  "tool",
  "analyzers",
  "project",
  "scope",
  "summary",
  "changes",
  "findings",
  "skippedFiles",
  "warnings",
  "limitations"
]);

function validateSchemaVersion(value: unknown): typeof REPORT_SCHEMA_VERSION {
  const version = requireString(value, "schemaVersion");
  const match = /^(\d+)\.(\d+)$/.exec(version);
  if (match === null) {
    throw new ReportIoError(
      `Invalid report schemaVersion "${sanitizeSingleLineText(version)}". Expected "1.x".`
    );
  }
  if (match[1] !== "1") {
    throw new ReportIoError(
      `Unsupported report schemaVersion "${sanitizeSingleLineText(version)}". Supported major version is 1.x.`
    );
  }
  return REPORT_SCHEMA_VERSION;
}

/**
 * Validates untrusted JSON report text against the `AnalysisResult` v1.x schema,
 * rejecting prototype-pollution keys, unknown fields, and unsupported schema versions
 * with `ReportIoError` (exit code `5`).
 */
export function validateAnalysisResultInput(
  rawJson: string,
  sourceLabel = "report input"
): AnalysisResult {
  let parsed: unknown;
  try {
    parsed = parseSafeJson(rawJson, {
      maxBytes: MAX_REPORT_INPUT_BYTES,
      maxDepth: MAX_REPORT_INPUT_DEPTH,
      sourceLabel
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to parse JSON report input.";
    throw new ReportIoError(sanitizeSingleLineText(msg));
  }

  const root = requirePlainRecord(parsed, "report");
  assertAllowedKeys(root, TOP_LEVEL_KEYS, "report");

  const schemaVersion = validateSchemaVersion(root["schemaVersion"]);
  const tool = parseToolInfo(root["tool"]);
  const analyzers = parseAnalyzers(root["analyzers"]);
  const project = parseProjectInfo(root["project"]);
  const scope = parseScope(root["scope"]);

  const summaryObj = requirePlainRecord(root["summary"], "summary");
  assertAllowedKeys(summaryObj, new Set(["changedFiles", "findings", "skippedFiles"]), "summary");
  const summary = {
    changedFiles: requireNonNegInt(summaryObj["changedFiles"], "summary.changedFiles"),
    findings: requireNonNegInt(summaryObj["findings"], "summary.findings"),
    skippedFiles: requireNonNegInt(summaryObj["skippedFiles"], "summary.skippedFiles")
  };

  const changes = parseChanges(root["changes"]);
  const findings = parseFindings(root["findings"]);
  const skippedFiles = parseSkippedFiles(root["skippedFiles"]);
  const warnings = requireStringArray(root["warnings"], "warnings");
  const limitations = requireStringArray(root["limitations"], "limitations");

  return normalizeAnalysisResult({
    schemaVersion,
    tool,
    analyzers,
    project,
    scope,
    summary,
    changes,
    findings,
    skippedFiles,
    warnings,
    limitations
  });
}

/**
 * Safely loads and validates a saved DevTrace JSON report file from disk.
 * Refuses symlinks, OS-reserved device names, hard secret-denylisted paths,
 * and oversized inputs before reading file bytes.
 */
export async function loadAndValidateReportInput(filePath: string): Promise<AnalysisResult> {
  const trimmed = filePath.trim();
  if (trimmed.length === 0) {
    throw new ReportIoError("Report input file path cannot be empty.");
  }

  const normalizedCheck = normalizePosixPath(trimmed);
  if (hasWindowsReservedDeviceName(normalizedCheck)) {
    throw new ReportIoError(
      `Refusing to read OS-reserved device name "${sanitizeSingleLineText(trimmed)}".`
    );
  }
  if (isHardSecretDenylistedPath(normalizedCheck)) {
    throw new ReportIoError(
      `Refusing to read protected secret file "${sanitizeSingleLineText(path.basename(trimmed))}" as report input.`
    );
  }

  const resolved = path.resolve(trimmed);
  let stats;
  try {
    stats = await lstat(resolved);
  } catch {
    throw new ReportIoError(
      `Unable to access report input file "${sanitizeSingleLineText(trimmed)}".`
    );
  }

  if (stats.isSymbolicLink()) {
    throw new ReportIoError("Refusing to read report input through a symbolic link.");
  }
  if (!stats.isFile()) {
    throw new ReportIoError("Report input path must refer to a regular file.");
  }
  if (stats.size > MAX_REPORT_INPUT_BYTES) {
    throw new ReportIoError(
      `Report input exceeds maximum allowed size (${String(stats.size)} > ${String(MAX_REPORT_INPUT_BYTES)} bytes).`
    );
  }

  let content: string;
  try {
    content = await readFile(resolved, "utf8");
  } catch {
    throw new ReportIoError(
      `Failed to read report input file "${sanitizeSingleLineText(trimmed)}".`
    );
  }

  return validateAnalysisResultInput(content, path.basename(resolved));
}
