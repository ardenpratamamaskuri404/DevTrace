import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { RepositoryError } from "../../../src/domain/index.js";
import {
  resolveProjectRoot,
  verifyContainedPath
} from "../../../src/infrastructure/filesystem/index.js";

void describe("Project root discovery and path containment", () => {
  void it("canonicalizes project root and reads sanitized package.json name", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-root-"));
    try {
      await writeFile(
        path.join(tempDir, "package.json"),
        JSON.stringify({ name: "\x1b[31mmy-app\x1b[0m" }),
        "utf8"
      );
      await mkdir(path.join(tempDir, "src"));
      await writeFile(path.join(tempDir, "src", "index.ts"), "export const x = 1;\n", "utf8");

      const root = await resolveProjectRoot(tempDir);
      assert.equal(root.projectName, "my-app");
      assert.equal(root.inputWasFile, false);

      const contained = await verifyContainedPath(root.canonicalRoot, "src/index.ts");
      assert.equal(contained.ok, true);
      assert.equal(contained.posixRelativePath, "src/index.ts");
      assert.equal(contained.stats.isFile(), true);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  void it("supports passing a single file path and resolves its parent as project root", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-file-"));
    try {
      const target = path.join(tempDir, "entry.ts");
      await writeFile(target, "export {};\n", "utf8");

      const resolved = await resolveProjectRoot(target);
      assert.equal(resolved.inputWasFile, true);
      assert.equal(resolved.initialRelativeFile, "entry.ts");
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  void it("throws RepositoryError (exit code 3) for non-existent paths", async () => {
    await assert.rejects(
      () => resolveProjectRoot(path.join(os.tmpdir(), "devtrace-nonexistent-999999")),
      RepositoryError
    );
  });
});
