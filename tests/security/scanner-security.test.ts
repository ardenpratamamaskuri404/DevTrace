import assert from "node:assert/strict";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { InterruptedError } from "../../src/domain/index.js";
import {
  resolveProjectRoot,
  scanProjectFiles
} from "../../src/infrastructure/filesystem/index.js";

void describe("File scanner security invariants", () => {
  void it("never reads .env, private keys, or .npmrc even when --include matches everything", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-sec-scan-"));
    try {
      const secretMarker = "SUPER_SECRET_ENV_VALUE_DO_NOT_READ_999";
      await writeFile(path.join(repoDir, ".env"), `API_KEY=${secretMarker}\n`, "utf8");
      await writeFile(path.join(repoDir, ".env.local"), `TOKEN=${secretMarker}\n`, "utf8");
      await writeFile(path.join(repoDir, "prod.key"), secretMarker, "utf8");
      await writeFile(path.join(repoDir, ".npmrc"), `//registry/:_authToken=${secretMarker}\n`, "utf8");
      await writeFile(path.join(repoDir, "safe.ts"), "export const ok = true;\n", "utf8");

      const root = await resolveProjectRoot(repoDir);
      const result = await scanProjectFiles({
        canonicalRoot: root.canonicalRoot,
        include: ["**/*"],
        exclude: []
      });

      assert.deepEqual(
        result.files.map((f) => f.path),
        ["safe.ts"]
      );
      for (const file of result.files) {
        assert.equal(file.content.includes(secretMarker), false);
      }

      const denylisted = result.skippedFiles
        .filter((s) => s.reason === "secret-denylist")
        .map((s) => s.path);
      assert.deepEqual(denylisted, [".env", ".env.local", ".npmrc", "prod.key"]);
    } finally {
      await rm(repoDir, { recursive: true, force: true });
    }
  });

  void it("blocks directory symlink/junction escapes during recursive scan", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-scan-sym-"));
    const outsideDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-scan-out-"));
    try {
      await writeFile(path.join(outsideDir, "leaked.ts"), "export const leaked = 1;\n", "utf8");
      const linkPath = path.join(repoDir, "ext");
      if (process.platform === "win32") {
        await symlink(outsideDir, linkPath, "junction");
      } else {
        await symlink(outsideDir, linkPath);
      }

      const root = await resolveProjectRoot(repoDir);
      const result = await scanProjectFiles({ canonicalRoot: root.canonicalRoot });
      assert.equal(result.files.length, 0);
      assert.equal(
        result.skippedFiles.some((s) => s.path === "ext" && s.reason === "symlink-blocked"),
        true
      );
    } finally {
      await rm(repoDir, { recursive: true, force: true });
      await rm(outsideDir, { recursive: true, force: true });
    }
  });

  void it("aborts cleanly with InterruptedError when AbortSignal is triggered", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-scan-abort-"));
    try {
      const controller = new AbortController();
      controller.abort();
      const root = await resolveProjectRoot(repoDir);
      await assert.rejects(
        () => scanProjectFiles({ canonicalRoot: root.canonicalRoot, signal: controller.signal }),
        InterruptedError
      );
    } finally {
      await rm(repoDir, { recursive: true, force: true });
    }
  });
});
