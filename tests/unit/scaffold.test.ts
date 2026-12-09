import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEVTRACE_TOOL_NAME,
  DEVTRACE_VERSION,
  runScaffoldCli
} from "../../src/cli/index.js";

void describe("CLI scaffold entrypoint", () => {
  void it("exports tool identity metadata", () => {
    assert.equal(DEVTRACE_TOOL_NAME, "DevTrace");
    assert.equal(DEVTRACE_VERSION, "0.1.0");
  });

  void it("prints version and returns exit code 0 for --version", () => {
    let output = "";
    const code = runScaffoldCli(["--version"], {
      writeStdout: (chunk) => {
        output += chunk;
      }
    });
    assert.equal(code, 0);
    assert.equal(output.trim(), "DevTrace 0.1.0");
  });

  void it("prints scaffold status for default invocation", () => {
    let output = "";
    const code = runScaffoldCli([], {
      writeStdout: (chunk) => {
        output += chunk;
      }
    });
    assert.equal(code, 0);
    assert.match(output, /DevTrace 0\.1\.0/);
  });
});
