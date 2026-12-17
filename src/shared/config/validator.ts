import { ValidationError } from "../../domain/errors/devtrace-error.js";
import type { ReportFormat } from "../../domain/models/analysis-result.js";
import { isPlainObject, parseSafeJson, stripControlAndAnsi } from "../security/index.js";
import {
  CONFIG_SCHEMA_VERSION,
  DEFAULT_CONFIG,
  HARD_MAX_FILE_SIZE_BYTES,
  HARD_MAX_RELATIONSHIP_DEPTH,
  MAX_CONFIG_FILE_BYTES,
  MAX_CONFIG_JSON_DEPTH,
  MAX_GLOB_LENGTH,
  MAX_GLOB_PATTERNS,
  SUPPORTED_LANGUAGES,
  type CliConfigOverrides,
  type DevTraceConfig,
  type PartialDevTraceConfig,
  type SupportedLanguage
} from "./schema.js";

const TOP_LEVEL_KEYS = new Set([
  "version",
  "include",
  "exclude",
  "maxFileSizeBytes",
  "analysis",
  "report"
]);
const ANALYSIS_KEYS = new Set(["languages", "relationshipDepth"]);
const REPORT_KEYS = new Set(["format"]);
const VALID_FORMATS = new Set<ReportFormat>(["terminal", "markdown", "json"]);
const VALID_LANGUAGES = new Set<string>(SUPPORTED_LANGUAGES);

function assertAllowedKeys(
  obj: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  sectionLabel: string
): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      const safeKey = stripControlAndAnsi(key, false);
      throw new ValidationError(
        `Unknown configuration key "${safeKey}" in ${sectionLabel}.`
      );
    }
  }
}

function validateGlobArray(value: unknown, fieldName: string): readonly string[] {
  if (!Array.isArray(value)) {
    throw new ValidationError(`Configuration "${fieldName}" must be an array of strings.`);
  }
  if (value.length > MAX_GLOB_PATTERNS) {
    throw new ValidationError(
      `Configuration "${fieldName}" exceeds maximum pattern count (${String(MAX_GLOB_PATTERNS)}).`
    );
  }
  const normalized: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || item.trim().length === 0) {
      throw new ValidationError(`Configuration "${fieldName}" entries must be non-empty strings.`);
    }
    if (item.length > MAX_GLOB_LENGTH) {
      throw new ValidationError(
        `Configuration "${fieldName}" pattern exceeds max length (${String(MAX_GLOB_LENGTH)}).`
      );
    }
    if (stripControlAndAnsi(item, true) !== item || item.includes("\n") || item.includes("\r")) {
      throw new ValidationError(
        `Configuration "${fieldName}" pattern contains disallowed control characters.`
      );
    }
    normalized.push(item.replaceAll("\\", "/"));
  }
  return normalized;
}

export function validateMaxFileSizeBytes(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new ValidationError(
      'Configuration "maxFileSizeBytes" must be a positive integer.'
    );
  }
  if (value > HARD_MAX_FILE_SIZE_BYTES) {
    throw new ValidationError(
      `Configuration "maxFileSizeBytes" (${String(value)}) exceeds security ceiling (${String(HARD_MAX_FILE_SIZE_BYTES)} bytes).`
    );
  }
  return value;
}

export function validateRelationshipDepth(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new ValidationError(
      'Configuration "analysis.relationshipDepth" must be a non-negative integer.'
    );
  }
  if (value > HARD_MAX_RELATIONSHIP_DEPTH) {
    throw new ValidationError(
      `Configuration "analysis.relationshipDepth" (${String(value)}) exceeds security ceiling (${String(HARD_MAX_RELATIONSHIP_DEPTH)}).`
    );
  }
  return value;
}

function validateLanguages(value: unknown): readonly SupportedLanguage[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ValidationError(
      'Configuration "analysis.languages" must be a non-empty array.'
    );
  }
  const seen = new Set<SupportedLanguage>();
  for (const item of value) {
    if (typeof item !== "string" || !VALID_LANGUAGES.has(item)) {
      throw new ValidationError(
        'Configuration "analysis.languages" supports only "javascript" and "typescript".'
      );
    }
    seen.add(item as SupportedLanguage);
  }
  return [...seen];
}

export function validateReportFormat(value: unknown): ReportFormat {
  if (typeof value !== "string" || !VALID_FORMATS.has(value as ReportFormat)) {
    throw new ValidationError(
      'Configuration "report.format" must be "terminal", "markdown", or "json".'
    );
  }
  return value as ReportFormat;
}

/**
 * Parses and strictly validates an untrusted JSON configuration string.
 */
