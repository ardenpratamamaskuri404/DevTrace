import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { runCli } from "../../src/cli/commands/router.js";
import { EXIT_CODES } from "../../src/domain/index.js";

const execFileAsync = promisify(execFile);
const CLI_ENTRY = path.resolve("dist", "cli", "index.js");

async function runCliProcess(
  args: readonly string[],
  envOverrides: Record<string, string> = {}
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  try {
    const res = await execFileAsync(process.execPath, [CLI_ENTRY, ...args], {
      shell: false,
      env: { ...process.env, ...envOverrides }
    });
    return { stdout: res.stdout, stderr: res.stderr, exitCode: 0 };
  } catch (error) {
    const err = error as { stdout?: string; stderr?: string; code?: number };
    return {
      stdout: err.stdout ?? "",
      stderr: err.stderr ?? "",
      exitCode: typeof err.code === "number" ? err.code : 1
    };
  }
}

async function git(cwd: string, args: readonly string[]): Promise<void> {
  await execFileAsync("git", [...args], { cwd, shell: false });
}

void describe("CLI end-to-end workflow, --fail-on thresholds, and interruption", () => {
  void it("enforces --fail-on thresholds and runs analyze -> JSON -> report Markdown round-trip", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "devtrace-e2e-flow-"));
    const outDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-e2e-out-"));
    try {
      await git(dir, ["init"]);
      await git(dir, ["config", "user.email", "devtrace-e2e@example.com"]);
      await git(dir, ["config", "user.name", "DevTrace E2E"]);
      await mkdir(path.join(dir, "src"), { recursive: true });
      await writeFile(
        path.join(dir, "src", "api.ts"),
        "export function stable(): number { return 1; }\nexport function removedFn(): number { return 2; }\n",
        "utf8"
      );
      await writeFile(
        path.join(dir, "src", "consumer.ts"),
        'import { stable } from "./api.js";\nexport const val = stable();\n',
        "utf8"
      );
      await git(dir, ["add", "."]);
      await git(dir, ["commit", "-m", "initial"]);

      // Remove exported function -> triggers high-severity API-001 finding
      await writeFile(
        path.join(dir, "src", "api.ts"),
        "export function stable(): number { return 10; }\n",
        "utf8"
      );

      const failHigh = await runCliProcess(["analyze", dir, "--fail-on", "high", "--quiet"]);
      assert.equal(failHigh.exitCode, EXIT_CODES.THRESHOLD_MET);

      const failCmp = await runCliProcess(["compare", dir, "--fail-on", "medium", "--quiet"]);
      assert.equal(failCmp.exitCode, EXIT_CODES.THRESHOLD_MET);

      const jsonPath = path.join(outDir, "analysis.json");
      const mdPath = path.join(outDir, "review.md");

      const saveJson = await runCliProcess(["analyze", dir, "--json", "--output", jsonPath]);
      assert.equal(saveJson.exitCode, EXIT_CODES.SUCCESS);
      assert.equal(saveJson.stdout, "");

      const toMd = await runCliProcess([
        "report",
        "--input",
        jsonPath,
        "--format",
        "markdown",
        "--output",
        mdPath
      ]);
      assert.equal(toMd.exitCode, EXIT_CODES.SUCCESS);

      const mdText = await readFile(mdPath, "utf8");
      assert.match(mdText, /API-001/);
      assert.match(mdText, /IMPACT-001/);
      assert.match(mdText, /## 9\. Tool & Analyzer Versions/);

      const roundTrip = await runCliProcess(["report", "--input", jsonPath, "--format", "json"]);
      assert.equal(roundTrip.exitCode, EXIT_CODES.SUCCESS);
      assert.equal(roundTrip.stdout, await readFile(jsonPath, "utf8"));
    } finally {
      await rm(dir, { recursive: true, force: true });
      await rm(outDir, { recursive: true, force: true });
    }
  });

  void it("returns exit code 0 when no findings meet --fail-on and exit code 130 when interrupted", async () => {
    const cleanDir = await mkdtemp(path.join(os.tmpdir(), "devtrace-e2e-clean-"));
    try {
      const okRes = await runCliProcess(["analyze", cleanDir, "--fail-on", "low", "--no-color"], {
        NO_COLOR: "1"
      });
      assert.equal(okRes.exitCode, EXIT_CODES.SUCCESS);
      assert.equal(okRes.stdout.includes("\x1b["), false);

      const controller = new AbortController();
      controller.abort();
      let stderr = "";
      const interruptedCode = await runCli(["analyze", cleanDir], {
        writeStdout: () => undefined,
        writeStderr: (chunk) => {
          stderr += chunk;
        },
        isTty: false,
        signal: controller.signal
      });
      assert.equal(interruptedCode, EXIT_CODES.INTERRUPTED);
      assert.match(stderr, /interrupted/i);
    } finally {
      await rm(cleanDir, { recursive: true, force: true });
    }
  });
});
