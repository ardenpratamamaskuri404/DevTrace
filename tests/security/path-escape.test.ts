import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { RepositoryError } from "../../src/domain/index.js";
import {
  resolveProjectRoot,
  verifyContainedPath
} from "../../src/infrastructure/filesystem/index.js";

void describe("Path traversal, symlink, junction, and reserved-name escapes", () => {
  void it("blocks ../ traversal outside project root", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-esc-"));
    try {
      const root = await resolveProjectRoot(tempDir);
      const result = await verifyContainedPath(root.canonicalRoot, "../outside.ts");
      assert.equal(result.ok, false);
      assert.equal(result.reason, "symlink-blocked");
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  void it("blocks symlinks and Windows directory junctions escaping project root", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-repo-"));
    const outsideDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-out-"));
    try {
      await writeFile(path.join(outsideDir, "secret.ts"), "export const s = 1;\n", "utf8");
      const linkDir = path.join(repoDir, "linked-out");

      if (process.platform === "win32") {
        await symlink(outsideDir, linkDir, "junction");
      } else {
        await symlink(outsideDir, linkDir);
      }

      const root = await resolveProjectRoot(repoDir);
      const dirCheck = await verifyContainedPath(root.canonicalRoot, "linked-out");
      assert.equal(dirCheck.ok, false);
      assert.equal(dirCheck.reason, "symlink-blocked");

      const nestedCheck = await verifyContainedPath(
        root.canonicalRoot,
        path.join("linked-out", "secret.ts")
      );
      assert.equal(nestedCheck.ok, false);
      assert.equal(nestedCheck.reason, "symlink-blocked");
    } finally {
      await rm(repoDir, { recursive: true, force: true });
      await rm(outsideDir, { recursive: true, force: true });
    }
  });

  void it("blocks Windows reserved device names without opening OS devices", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-dev-"));
    try {
      await mkdir(path.join(repoDir, "src"));
      const root = await resolveProjectRoot(repoDir);
      const res = await verifyContainedPath(root.canonicalRoot, "src/NUL.ts");
      assert.equal(res.ok, false);
      assert.equal(res.reason, "reserved-name");
      await assert.rejects(() => resolveProjectRoot(path.join(repoDir, "CON")), RepositoryError);
    } finally {
      await rm(repoDir, { recursive: true, force: true });
    }
  });
});
