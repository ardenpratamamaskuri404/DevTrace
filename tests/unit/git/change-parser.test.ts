import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseDiffNameStatusZ,
  parseDiffNumStatBinaryPaths,
  parsePorcelainStatusZ
} from "../../../src/infrastructure/git/index.js";

void describe("NUL-delimited Git status and diff parsers", () => {
  void it("parses git status --porcelain=v1 -z with spaces, Unicode, renames, and untracked", () => {
    const raw = Buffer.from(
      "M  src/staged.ts\0" +
        " M src/work tree.ts\0" +
        "?? src/caf\u00e9.ts\0" +
        "R  src/new name.ts\0src/old name.ts\0",
      "utf8"
    );

    const parsed = parsePorcelainStatusZ(raw);
    assert.equal(parsed.length, 4);

    const byPath = new Map(parsed.map((item) => [item.path, item]));
    assert.equal(byPath.get("src/staged.ts")?.changeSource, "staged");
    assert.equal(byPath.get("src/work tree.ts")?.status, "modified");
    assert.equal(byPath.get("src/caf\u00e9.ts")?.status, "untracked");
    assert.equal(byPath.get("src/new name.ts")?.status, "renamed");
    assert.equal(byPath.get("src/new name.ts")?.oldPath, "src/old name.ts");
  });

  void it("parses git diff --name-status -z including renames, copies, and binary flags", () => {
    const numstat = Buffer.from(
      "4\t2\tsrc/app.ts\0" +
        "-\t-\tassets/logo.png\0" +
        "-\t-\t\0assets/old.bin\0assets/new.bin\0",
      "utf8"
    );
    const binaries = parseDiffNumStatBinaryPaths(numstat);
    assert.equal(binaries.has("assets/logo.png"), true);
    assert.equal(binaries.has("assets/new.bin"), true);
    assert.equal(binaries.has("src/app.ts"), false);

    const nameStatus = Buffer.from(
      "M\0src/app.ts\0" +
        "A\0assets/logo.png\0" +
        "R100\0assets/old.bin\0assets/new.bin\0" +
        "D\0src/removed.ts\0",
      "utf8"
    );

    const changes = parseDiffNameStatusZ(nameStatus, "commit-range", binaries);
    const byPath = new Map(changes.map((c) => [c.path, c]));
    assert.equal(byPath.get("assets/logo.png")?.binary, true);
    assert.equal(byPath.get("assets/new.bin")?.status, "renamed");
    assert.equal(byPath.get("assets/new.bin")?.oldPath, "assets/old.bin");
    assert.equal(byPath.get("assets/new.bin")?.binary, true);
    assert.equal(byPath.get("src/removed.ts")?.status, "deleted");
  });
});
