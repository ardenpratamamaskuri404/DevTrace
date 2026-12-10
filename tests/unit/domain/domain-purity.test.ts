import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";

const FORBIDDEN_IMPORT_PATTERNS = [
  /from\s+["']node:/,
  /from\s+["'](?:fs|path|os|child_process|http|https|net|crypto)["']/,
  /from\s+["'][^"']*(?:cli|infrastructure|analyzers|application)\//
];

async function collectTsFiles(dirPath: string): Promise<string[]> {
  const entries = await readdir(dirPath, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectTsFiles(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      files.push(fullPath);
    }
  }
  return files;
}

void describe("Domain layer purity", () => {
  void it("contains zero Node/IO/CLI/infrastructure imports under src/domain", async () => {
    const domainRoot = path.resolve("src", "domain");
    const files = await collectTsFiles(domainRoot);
    assert.ok(files.length > 0, "Expected domain TypeScript files to exist");

    for (const filePath of files) {
      const content = await readFile(filePath, "utf8");
      for (const pattern of FORBIDDEN_IMPORT_PATTERNS) {
        assert.equal(
          pattern.test(content),
          false,
          `Forbidden dependency detected in ${path.relative(process.cwd(), filePath)}`
        );
      }
    }
  });
});
