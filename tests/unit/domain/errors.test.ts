import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AnalysisError,
  DevTraceError,
  EXIT_CODES,
  InterruptedError,
  ReportIoError,
  RepositoryError,
  ThresholdExceededError,
  ValidationError,
  isDevTraceError,
  resolveExitCode
} from "../../../src/domain/index.js";

void describe("Domain typed errors and exit codes", () => {
  void it("maps every error class to its documented exit code", () => {
    const cases = [
      { err: new ThresholdExceededError("threshold"), code: EXIT_CODES.THRESHOLD_MET },
      { err: new ValidationError("invalid flag"), code: EXIT_CODES.INVALID_INPUT },
      { err: new RepositoryError("not a git repo"), code: EXIT_CODES.REPOSITORY_ERROR },
      { err: new AnalysisError("internal failure"), code: EXIT_CODES.ANALYSIS_ERROR },
      { err: new ReportIoError("write blocked"), code: EXIT_CODES.REPORT_IO_ERROR },
      { err: new InterruptedError("cancelled"), code: EXIT_CODES.INTERRUPTED }
    ];

    for (const { err, code } of cases) {
      assert.equal(err instanceof Error, true);
      assert.equal(err instanceof DevTraceError, true);
      assert.equal(isDevTraceError(err), true);
      assert.equal(err.code, code);
      assert.equal(resolveExitCode(err), code);
    }
  });

  void it("preserves optional details and error subclass name", () => {
    const err = new ValidationError("Invalid config", "Unknown key: foo");
    assert.equal(err.name, "ValidationError");
    assert.equal(err.category, "validation-error");
    assert.equal(err.details, "Unknown key: foo");
  });

  void it("falls back to ANALYSIS_ERROR for non-DevTrace errors", () => {
    assert.equal(isDevTraceError(new Error("generic")), false);
    assert.equal(isDevTraceError("string error"), false);
    assert.equal(resolveExitCode(new Error("boom")), EXIT_CODES.ANALYSIS_ERROR);
    assert.equal(resolveExitCode(null), EXIT_CODES.ANALYSIS_ERROR);
  });
});
