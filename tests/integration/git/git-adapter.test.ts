import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import {
  detectGitRepository,
  getDiffNameStatusZ,
  getDiffNumStatZ,
  getStatusPorcelainZ,
  hasHeadCommit,
  readFileAtGitRef,
  verifyGitCommitRef
} from "../../../src/infrastructure/git/index.js";

const execFileAsync = promisify(execFile);

async function gitSetup(cwd: string, args: readonly string[]): Promise<void> {
  await execFileAsync("git", [...args], { cwd, shell: false });
}

void describe("Safe Git adapter integration", () => {
  void it("distinguishes Git repositories from non-Git directories", async () => {
    const nonGit = await mkdtemp(path.join(os.tmpdir(), "devtrace-nongit-"));
    try {
      const info = await detectGitRepository({ cwd: nonGit });
      assert.equal(info.gitAvailable, true);
      assert.equal(info.isGitRepository, false);
      assert.equal(info.topLevelPath, null);
    } finally {
      await rm(nonGit, { recursive: true, force: true });
    }
  });

  void it("queries NUL-delimited status, diffs, Unicode/space paths, and git show safely", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-git-int-"));
    try {
      await gitSetup(repoDir, ["init", "-b", "main"]);
      await gitSetup(repoDir, ["config", "user.name", "DevTrace Test"]);
      await gitSetup(repoDir, ["config", "user.email", "test@devtrace.local"]);

      assert.equal(await hasHeadCommit({ cwd: repoDir }), false);

      await writeFile(path.join(repoDir, "hello world.ts"), "export const a = 1;\n", "utf8");
      await writeFile(path.join(repoDir, "bin.dat"), Buffer.from([0x00, 0x01, 0x02, 0x03]));
      await gitSetup(repoDir, ["add", "--", "hello world.ts", "bin.dat"]);
      await gitSetup(repoDir, ["commit", "-m", "initial commit"]);

      const detected = await detectGitRepository({ cwd: repoDir });
      assert.equal(detected.isGitRepository, true);
      assert.equal(await hasHeadCommit({ cwd: repoDir }), true);

      const headSha = await verifyGitCommitRef({ cwd: repoDir }, "HEAD");
      assert.match(headSha, /^[0-9a-f]{40}$/);

      // Modify tracked file and add an untracked file with spaces
      await writeFile(path.join(repoDir, "hello world.ts"), "export const a = 2;\n", "utf8");
      await writeFile(path.join(repoDir, "new file.ts"), "export const b = 3;\n", "utf8");

      const statusBuf = await getStatusPorcelainZ({ cwd: repoDir });
      const statusStr = statusBuf.toString("utf8");
      assert.equal(statusStr.includes("hello world.ts"), true);
      assert.equal(statusStr.includes("new file.ts"), true);

      const diffBuf = await getDiffNameStatusZ({ cwd: repoDir, baseRef: "HEAD" });
      assert.equal(diffBuf.toString("utf8").includes("hello world.ts"), true);

      const numStatBuf = await getDiffNumStatZ({ cwd: repoDir, baseRef: "HEAD" });
      assert.equal(numStatBuf.toString("utf8").includes("hello world.ts"), true);

      const oldContent = await readFileAtGitRef({ cwd: repoDir }, "HEAD", "hello world.ts");
      assert.equal(oldContent, "export const a = 1;\n");
    } finally {
      await rm(repoDir, { recursive: true, force: true });
    }
  });
});
