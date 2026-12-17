import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { RepositoryError } from "../../../src/domain/index.js";
import { resolveProjectRoot } from "../../../src/infrastructure/filesystem/index.js";
import { collectRepositoryChanges } from "../../../src/infrastructure/git/index.js";

const execFileAsync = promisify(execFile);

async function gitSetup(cwd: string, args: readonly string[]): Promise<void> {
  await execFileAsync("git", [...args], { cwd, shell: false });
}

void describe("Repository ChangeSet collector integration", () => {
  void it("falls back to snapshot mode for non-Git directories unless requireGit is true", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "devtrace-cs-nongit-"));
    try {
      const root = await resolveProjectRoot(dir);
      const snap = await collectRepositoryChanges({
        canonicalRoot: root.canonicalRoot,
        mode: "working-tree"
      });
      assert.equal(snap.gitRepository, false);
      assert.equal(snap.scopeKind, "snapshot");
      assert.equal(snap.changes.length, 0);

      await assert.rejects(
        () =>
          collectRepositoryChanges({
            canonicalRoot: root.canonicalRoot,
            mode: "working-tree",
            requireGit: true
          }),
        RepositoryError
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  void it("collects working-tree, staged, commit-range, and subdirectory changes accurately", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-cs-git-"));
    try {
      await gitSetup(repoDir, ["init", "-b", "main"]);
      await gitSetup(repoDir, ["config", "user.name", "Tester"]);
      await gitSetup(repoDir, ["config", "user.email", "tester@devtrace.local"]);

      await mkdir(path.join(repoDir, "packages", "web"), { recursive: true });
      await writeFile(path.join(repoDir, "packages", "web", "a.ts"), "export const a = 1;\n", "utf8");
      await writeFile(path.join(repoDir, "root.ts"), "export const r = 1;\n", "utf8");
      await gitSetup(repoDir, ["add", "--", "."]);
      await gitSetup(repoDir, ["commit", "-m", "v1"]);
      await gitSetup(repoDir, ["tag", "v1"]);

      // Commit v2 modifying web/a.ts and root.ts
      await writeFile(path.join(repoDir, "packages", "web", "a.ts"), "export const a = 2;\n", "utf8");
      await writeFile(path.join(repoDir, "root.ts"), "export const r = 2;\n", "utf8");
      await gitSetup(repoDir, ["add", "--", "."]);
      await gitSetup(repoDir, ["commit", "-m", "v2"]);

      // Stage one file and leave another untracked
      await writeFile(path.join(repoDir, "packages", "web", "staged.ts"), "export const s = 1;\n", "utf8");
      await gitSetup(repoDir, ["add", "--", "packages/web/staged.ts"]);
      await writeFile(path.join(repoDir, "packages", "web", "untracked.ts"), "export const u = 1;\n", "utf8");

      const root = await resolveProjectRoot(repoDir);

      // Staged mode sees only staged.ts
      const staged = await collectRepositoryChanges({
        canonicalRoot: root.canonicalRoot,
        mode: "staged"
      });
      assert.deepEqual(
        staged.changes.map((c) => `${c.status}:${c.path}`),
        ["added:packages/web/staged.ts"]
      );

      // Working-tree mode sees both staged.ts and untracked.ts
      const wt = await collectRepositoryChanges({
        canonicalRoot: root.canonicalRoot,
        mode: "working-tree"
      });
      assert.deepEqual(
        wt.changes.map((c) => `${c.status}:${c.path}`),
        ["added:packages/web/staged.ts", "untracked:packages/web/untracked.ts"]
      );

      // Commit-range scoped to packages/web subdirectory rebases paths & drops root.ts
      const subRoot = await resolveProjectRoot(path.join(repoDir, "packages", "web"));
      const range = await collectRepositoryChanges({
        canonicalRoot: subRoot.canonicalRoot,
        mode: "commit-range",
        baseRef: "v1",
        targetRef: "HEAD"
      });
      assert.deepEqual(
        range.changes.map((c) => `${c.status}:${c.path}`),
        ["modified:a.ts"]
      );
    } finally {
      await rm(repoDir, { recursive: true, force: true });
    }
  });
});
