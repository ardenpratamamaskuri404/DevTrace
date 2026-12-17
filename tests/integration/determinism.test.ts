import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { analyzeProject } from "../../src/application/index.js";
import {
  renderMarkdownReport,
  serializeAnalysisResultJson
} from "../../src/infrastructure/reporters/index.js";
import { DEFAULT_CONFIG } from "../../src/shared/config/index.js";

const execFileAsync = promisify(execFile);

async function git(cwd: string, args: readonly string[]): Promise<void> {
  await execFileAsync("git", [...args], { cwd, shell: false });
}

async function buildIdenticalFixture(dir: string): Promise<void> {
  await git(dir, ["init"]);
  await git(dir, ["config", "user.email", "det@example.com"]);
  await git(dir, ["config", "user.name", "Det Test"]);
  await mkdir(path.join(dir, "src"), { recursive: true });
  await writeFile(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "deterministic-pkg", version: "1.0.0" }),
    "utf8"
  );
  await writeFile(
    path.join(dir, "src", "utils.ts"),
    "export const a = 1;\nexport const b = 2;\n",
    "utf8"
  );
  await writeFile(
    path.join(dir, "src", "main.ts"),
    'import { a } from "./utils.js";\nexport const out = a;\n',
    "utf8"
  );
  await git(dir, ["add", "."]);
  await git(dir, ["commit", "-m", "base"]);

  await writeFile(path.join(dir, "src", "utils.ts"), "export const a = 42;\n", "utf8");
}

void describe("Cross-run & cross-directory determinism", () => {
  void it("produces byte-for-byte identical JSON and Markdown across separate directories and runs", async () => {
    const dirA = await mkdtemp(path.join(os.tmpdir(), "devtrace-det-a-"));
    const dirB = await mkdtemp(path.join(os.tmpdir(), "devtrace-det-b-"));
    try {
      await buildIdenticalFixture(dirA);
      await buildIdenticalFixture(dirB);

      const resA1 = await analyzeProject({
        targetPath: dirA,
        config: DEFAULT_CONFIG,
        toolName: "DevTrace",
        toolVersion: "0.1.0"
      });
      const resA2 = await analyzeProject({
        targetPath: dirA,
        config: DEFAULT_CONFIG,
        toolName: "DevTrace",
        toolVersion: "0.1.0"
      });
      const resB = await analyzeProject({
        targetPath: dirB,
        config: DEFAULT_CONFIG,
        toolName: "DevTrace",
        toolVersion: "0.1.0"
      });

      const jsonA1 = serializeAnalysisResultJson(resA1);
      const jsonA2 = serializeAnalysisResultJson(resA2);
      const jsonB = serializeAnalysisResultJson(resB);

      assert.equal(jsonA1, jsonA2);
      assert.equal(jsonA1, jsonB);
      assert.equal(jsonA1.includes(dirA), false);
      assert.equal(jsonB.includes(dirB), false);

      const mdA = renderMarkdownReport(resA1);
      const mdB = renderMarkdownReport(resB);
      assert.equal(mdA, mdB);
    } finally {
      await rm(dirA, { recursive: true, force: true });
      await rm(dirB, { recursive: true, force: true });
    }
  });
});
