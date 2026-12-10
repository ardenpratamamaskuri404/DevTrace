/**
 * Stable process exit codes defined by DevTrace CLI Specification.
 */
export const EXIT_CODES = {
  SUCCESS: 0,
  THRESHOLD_MET: 1,
  INVALID_INPUT: 2,
  REPOSITORY_ERROR: 3,
  ANALYSIS_ERROR: 4,
  REPORT_IO_ERROR: 5,
  INTERRUPTED: 130
} as const;

export type ExitCode = (typeof EXIT_CODES)[keyof typeof EXIT_CODES];
