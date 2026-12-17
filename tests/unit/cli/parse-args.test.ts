import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "../../../src/domain/index.js";
import { parseCliArgs, validateGitRefInput } from "../../../src/cli/commands/parse-args.js";

void describe("CLI argument parser and security validation", () => {
  void it("parses analyze options including repeatable include/exclude and fail-on", () => {
    const parsed = parseCliArgs([
      "analyze",
      "./repo",
      "--base",
      "main",
      "--include",
      "src/**/*.ts",
      "--include",
      "lib/**/*.ts",
      "--exclude",
      "dist/**",
      "--format",
      "markdown",
      "--max-file-size",
      "2048",
      "--max-depth",
      "2",
      "--fail-on",
      "high",
      "--force"
    ]);

    assert.equal(parsed.command, "analyze");
    assert.equal(parsed.targetPath, "./repo");
    assert.equal(parsed.base, "main");
    assert.deepEqual(parsed.include, ["src/**/*.ts", "lib/**/*.ts"]);
    assert.deepEqual(parsed.exclude, ["dist/**"]);
    assert.equal(parsed.format, "markdown");
    assert.equal(parsed.maxFileSizeBytes, 2048);
    assert.equal(parsed.maxDepth, 2);
    assert.equal(parsed.failOn, "high");
    assert.equal(parsed.global.force, true);
  });

  void it("maps --json alias and rejects conflicting --format", () => {
    const ok = parseCliArgs(["analyze", ".", "--json"]);
    assert.equal(ok.format, "json");

    assert.throws(
      () => parseCliArgs(["analyze", ".", "--json", "--format", "markdown"]),
      ValidationError
    );
  });

  void it("enforces mutually exclusive compare flags and report flag rules", () => {
    assert.throws(
      () => parseCliArgs(["compare", "--target", "main", "--working-tree"]),
      ValidationError
    );
    assert.throws(
      () => parseCliArgs(["compare", "--staged", "--working-tree"]),
      ValidationError
    );
    assert.throws(
      () => parseCliArgs(["report", "--input", "a.json", "--base", "main"]),
      ValidationError
    );
    assert.throws(
      () => parseCliArgs(["report", "--format", "terminal"]),
      ValidationError
    );
  });

  void it("blocks Git option injection via leading dashes in refs", () => {
    assert.throws(
      () => parseCliArgs(["compare", "--base", "--upload-pack=evil"]),
      ValidationError
    );
    assert.throws(() => validateGitRefInput("-n", "--target"), ValidationError);
    assert.equal(validateGitRefInput("feature/my-branch_1", "--target"), "feature/my-branch_1");
  });

  void it("rejects unknown commands, unknown options, and over-ceiling numeric flags", () => {
    assert.throws(() => parseCliArgs(["deploy"]), ValidationError);
    assert.throws(() => parseCliArgs(["analyze", "--unknown-flag"]), ValidationError);
    assert.throws(
      () => parseCliArgs(["analyze", "--max-file-size", "999999999"]),
      ValidationError
    );
    assert.throws(() => parseCliArgs(["analyze", "--max-depth", "10"]), ValidationError);
  });
});
