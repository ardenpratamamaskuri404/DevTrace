import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchesAnyGlob, matchGlobPattern } from "../../../src/shared/paths/index.js";

void describe("ReDoS-safe iterative glob matcher", () => {
  void it("matches **, *, ?, and {ext} brace patterns accurately", () => {
    assert.equal(matchGlobPattern("src/a/b.ts", "**/*.{js,ts,tsx}"), true);
    assert.equal(matchGlobPattern("index.ts", "**/*.{js,ts,tsx}"), true);
    assert.equal(matchGlobPattern("src/a/b.md", "**/*.{js,ts,tsx}"), false);
    assert.equal(matchGlobPattern("node_modules/pkg/index.js", "node_modules/**"), true);
    assert.equal(matchGlobPattern("src/file1.ts", "src/file?.ts"), true);
    assert.equal(matchesAnyGlob("dist/out.js", ["node_modules/**", "dist/**"]), true);
  });

  void it("evaluates pathological wildcard inputs in linear/polynomial time (no ReDoS)", () => {
    const start = performance.now();
    const longPath = `${"a/".repeat(40)}${"b".repeat(80)}.ts`;
    const evilPattern = "**/**/**/**/**/**/**/*a*b*c*d*e*f*g*z";
    const matched = matchGlobPattern(longPath, evilPattern);
    const elapsedMs = performance.now() - start;

    assert.equal(matched, false);
    assert.ok(elapsedMs < 200, `Glob matching took too long: ${String(elapsedMs)}ms`);
  });
});
