import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hasWindowsReservedDeviceName,
  isInsideGitDirectory,
  isPathWithinRoot,
  normalizePosixPath
} from "../../../src/shared/paths/index.js";

void describe("Cross-platform path normalization and guards", () => {
  void it("normalizes backslashes, redundant slashes, and leading ./", () => {
    assert.equal(normalizePosixPath(".\\src\\cli\\index.ts"), "src/cli/index.ts");
    assert.equal(normalizePosixPath("src//utils///math.ts/"), "src/utils/math.ts");
    assert.equal(normalizePosixPath("/"), "/");
  });

  void it("detects Windows reserved device names across all segments", () => {
    assert.equal(hasWindowsReservedDeviceName("CON"), true);
    assert.equal(hasWindowsReservedDeviceName("src/nul.ts"), true);
    assert.equal(hasWindowsReservedDeviceName("src/LPT1/index.js"), true);
    assert.equal(hasWindowsReservedDeviceName("COM9."), true);
    assert.equal(hasWindowsReservedDeviceName("src/config.ts"), false);
    assert.equal(hasWindowsReservedDeviceName("src/console.ts"), false);
  });

  void it("enforces strict directory prefix boundaries on POSIX and Windows", () => {
    assert.equal(isPathWithinRoot("/repo", "/repo/src/a.ts", { platform: "linux" }), true);
    assert.equal(isPathWithinRoot("/repo", "/repo-other/a.ts", { platform: "linux" }), false);
    assert.equal(isPathWithinRoot("/repo", "/repo", { platform: "linux" }), false);
    assert.equal(
      isPathWithinRoot("/repo", "/repo", { platform: "linux", allowEqual: true }),
      true
    );
    assert.equal(
      isPathWithinRoot("C:\\Work\\Repo", "c:\\work\\repo\\src\\a.ts", { platform: "win32" }),
      true
    );
    assert.equal(
      isPathWithinRoot("C:\\Work\\Repo", "C:\\Work\\Repo2\\a.ts", { platform: "win32" }),
      false
    );
  });

  void it("detects .git directory paths reliably", () => {
    assert.equal(isInsideGitDirectory(".git"), true);
    assert.equal(isInsideGitDirectory(".git/hooks/pre-commit"), true);
    assert.equal(isInsideGitDirectory("sub/.GIT/config"), true);
    assert.equal(isInsideGitDirectory(".gitignore"), false);
    assert.equal(isInsideGitDirectory("src/git-adapter.ts"), false);
  });
});
