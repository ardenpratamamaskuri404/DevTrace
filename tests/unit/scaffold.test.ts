import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEVTRACE_TOOL_NAME,
  DEVTRACE_VERSION,
  runCli
} from "../../src/cli/index.js";

void describe("CLI entrypoint metadata", () => {
  void it("exports tool identity metadata", () => {
    assert.equal(DEVTRACE_TOOL_NAME, "DevTrace");
    assert.equal(DEVTRACE_VERSION, "0.1.0");
  });

  void it("prints version and returns exit code 0 for --version", async () => {
    let stdout = "";
    let stderr = "";
    const code = await runCli(["--version"], {
      writeStdout: (chunk) => {
        stdout += chunk;
      },
      writeStderr: (chunk) => {
        stderr += chunk;
      },
      isTty: false
    });
    assert.equal(code, 0);
    assert.equal(stdout.trim(), "DevTrace 0.1.0");
    assert.equal(stderr, "");
  });
});
