import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { analyzeProject } from "../../../src/application/index.js";
import { DEFAULT_CONFIG } from "../../../src/shared/config/index.js";

const execFileAsync = promisify(execFile);

async function gitSetup(cwd: string, args: readonly string[]): Promise<void> {
  await execFileAsync("git", [...args], { cwd, shell: false });
}

void describe("AnalyzeProject end-to-end use case", () => {
  void it("detects direct importers, export removals, config edits, and blocks .env reads", async () => {
    const repoDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-analyze-e2e-"));
    try {
      await gitSetup(repoDir, ["init", "-b", "main"]);
      await gitSetup(repoDir, ["config", "user.name", "Tester"]);
      await gitSetup(repoDir, ["config", "user.email", "tester@devtrace.local"]);

      await mkdir(path.join(repoDir, "src"));
      await writeFile(
        path.join(repoDir, "package.json"),
        JSON.stringify({ name: "fixture-app", version: "1.0.0" }),
        "utf8"
      );
      await writeFile(
        path.join(repoDir, "src", "math.ts"),
        "export function add(a: number, b: number): number { return a + b; }\nexport function legacy(): number { return 0; }\n",
        "utf8"
      );
      await writeFile(
        path.join(repoDir, "src", "index.ts"),
        'import { add } from "./math.js";\nexport const sum = add(1, 2);\n',
        "utf8"
      );
      await gitSetup(repoDir, ["add", "--", "."]);
      await gitSetup(repoDir, ["commit", "-m", "initial commit"]);

      // Make working-tree modifications + add a secret .env file
      await writeFile(
        path.join(repoDir, "src", "math.ts"),
        "export function add(a: number, b: number): number { return a + b + 1; }\nexport function multiply(a: number, b: number): number { return a * b; }\n",
        "utf8"
      );
      await writeFile(
        path.join(repoDir, "package.json"),
        JSON.stringify({ name: "fixture-app", version: "1.0.1" }),
        "utf8"
      );
      await writeFile(
        path.join(repoDir, ".env"),
        "SECRET_TOKEN=NEVER_APPEAR_IN_OUTPUT_98765\n",
        "utf8"
      );

      const result = await analyzeProject({
        targetPath: repoDir,
        config: DEFAULT_CONFIG,
        toolName: "DevTrace",
        toolVersion: "0.1.0"
      });

      assert.equal(result.schemaVersion, "1.0");
      assert.equal(result.project.name, "fixture-app");
      assert.equal(result.project.gitRepository, true);
      assert.equal(result.scope.kind, "working-tree");

      const ruleIds = new Set(result.findings.map((f) => f.ruleId));
      assert.equal(ruleIds.has("CHANGE-001"), true);
      assert.equal(ruleIds.has("IMPACT-001"), true);
      assert.equal(ruleIds.has("CONFIG-001"), true);
      assert.equal(ruleIds.has("API-001"), true);
      assert.equal(ruleIds.has("DOCS-001"), true);

      const apiFinding = result.findings.find((f) => f.ruleId === "API-001");
      assert.ok(apiFinding !== undefined);
      assert.equal(apiFinding.severity, "high");
      assert.equal(
        apiFinding.evidence.some((e) => e.symbol === "legacy"),
        true
      );

      const impactFinding = result.findings.find((f) => f.ruleId === "IMPACT-001");
      assert.equal(impactFinding?.paths.includes("src/index.ts"), true);

      assert.equal(
        result.skippedFiles.some((s) => s.path === ".env" && s.reason === "secret-denylist"),
        true
      );
      assert.equal(JSON.stringify(result).includes("NEVER_APPEAR_IN_OUTPUT_98765"), false);
    } finally {
      await rm(repoDir, { recursive: true, force: true });
    }
  });
});
