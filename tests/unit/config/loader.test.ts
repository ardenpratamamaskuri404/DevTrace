import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { ValidationError } from "../../../src/domain/index.js";
import { DEFAULT_CONFIG, loadDevTraceConfig } from "../../../src/shared/config/index.js";

void describe("Config file loader", () => {
  void it("returns defaults when no devtrace.config.json exists", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-cfg-none-"));
    try {
      const result = await loadDevTraceConfig({ projectRoot: tempDir });
      assert.deepEqual(result.config, DEFAULT_CONFIG);
      assert.deepEqual(result.loadedFiles, []);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  void it("loads project-root devtrace.config.json and applies explicit --config override", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-cfg-load-"));
    try {
      await writeFile(
        path.join(tempDir, "devtrace.config.json"),
        JSON.stringify({ version: 1, maxFileSizeBytes: 100_000, report: { format: "markdown" } }),
        "utf8"
      );
      const explicitPath = path.join(tempDir, "override.json");
      await writeFile(
        explicitPath,
        JSON.stringify({ version: 1, maxFileSizeBytes: 250_000 }),
        "utf8"
      );

      const result = await loadDevTraceConfig({
        projectRoot: tempDir,
        explicitConfigPath: explicitPath,
        cliOverrides: { format: "json" }
      });

      assert.equal(result.config.maxFileSizeBytes, 250_000);
      assert.equal(result.config.report.format, "json");
      assert.equal(result.loadedFiles.length, 2);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  void it("fails with ValidationError when explicit --config path does not exist", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-cfg-missing-"));
    try {
      await assert.rejects(
        () =>
          loadDevTraceConfig({
            projectRoot: tempDir,
            explicitConfigPath: path.join(tempDir, "missing.json")
          }),
        ValidationError
      );
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
