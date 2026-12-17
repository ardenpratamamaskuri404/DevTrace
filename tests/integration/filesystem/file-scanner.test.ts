import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  resolveProjectRoot,
  scanProjectFiles
} from "../../../src/infrastructure/filesystem/index.js";

void describe("Bounded deterministic file scanner", () => {
  void it("scans supported JS/TS files deterministically and skips excluded, binary, and oversized files", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-scan-"));
    try {
      await mkdir(path.join(repoDir, "src"));
      await mkdir(path.join(repoDir, "node_modules", "pkg"), { recursive: true });

      await writeFile(path.join(repoDir, "src", "z.ts"), "export const z = 1;\n", "utf8");
      await writeFile(path.join(repoDir, "src", "a.js"), "export const a = 2;\n", "utf8");
      await writeFile(path.join(repoDir, "src", "big.ts"), "x".repeat(4096), "utf8");
      await writeFile(path.join(repoDir, "src", "bin.ts"), Buffer.from([0x61, 0x00, 0x62]));
      await writeFile(path.join(repoDir, "node_modules", "pkg", "index.js"), "module.exports = {};\n", "utf8");

      const root = await resolveProjectRoot(repoDir);
      const result = await scanProjectFiles({
        canonicalRoot: root.canonicalRoot,
        maxFileSizeBytes: 1024
      });

      assert.deepEqual(
        result.files.map((f) => f.path),
        ["src/a.js", "src/z.ts"]
      );

      const skippedByPath = new Map(result.skippedFiles.map((s) => [s.path, s.reason]));
      assert.equal(skippedByPath.get("src/big.ts"), "oversized");
      assert.equal(skippedByPath.get("src/bin.ts"), "binary");
    } finally {
      await rm(repoDir, { recursive: true, force: true });
    }
  });

  void it("enforces aggregate file-count and total-byte budgets", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-budget-"));
    try {
      await writeFile(path.join(repoDir, "a.ts"), "export const a = 1;\n", "utf8");
      await writeFile(path.join(repoDir, "b.ts"), "export const b = 2;\n", "utf8");
      await writeFile(path.join(repoDir, "c.ts"), "export const c = 3;\n", "utf8");

      const root = await resolveProjectRoot(repoDir);
      const result = await scanProjectFiles({
        canonicalRoot: root.canonicalRoot,
        maxScannedFiles: 2
      });

      assert.equal(result.files.length, 2);
      assert.equal(
        result.skippedFiles.some((s) => s.path === "c.ts" && s.reason === "budget-exceeded"),
        true
      );
    } finally {
      await rm(repoDir, { recursive: true, force: true });
    }
  });
});
