import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { ValidationError } from "../../src/domain/index.js";
import {
  loadDevTraceConfig,
  parseAndValidateConfigJson
} from "../../src/shared/config/index.js";

void describe("Config loading security controls", () => {
  void it("rejects prototype-pollution keys in devtrace.config.json", () => {
    assert.throws(
      () => parseAndValidateConfigJson('{"version":1,"__proto__":{"polluted":true}}'),
      ValidationError
    );
    assert.throws(
      () =>
        parseAndValidateConfigJson(
          '{"version":1,"analysis":{"constructor":{"prototype":{"x":1}}}}'
        ),
      ValidationError
    );
  });

  void it("rejects Windows reserved device names as explicit --config", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-cfg-res-"));
    try {
      await assert.rejects(
        () =>
          loadDevTraceConfig({
            projectRoot: tempDir,
            explicitConfigPath: path.join(tempDir, "CON.json")
          }),
        ValidationError
      );
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  void it("rejects non-regular directory or symlinked devtrace.config.json", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-cfg-sym-"));
    const outsideDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-cfg-out-"));
    try {
      const outsideFile = path.join(outsideDir, "outside.json");
      await writeFile(outsideFile, '{"version":1}', "utf8");
      const configPath = path.join(tempDir, "devtrace.config.json");

      if (process.platform === "win32") {
        // Directory junctions work unprivileged on Windows and trigger isSymbolicLink()
        await symlink(outsideDir, configPath, "junction");
      } else {
        await symlink(outsideFile, configPath);
      }

      await assert.rejects(
        () => loadDevTraceConfig({ projectRoot: tempDir }),
        ValidationError
      );

      // Also verify a plain directory named devtrace.config.json is rejected
      await rm(configPath, { recursive: true, force: true });
      await mkdir(configPath);
      await assert.rejects(
        () => loadDevTraceConfig({ projectRoot: tempDir }),
        ValidationError
      );
    } finally {
      await rm(tempDir, { recursive: true, force: true });
      await rm(outsideDir, { recursive: true, force: true });
    }
  });
});
