import { EXIT_CODES, type ExitCode } from "../models/exit-codes.js";

/**
 * Base typed error carrying a deterministic DevTrace CLI exit code.
 */
export class DevTraceError extends Error {
  readonly code: ExitCode;
  readonly category: string;
  readonly details?: string | undefined;

  constructor(
    message: string,
    code: ExitCode,
    category: string,
    details?: string
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.category = category;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ThresholdExceededError extends DevTraceError {
  constructor(message = "Findings met the configured failure threshold.", details?: string) {
    super(message, EXIT_CODES.THRESHOLD_MET, "threshold-exceeded", details);
  }
}

export class ValidationError extends DevTraceError {
  constructor(message: string, details?: string) {
    super(message, EXIT_CODES.INVALID_INPUT, "validation-error", details);
  }
}

export class RepositoryError extends DevTraceError {
  constructor(message: string, details?: string) {
    super(message, EXIT_CODES.REPOSITORY_ERROR, "repository-error", details);
  }
}

export class AnalysisError extends DevTraceError {
  constructor(message: string, details?: string) {
    super(message, EXIT_CODES.ANALYSIS_ERROR, "analysis-error", details);
  }
}

export class ReportIoError extends DevTraceError {
  constructor(message: string, details?: string) {
    super(message, EXIT_CODES.REPORT_IO_ERROR, "report-io-error", details);
  }
}

export class InterruptedError extends DevTraceError {
  constructor(message = "Operation interrupted by user.", details?: string) {
    super(message, EXIT_CODES.INTERRUPTED, "interrupted", details);
  }
}

export function isDevTraceError(value: unknown): value is DevTraceError {
  return value instanceof DevTraceError;
}

export function resolveExitCode(error: unknown): ExitCode {
  if (isDevTraceError(error)) {
    return error.code;
  }
  return EXIT_CODES.ANALYSIS_ERROR;
}
