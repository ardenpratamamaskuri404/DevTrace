import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { EXIT_CODES, type AnalysisResult } from "../../src/domain/index.js";

const execFileAsync = promisify(execFile);
const CLI_ENTRY = path.resolve("dist", "cli", "index.js");

async function runCliProcess(
  args: readonly string[]
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  try {
    const res = await execFileAsync(process.execPath, [CLI_ENTRY, ...args], { shell: false });
    return { stdout: res.stdout, stderr: res.stderr, exitCode: 0 };
  } catch (error) {
    const err = error as { stdout?: string; stderr?: string; code?: number };
    return {
      stdout: err.stdout ?? "",
      stderr: err.stderr ?? "",
      exitCode: typeof err.code === "number" ? err.code : 1
    };
  }
}

async function git(cwd: string, args: readonly string[]): Promise<string> {
  const res = await execFileAsync("git", [...args], { cwd, shell: false });
  return res.stdout.trim();
}

void describe("CLI compare command end-to-end", () => {
  void it("runs compare --base --target --json and returns structured commit-range output", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "devtrace-e2e-cmp-"));
    try {
      await git(dir, ["init"]);
      await git(dir, ["config", "user.email", "devtrace-e2e@example.com"]);
      await git(dir, ["config", "user.name", "DevTrace E2E"]);
      await mkdir(path.join(dir, "src"), { recursive: true });
      await writeFile(path.join(dir, "src", "core.ts"), "export const v = 1;\n", "utf8");
      await git(dir, ["add", "."]);
      await git(dir, ["commit", "-m", "v1"]);
      const base = await git(dir, ["rev-parse", "HEAD"]);

      await writeFile(path.join(dir, "src", "core.ts"), "export const v = 2;\n", "utf8");
      await git(dir, ["add", "."]);
      await git(dir, ["commit", "-m", "v2"]);
      const target = await git(dir, ["rev-parse", "HEAD"]);

      const res = await runCliProcess(["compare", dir, "--base", base, "--target", target, "--json"]);
      assert.equal(res.exitCode, EXIT_CODES.SUCCESS);
      const parsed = JSON.parse(res.stdout) as AnalysisResult;
      assert.equal(parsed.scope.kind, "commit-range");
      assert.equal(parsed.scope.base, base);
      assert.equal(parsed.scope.target, target);
      assert.equal(parsed.summary.changedFiles, 1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  void it("returns exit code 3 for non-Git targets and exit code 2 for mutually exclusive flags", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "devtrace-e2e-cmp-err-"));
    try {
      const nonGit = await runCliProcess(["compare", dir]);
      assert.equal(nonGit.exitCode, EXIT_CODES.REPOSITORY_ERROR);
      assert.match(nonGit.stderr, /not a Git repository/i);

      const badFlags = await runCliProcess(["compare", dir, "--staged", "--target", "HEAD"]);
      assert.equal(badFlags.exitCode, EXIT_CODES.INVALID_INPUT);
      assert.match(badFlags.stderr, /mutually exclusive/i);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
