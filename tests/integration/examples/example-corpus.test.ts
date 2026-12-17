import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { analyzeProject } from "../../../src/application/index.js";
import { renderMarkdownReport } from "../../../src/infrastructure/reporters/index.js";
import { loadDevTraceConfig } from "../../../src/shared/config/index.js";

const execFileAsync = promisify(execFile);
const EXAMPLE_DIR = path.resolve("examples", "sample-ts-app");

async function git(cwd: string, args: readonly string[]): Promise<void> {
  await execFileAsync("git", [...args], { cwd, shell: false });
}

void describe("Example corpus integration (examples/sample-ts-app)", () => {
  void it("loads example devtrace.config.json and analyzes impact across pricing -> checkout -> index", async () => {
    const tempRepo = await mkdtemp(path.join(os.tmpdir(), "devtrace-example-corpus-"));
    try {
      await cp(EXAMPLE_DIR, tempRepo, { recursive: true });
      await git(tempRepo, ["init"]);
      await git(tempRepo, ["config", "user.email", "example@devtrace.local"]);
      await git(tempRepo, ["config", "user.name", "DevTrace Example"]);
      await git(tempRepo, ["add", "."]);
      await git(tempRepo, ["commit", "-m", "initial example app"]);

      // Remove `formatCurrency` export from pricing.ts
      const pricingPath = path.join(tempRepo, "src", "pricing.ts");
      const original = await readFile(pricingPath, "utf8");
      const modified = original.replace(/export function formatCurrency[\s\S]*$/, "");
      await writeFile(pricingPath, modified, "utf8");

      const loaded = await loadDevTraceConfig({ projectRoot: tempRepo });
      assert.equal(loaded.config.analysis.relationshipDepth, 2);

      const result = await analyzeProject({
        targetPath: tempRepo,
        config: loaded.config,
        toolName: "DevTrace",
        toolVersion: "0.1.0"
      });

      assert.equal(result.project.name, "sample-ts-app");
      assert.equal(result.summary.changedFiles, 1);

      const impact = result.findings.find((f) => f.ruleId === "IMPACT-001");
      assert.ok(impact !== undefined);
      assert.equal(impact.paths.includes("src/checkout.ts"), true);
      assert.equal(impact.paths.includes("src/index.ts"), true);

      const api = result.findings.find((f) => f.ruleId === "API-001");
      assert.ok(api !== undefined);
      assert.equal(api.severity, "high");
      assert.equal(
        api.evidence.some((e) => e.symbol === "formatCurrency"),
        true
      );

      const md = renderMarkdownReport(result, { title: "Example App Impact Report" });
      assert.match(md, /^# Example App Impact Report/);
      assert.match(md, /src\/checkout\.ts/);
    } finally {
      await rm(tempRepo, { recursive: true, force: true });
    }
  });
});
