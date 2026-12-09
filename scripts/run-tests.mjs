import { execFileSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";

const TEST_ROOT = path.resolve("dist-test", "tests");

/**
 * Collects compiled `.test.js` files in deterministic lexicographical order.
 */
async function collectTests(dirPath) {
  let entries;
  try {
    entries = await readdir(dirPath, { withFileTypes: true });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }

  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectTests(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith(".test.js")) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

const testFiles = await collectTests(TEST_ROOT);
if (testFiles.length === 0) {
  console.error("No compiled test files found under dist-test/tests.");
  process.exit(1);
}

execFileSync(process.execPath, ["--test", ...testFiles], {
  stdio: "inherit",
  shell: false
});
