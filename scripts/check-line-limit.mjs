import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const MAX_LINES = 300;
const TARGET_ROOTS = ["src", "tests"];
const CHECKED_EXTENSIONS = new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".mjs", ".cjs"]);

/**
 * Recursively collects source and test files under a root directory.
 */
async function collectFiles(dirPath) {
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
    if (entry.name === "fixtures" && path.basename(dirPath) === "tests") {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(fullPath)));
    } else if (entry.isFile() && CHECKED_EXTENSIONS.has(path.extname(entry.name))) {
      files.push(fullPath);
    }
  }
  return files;
}

/**
 * Counts physical lines in a UTF-8 file consistently across LF and CRLF line endings.
 */
function countLines(content) {
  if (content.length === 0) {
    return 0;
  }
  const normalized = content.endsWith("\n") ? content.slice(0, -1) : content;
  return normalized.split(/\r?\n/).length;
}

const violations = [];
let checkedCount = 0;

for (const root of TARGET_ROOTS) {
  const files = await collectFiles(path.resolve(root));
  for (const filePath of files.sort()) {
    const content = await readFile(filePath, "utf8");
    const lines = countLines(content);
    checkedCount += 1;
    if (lines > MAX_LINES) {
      violations.push({
        file: path.relative(process.cwd(), filePath).replaceAll("\\", "/"),
        lines
      });
    }
  }
}

if (violations.length > 0) {
  for (const item of violations) {
    console.error(`Line limit exceeded: ${item.file} (${item.lines} > ${MAX_LINES})`);
  }
  process.exit(1);
}

console.log(`Line-limit check passed (${checkedCount} file(s), max ${MAX_LINES} lines).`);
