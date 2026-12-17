import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { EXIT_CODES } from "../../src/domain/index.js";

const execFileAsync = promisify(execFile);
const CLI_ENTRY = path.resolve("dist", "cli", "index.js");

async function runCliProcess(
  args: readonly string[],
  envOverrides: Record<string, string> = {}
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  try {
    const result = await execFileAsync(process.execPath, [CLI_ENTRY, ...args], {
      shell: false,
      env: { ...process.env, ...envOverrides }
    });
    return { stdout: result.stdout, stderr: result.stderr, exitCode: 0 };
  } catch (error) {
    const err = error as { stdout?: string; stderr?: string; code?: number };
    return {
      stdout: err.stdout ?? "",
      stderr: err.stderr ?? "",
      exitCode: typeof err.code === "number" ? err.code : 1
    };
  }
}

void describe("CLI Phase 1 end-to-end behavior", () => {
  void it("renders branded help without ANSI escapes when piped (non-TTY)", async () => {
    const res = await runCliProcess(["--help"]);
    assert.equal(res.exitCode, EXIT_CODES.SUCCESS);
    assert.equal(res.stdout.includes("\x1b["), false);
    assert.match(res.stdout, /DevTrace v0\.1\.0/);
    assert.match(res.stdout, /Understand Changes\. Predict Impact\./);
    assert.match(res.stdout, /analyze/);
    assert.match(res.stdout, /compare/);
    assert.match(res.stdout, /report/);
  });

  void it("returns exit code 2 for invalid flags and invalid devtrace.config.json", async () => {
    const badFlag = await runCliProcess(["compare", "--staged", "--working-tree"]);
    assert.equal(badFlag.exitCode, EXIT_CODES.INVALID_INPUT);
    assert.equal(badFlag.stdout, "");
    assert.match(badFlag.stderr, /mutually exclusive/i);

    const tempDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-e2e-cfg-"));
    try {
      await writeFile(
        path.join(tempDir, "devtrace.config.json"),
        '{"version":1,"unknownKey":true}',
        "utf8"
      );
      const badCfg = await runCliProcess(["analyze", tempDir]);
      assert.equal(badCfg.exitCode, EXIT_CODES.INVALID_INPUT);
      assert.match(badCfg.stderr, /Unknown configuration key/);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  void it("emits clean parseable JSON with zero banner or ANSI codes under --json", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-e2e-json-"));
    try {
      const res = await runCliProcess(["analyze", tempDir, "--json"]);
      assert.equal(res.exitCode, EXIT_CODES.SUCCESS);
      assert.equal(res.stdout.includes("\x1b["), false);
      const parsed = JSON.parse(res.stdout) as {
        schemaVersion?: string;
        tool?: { name?: string };
        scope?: { kind?: string };
      };
      assert.equal(parsed.schemaVersion, "1.0");
      assert.equal(parsed.tool?.name, "DevTrace");
      assert.equal(parsed.scope?.kind, "snapshot");
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
