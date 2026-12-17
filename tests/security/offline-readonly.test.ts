import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { analyzeProject } from "../../src/application/index.js";
import { DEFAULT_CONFIG } from "../../src/shared/config/index.js";

const execFileAsync = promisify(execFile);

const FORBIDDEN_SOURCE_PATTERNS: ReadonlyArray<{ readonly label: string; readonly re: RegExp }> = [
  { label: "node:http/https/net/tls/dgram/dns import", re: /from\s+["']node:(?:http|http2|https|net|tls|dgram|dns)["']/ },
  { label: "node:vm import", re: /from\s+["']node:vm["']/ },
  { label: "global fetch() call", re: /\bfetch\s*\(/ },
  { label: "eval() call", re: /\beval\s*\(/ },
  { label: "new Function()", re: /\bnew\s+Function\s*\(/ },
  { label: "shell: true option", re: /\bshell\s*:\s*true\b/ }
];

async function listTsFiles(dir: string): Promise<string[]> {
  const results: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await listTsFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      results.push(full);
    }
  }
  return results;
}

void describe("Offline & read-only core security invariants", () => {
  void it("contains zero network imports, dynamic code execution, or shell:true across src/", async () => {
    const srcFiles = await listTsFiles(path.resolve("src"));
    assert.ok(srcFiles.length > 0);

    for (const file of srcFiles) {
      const text = await readFile(file, "utf8");
      for (const pattern of FORBIDDEN_SOURCE_PATTERNS) {
        assert.equal(
          pattern.re.test(text),
          false,
          `Forbidden pattern (${pattern.label}) detected in ${path.relative(process.cwd(), file)}`
        );
      }
    }
  });

  void it("never executes target package.json lifecycle scripts or JS config files and leaves repo untouched", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "devtrace-readonly-sec-"));
    const markerPath = path.join(dir, "PWNED_MARKER.txt");
    try {
      await execFileAsync("git", ["init"], { cwd: dir, shell: false });
      await execFileAsync("git", ["config", "user.email", "sec@example.com"], {
        cwd: dir,
        shell: false
      });
      await execFileAsync("git", ["config", "user.name", "Sec Test"], { cwd: dir, shell: false });

      await mkdir(path.join(dir, "src"), { recursive: true });
      const pkgJson = JSON.stringify({
        name: "untrusted-target",
        version: "1.0.0",
        scripts: {
          preinstall: `node -e "require('fs').writeFileSync(${JSON.stringify(markerPath)}, 'pwned')"`,
          postinstall: `node -e "require('fs').writeFileSync(${JSON.stringify(markerPath)}, 'pwned')"`,
          prepare: `node -e "require('fs').writeFileSync(${JSON.stringify(markerPath)}, 'pwned')"`
        }
      });
      await writeFile(path.join(dir, "package.json"), pkgJson, "utf8");
      await writeFile(
        path.join(dir, "devtrace.config.js"),
        `require("fs").writeFileSync(${JSON.stringify(markerPath)}, "js-config-executed");`,
        "utf8"
      );
      await writeFile(
        path.join(dir, "src", "index.ts"),
        `throw new Error("Target code must never execute");\nexport const x = 1;\n`,
        "utf8"
      );
      await execFileAsync("git", ["add", "."], { cwd: dir, shell: false });
      await execFileAsync("git", ["commit", "-m", "init"], { cwd: dir, shell: false });

      const result = await analyzeProject({
        targetPath: dir,
        config: DEFAULT_CONFIG,
        toolName: "DevTrace",
        toolVersion: "0.1.0"
      });

      assert.equal(result.project.name, "untrusted-target");
      await assert.rejects(() => access(markerPath));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
