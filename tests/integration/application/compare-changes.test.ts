import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { compareChanges } from "../../../src/application/index.js";
import {
  EXIT_CODES,
  RepositoryError,
  ValidationError,
  resolveExitCode
} from "../../../src/domain/index.js";
import { DEFAULT_CONFIG } from "../../../src/shared/config/index.js";

const execFileAsync = promisify(execFile);

async function git(cwd: string, args: readonly string[]): Promise<string> {
  const res = await execFileAsync("git", [...args], { cwd, shell: false });
  return res.stdout.trim();
}

async function initRepo(dir: string): Promise<void> {
  await git(dir, ["init"]);
  await git(dir, ["config", "user.email", "devtrace-test@example.com"]);
  await git(dir, ["config", "user.name", "DevTrace Test"]);
}

void describe("compareChanges use case", () => {
  void it("compares commit ranges (--base .. --target) and detects impact + export changes", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "devtrace-cmp-range-"));
    try {
      await initRepo(dir);
      await mkdir(path.join(dir, "src"), { recursive: true });
      await writeFile(
        path.join(dir, "src", "math.ts"),
        "export function add(a: number, b: number) { return a + b; }\nexport const PI = 3.14;\n",
        "utf8"
      );
      await writeFile(
        path.join(dir, "src", "app.ts"),
        'import { add } from "./math.js";\nexport const res = add(1, 2);\n',
        "utf8"
      );
      await git(dir, ["add", "."]);
      await git(dir, ["commit", "-m", "initial"]);
      const baseSha = await git(dir, ["rev-parse", "HEAD"]);

      await writeFile(
        path.join(dir, "src", "math.ts"),
        "export function add(a: number, b: number) { return a + b + 1; }\n",
        "utf8"
      );
      await git(dir, ["add", "."]);
      await git(dir, ["commit", "-m", "remove PI"]);
      const targetSha = await git(dir, ["rev-parse", "HEAD"]);

      const result = await compareChanges({
        targetPath: dir,
        config: DEFAULT_CONFIG,
        toolName: "DevTrace",
        toolVersion: "0.1.0",
        baseRef: baseSha,
        targetRef: targetSha
      });

      assert.equal(result.scope.kind, "commit-range");
      assert.equal(result.scope.base, baseSha);
      assert.equal(result.scope.target, targetSha);
      assert.deepEqual(
        result.changes.map((c) => c.path),
        ["src/math.ts"]
      );
      const ruleIds = new Set(result.findings.map((f) => f.ruleId));
      assert.equal(ruleIds.has("IMPACT-001"), true);
      assert.equal(ruleIds.has("API-001"), true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  void it("supports --staged mode (ignoring unstaged working-tree edits) and default HEAD working-tree mode", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "devtrace-cmp-staged-"));
    try {
      await initRepo(dir);
      await mkdir(path.join(dir, "src"), { recursive: true });
      await writeFile(path.join(dir, "src", "a.ts"), "export const a = 1;\n", "utf8");
      await writeFile(path.join(dir, "src", "b.ts"), "export const b = 1;\n", "utf8");
      await git(dir, ["add", "."]);
      await git(dir, ["commit", "-m", "init"]);

      await writeFile(path.join(dir, "src", "a.ts"), "export const a = 2;\n", "utf8");
      await git(dir, ["add", "src/a.ts"]);
      await writeFile(path.join(dir, "src", "b.ts"), "export const b = 2;\n", "utf8");

      const stagedRes = await compareChanges({
        targetPath: dir,
        config: DEFAULT_CONFIG,
        toolName: "DevTrace",
        toolVersion: "0.1.0",
        staged: true
      });
      assert.equal(stagedRes.scope.kind, "staged");
      assert.equal(stagedRes.scope.base, "HEAD");
      assert.deepEqual(
        stagedRes.changes.map((c) => c.path),
        ["src/a.ts"]
      );

      const defaultWtRes = await compareChanges({
        targetPath: dir,
        config: DEFAULT_CONFIG,
        toolName: "DevTrace",
        toolVersion: "0.1.0"
      });
      assert.equal(defaultWtRes.scope.kind, "working-tree");
      assert.equal(defaultWtRes.scope.base, "HEAD");
      assert.deepEqual(
        defaultWtRes.changes.map((c) => c.path),
        ["src/a.ts", "src/b.ts"]
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  void it("fails with exit code 3 on non-Git dirs or repos without HEAD, and exit code 2 on mutually exclusive modes", async () => {
    const nonGit = await mkdtemp(path.join(os.tmpdir(), "devtrace-cmp-nongit-"));
    const unbornGit = await mkdtemp(path.join(os.tmpdir(), "devtrace-cmp-unborn-"));
    try {
      await assert.rejects(
        () =>
          compareChanges({
            targetPath: nonGit,
            config: DEFAULT_CONFIG,
            toolName: "DevTrace",
            toolVersion: "0.1.0"
          }),
        (err: unknown) =>
          err instanceof RepositoryError && resolveExitCode(err) === EXIT_CODES.REPOSITORY_ERROR
      );

      await initRepo(unbornGit);
      await assert.rejects(
        () =>
          compareChanges({
            targetPath: unbornGit,
            config: DEFAULT_CONFIG,
            toolName: "DevTrace",
            toolVersion: "0.1.0"
          }),
        (err: unknown) =>
          err instanceof RepositoryError && resolveExitCode(err) === EXIT_CODES.REPOSITORY_ERROR
      );

      await assert.rejects(
        () =>
          compareChanges({
            targetPath: unbornGit,
            config: DEFAULT_CONFIG,
            toolName: "DevTrace",
            toolVersion: "0.1.0",
            staged: true,
            workingTree: true
          }),
        (err: unknown) =>
          err instanceof ValidationError && resolveExitCode(err) === EXIT_CODES.INVALID_INPUT
      );
    } finally {
      await rm(nonGit, { recursive: true, force: true });
      await rm(unbornGit, { recursive: true, force: true });
    }
  });
});
