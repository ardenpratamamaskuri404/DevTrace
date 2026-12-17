import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import {
  EXIT_CODES,
  REPORT_SCHEMA_VERSION,
  ReportIoError,
  resolveExitCode,
  type AnalysisResult
} from "../../src/domain/index.js";
import { writeSafeOutputFile } from "../../src/infrastructure/filesystem/index.js";
import { serializeAnalysisResultJson } from "../../src/infrastructure/reporters/index.js";

const execFileAsync = promisify(execFile);
const CLI_ENTRY = path.resolve("dist", "cli", "index.js");

function isExit5(error: unknown): boolean {
  return error instanceof ReportIoError && resolveExitCode(error) === EXIT_CODES.REPORT_IO_ERROR;
}

void describe("Safe atomic --output writer security & report CLI", () => {
  void it("refuses overwriting without --force and succeeds atomically with --force", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "devtrace-out-force-"));
    try {
      const target = path.join(dir, "report.md");
      await writeSafeOutputFile({ outputPath: target, content: "v1\n" });
      assert.equal(await readFile(target, "utf8"), "v1\n");

      await assert.rejects(
        () => writeSafeOutputFile({ outputPath: target, content: "v2\n" }),
        isExit5
      );
      assert.equal(await readFile(target, "utf8"), "v1\n");

      await writeSafeOutputFile({ outputPath: target, content: "v2\n", force: true });
      assert.equal(await readFile(target, "utf8"), "v2\n");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  void it("refuses writing into .git/, Windows reserved names, and symlink/junction paths even with --force", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "devtrace-out-sec-"));
    try {
      const gitDir = path.join(dir, ".git");
      await mkdir(gitDir);
      await assert.rejects(
        () =>
          writeSafeOutputFile({
            outputPath: path.join(gitDir, "hooks-report.md"),
            content: "blocked\n",
            force: true
          }),
        isExit5
      );

      await assert.rejects(
        () =>
          writeSafeOutputFile({
            outputPath: path.join(dir, "NUL"),
            content: "blocked\n",
            force: true
          }),
        isExit5
      );

      const realDir = path.join(dir, "real");
      await mkdir(realDir);
      const linkDir = path.join(dir, "link-out");
      const linkType = process.platform === "win32" ? "junction" : "dir";
      await symlink(realDir, linkDir, linkType);

      await assert.rejects(
        () =>
          writeSafeOutputFile({
            outputPath: path.join(linkDir, "escape.md"),
            content: "blocked\n",
            force: true
          }),
        isExit5
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  void it("renders sanitized Markdown from --input JSON to --output via CLI", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "devtrace-e2e-report-"));
    try {
      const sample: AnalysisResult = {
        schemaVersion: REPORT_SCHEMA_VERSION,
        tool: { name: "DevTrace", version: "0.1.0" },
        analyzers: [{ id: "typescript-javascript", version: "0.1.0" }],
        project: { root: ".", name: "demo-repo", gitRepository: false },
        scope: {
          kind: "snapshot",
          base: null,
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
        limitations: ["Static analysis only"]
      };
      const inputJson = path.join(dir, "input.json");
      const outputMd = path.join(dir, "report.md");
      await writeFile(inputJson, serializeAnalysisResultJson(sample), "utf8");

      const res = await execFileAsync(
        process.execPath,
        [CLI_ENTRY, "report", "--input", inputJson, "--format", "markdown", "--output", outputMd, "--title", "Release Check"],
        { shell: false }
      );
      assert.equal(res.stdout, "");
      const content = await readFile(outputMd, "utf8");
      assert.match(content, /^# Release Check/);
      assert.match(content, /## 9\. Tool & Analyzer Versions/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
