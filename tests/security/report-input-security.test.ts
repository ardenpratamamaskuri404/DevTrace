import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  EXIT_CODES,
  REPORT_SCHEMA_VERSION,
  ReportIoError,
  resolveExitCode,
  type AnalysisResult
} from "../../src/domain/index.js";
import {
  loadAndValidateReportInput,
  serializeAnalysisResultJson,
  validateAnalysisResultInput
} from "../../src/infrastructure/reporters/index.js";

function validReport(): AnalysisResult {
  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    tool: { name: "DevTrace", version: "0.1.0" },
    analyzers: [{ id: "typescript-javascript", version: "0.1.0" }],
    project: { root: ".", name: "sample", gitRepository: true },
    scope: {
      kind: "working-tree",
      base: "HEAD",
      target: null,
      include: ["src/**/*.ts"],
      exclude: ["dist/**"],
      maxFileSizeBytes: 1048576,
      relationshipDepth: 1
    },
    summary: { changedFiles: 0, findings: 0, skippedFiles: 0 },
    changes: [],
    findings: [],
    skippedFiles: [],
    warnings: [],
    limitations: ["Static only"]
  };
}

function isExit5ReportError(error: unknown): boolean {
  return error instanceof ReportIoError && resolveExitCode(error) === EXIT_CODES.REPORT_IO_ERROR;
}

void describe("Report --input JSON security validator", () => {
  void it("accepts valid schemaVersion 1.0 reports and normalizes them", () => {
    const raw = serializeAnalysisResultJson(validReport());
    const loaded = validateAnalysisResultInput(raw, "valid.json");
    assert.equal(loaded.schemaVersion, "1.0");
    assert.equal(loaded.project.name, "sample");
  });

  void it("rejects unsupported major schemaVersion values with exit code 5", () => {
    const v2 = JSON.stringify({ ...validReport(), schemaVersion: "2.0" });
    assert.throws(() => validateAnalysisResultInput(v2), isExit5ReportError);

    const v0 = JSON.stringify({ ...validReport(), schemaVersion: "0.9" });
    assert.throws(() => validateAnalysisResultInput(v0), isExit5ReportError);

    const malformed = JSON.stringify({ ...validReport(), schemaVersion: "not-semver" });
    assert.throws(() => validateAnalysisResultInput(malformed), isExit5ReportError);
  });

  void it("rejects prototype-pollution keys and unknown fields with exit code 5", () => {
    const protoPayload = `{"__proto__":{"polluted":true},${serializeAnalysisResultJson(validReport()).slice(1)}`;
    assert.throws(() => validateAnalysisResultInput(protoPayload), isExit5ReportError);

    const ctorPayload = JSON.stringify({
      ...validReport(),
      tool: { name: "DevTrace", version: "0.1.0", constructor: {} }
    });
    assert.throws(() => validateAnalysisResultInput(ctorPayload), isExit5ReportError);

    const extraKey = JSON.stringify({ ...validReport(), unexpected: 123 });
    assert.throws(() => validateAnalysisResultInput(extraKey), isExit5ReportError);
  });

  void it("rejects oversized and deeply nested JSON inputs with exit code 5", () => {
    const huge = " ".repeat(5 * 1024 * 1024 + 10);
    assert.throws(() => validateAnalysisResultInput(huge), isExit5ReportError);

    const deep = `${'{"a":'.repeat(30)}1${"}".repeat(30)}`;
    assert.throws(() => validateAnalysisResultInput(deep), isExit5ReportError);
  });

  void it("refuses reading secret files, Windows reserved device names, and symlinks/junctions", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "devtrace-report-sec-"));
    try {
      const envPath = path.join(dir, ".env");
      await writeFile(envPath, serializeAnalysisResultJson(validReport()), "utf8");
      await assert.rejects(() => loadAndValidateReportInput(envPath), isExit5ReportError);

      await assert.rejects(
        () => loadAndValidateReportInput(path.join(dir, "CON")),
        isExit5ReportError
      );

      const realSub = path.join(dir, "real");
      await mkdir(realSub);
      const linkPath = path.join(dir, "link-dir");
      const linkType = process.platform === "win32" ? "junction" : "dir";
      await symlink(realSub, linkPath, linkType);
      await assert.rejects(() => loadAndValidateReportInput(linkPath), isExit5ReportError);

      const goodFile = path.join(dir, "analysis.json");
      await writeFile(goodFile, serializeAnalysisResultJson(validReport()), "utf8");
      const loaded = await loadAndValidateReportInput(goodFile);
      assert.equal(loaded.project.name, "sample");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