export function parseAndValidateConfigJson(
  rawJson: string,
  sourceLabel = "devtrace.config.json"
): PartialDevTraceConfig {
  const safeLabel = stripControlAndAnsi(sourceLabel, false);
  const parsed = parseSafeJson(rawJson, {
    maxBytes: MAX_CONFIG_FILE_BYTES,
    maxDepth: MAX_CONFIG_JSON_DEPTH,
    sourceLabel: safeLabel
  });

  if (!isPlainObject(parsed)) {
    throw new ValidationError(`${safeLabel} must contain a JSON object at top level.`);
  }

  assertAllowedKeys(parsed, TOP_LEVEL_KEYS, safeLabel);

  if (parsed.version !== CONFIG_SCHEMA_VERSION) {
    throw new ValidationError(
      `${safeLabel} must specify "version": ${String(CONFIG_SCHEMA_VERSION)}.`
    );
  }

  const analysisRaw = parsed.analysis;
  let analysis: PartialDevTraceConfig["analysis"];
  if (analysisRaw !== undefined) {
    if (!isPlainObject(analysisRaw)) {
      throw new ValidationError('Configuration "analysis" must be an object.');
    }
    assertAllowedKeys(analysisRaw, ANALYSIS_KEYS, `${safeLabel}.analysis`);
    analysis = {
      ...(analysisRaw.languages !== undefined
        ? { languages: validateLanguages(analysisRaw.languages) }
        : {}),
      ...(analysisRaw.relationshipDepth !== undefined
        ? { relationshipDepth: validateRelationshipDepth(analysisRaw.relationshipDepth) }
        : {})
    };
  }

  const reportRaw = parsed.report;
  let report: PartialDevTraceConfig["report"];
  if (reportRaw !== undefined) {
    if (!isPlainObject(reportRaw)) {
      throw new ValidationError('Configuration "report" must be an object.');
    }
    assertAllowedKeys(reportRaw, REPORT_KEYS, `${safeLabel}.report`);
    report = {
      ...(reportRaw.format !== undefined
        ? { format: validateReportFormat(reportRaw.format) }
        : {})
    };
  }

  return {
    version: CONFIG_SCHEMA_VERSION,
    ...(parsed.include !== undefined
      ? { include: validateGlobArray(parsed.include, "include") }
      : {}),
    ...(parsed.exclude !== undefined
      ? { exclude: validateGlobArray(parsed.exclude, "exclude") }
      : {}),
    ...(parsed.maxFileSizeBytes !== undefined
      ? { maxFileSizeBytes: validateMaxFileSizeBytes(parsed.maxFileSizeBytes) }
      : {}),
    ...(analysis !== undefined ? { analysis } : {}),
    ...(report !== undefined ? { report } : {})
  };
}

function mergePartial(
  base: DevTraceConfig,
  layer: PartialDevTraceConfig | undefined
): DevTraceConfig {
  if (layer === undefined) {
    return base;
  }
  return {
    version: CONFIG_SCHEMA_VERSION,
    include: layer.include ?? base.include,
    exclude: layer.exclude ?? base.exclude,
    maxFileSizeBytes: layer.maxFileSizeBytes ?? base.maxFileSizeBytes,
    analysis: {
      languages: layer.analysis?.languages ?? base.analysis.languages,
      relationshipDepth:
        layer.analysis?.relationshipDepth ?? base.analysis.relationshipDepth
    },
    report: {
      format: layer.report?.format ?? base.report.format
    }
  };
}

/**
 * Resolves effective configuration by precedence:
 * CLI overrides > explicit --config > project-root devtrace.config.json > defaults.
 */
export function resolveConfigPrecedence(options: {
  readonly rootConfig?: PartialDevTraceConfig;
  readonly explicitConfig?: PartialDevTraceConfig;
  readonly cliOverrides?: CliConfigOverrides;
}): DevTraceConfig {
  let effective = mergePartial(DEFAULT_CONFIG, options.rootConfig);
  effective = mergePartial(effective, options.explicitConfig);

  const cli = options.cliOverrides;
  if (cli === undefined) {
    return effective;
  }

  return {
    version: CONFIG_SCHEMA_VERSION,
    include:
      cli.include !== undefined && cli.include.length > 0
        ? validateGlobArray(cli.include, "--include")
        : effective.include,
    exclude:
      cli.exclude !== undefined && cli.exclude.length > 0
        ? validateGlobArray(cli.exclude, "--exclude")
        : effective.exclude,
    maxFileSizeBytes:
      cli.maxFileSizeBytes !== undefined
        ? validateMaxFileSizeBytes(cli.maxFileSizeBytes)
        : effective.maxFileSizeBytes,
    analysis: {
      languages: effective.analysis.languages,
      relationshipDepth:
        cli.relationshipDepth !== undefined
          ? validateRelationshipDepth(cli.relationshipDepth)
          : effective.analysis.relationshipDepth
    },
    report: {
      format:
        cli.format !== undefined
          ? validateReportFormat(cli.format)
          : effective.report.format
    }
  };
}
