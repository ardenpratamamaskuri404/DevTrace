import type { ReportFormat } from "../../domain/models/analysis-result.js";

export const CONFIG_SCHEMA_VERSION = 1 as const;

export const DEFAULT_MAX_FILE_SIZE_BYTES = 1_048_576; // 1 MiB
export const HARD_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MiB

export const DEFAULT_RELATIONSHIP_DEPTH = 1;
export const HARD_MAX_RELATIONSHIP_DEPTH = 3;

export const MAX_CONFIG_FILE_BYTES = 256 * 1024; // 256 KiB
export const MAX_CONFIG_JSON_DEPTH = 8;
export const MAX_GLOB_PATTERNS = 64;
export const MAX_GLOB_LENGTH = 256;

export const SUPPORTED_LANGUAGES = ["javascript", "typescript"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_INCLUDE_PATTERNS: readonly string[] = [
  "**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"
];

export const DEFAULT_EXCLUDE_PATTERNS: readonly string[] = [
  ".git/**",
  "node_modules/**",
  "dist/**",
  "build/**",
  ".next/**",
  ".nuxt/**",
  "out/**",
  "coverage/**",
  ".cache/**",
  ".turbo/**"
];

export interface AnalysisConfig {
  readonly languages: readonly SupportedLanguage[];
  readonly relationshipDepth: number;
}

export interface ReportConfig {
  readonly format: ReportFormat;
}

export interface DevTraceConfig {
  readonly version: typeof CONFIG_SCHEMA_VERSION;
  readonly include: readonly string[];
  readonly exclude: readonly string[];
  readonly maxFileSizeBytes: number;
  readonly analysis: AnalysisConfig;
  readonly report: ReportConfig;
}

export interface PartialDevTraceConfig {
  readonly version?: typeof CONFIG_SCHEMA_VERSION;
  readonly include?: readonly string[];
  readonly exclude?: readonly string[];
  readonly maxFileSizeBytes?: number;
  readonly analysis?: {
    readonly languages?: readonly SupportedLanguage[];
    readonly relationshipDepth?: number;
  };
  readonly report?: {
    readonly format?: ReportFormat;
  };
}

export interface CliConfigOverrides {
  readonly include?: readonly string[];
  readonly exclude?: readonly string[];
  readonly maxFileSizeBytes?: number;
  readonly relationshipDepth?: number;
  readonly format?: ReportFormat;
}

export const DEFAULT_CONFIG: DevTraceConfig = {
  version: CONFIG_SCHEMA_VERSION,
  include: DEFAULT_INCLUDE_PATTERNS,
  exclude: DEFAULT_EXCLUDE_PATTERNS,
  maxFileSizeBytes: DEFAULT_MAX_FILE_SIZE_BYTES,
  analysis: {
    languages: SUPPORTED_LANGUAGES,
    relationshipDepth: DEFAULT_RELATIONSHIP_DEPTH
  },
  report: {
    format: "terminal"
  }
};
