import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveModuleSpecifier } from "../../../src/analyzers/index.js";

void describe("Conservative JS/TS module resolver", () => {
  const known = new Set([
    "src/index.ts",
    "src/utils/math.ts",
    "src/components/index.tsx",
    "src/legacy/helper.cjs"
  ]);

  void it("resolves relative imports including NodeNext .js -> .ts remapping and index barrels", () => {
    const direct = resolveModuleSpecifier("src/index.ts", "./utils/math", known);
    assert.equal(direct.kind, "relative");
    assert.equal(direct.resolvedPath, "src/utils/math.ts");

    const remapped = resolveModuleSpecifier("src/index.ts", "./utils/math.js", known);
    assert.equal(remapped.kind, "relative");
    assert.equal(remapped.resolvedPath, "src/utils/math.ts");

    const barrel = resolveModuleSpecifier("src/index.ts", "./components", known);
    assert.equal(barrel.kind, "relative");
    assert.equal(barrel.resolvedPath, "src/components/index.tsx");
  });

  void it("classifies Node builtins and bare package imports without scanning node_modules", () => {
    const builtin = resolveModuleSpecifier("src/index.ts", "node:fs/promises", known);
    assert.equal(builtin.kind, "builtin");
    assert.equal(builtin.resolvedPath, null);

    const pkg = resolveModuleSpecifier("src/index.ts", "typescript", known);
    assert.equal(pkg.kind, "package");
    assert.equal(pkg.resolvedPath, null);
  });

  void it("blocks root-escaping relative paths and marks missing targets unresolved", () => {
    const escape = resolveModuleSpecifier("src/index.ts", "../../outside.ts", known);
    assert.equal(escape.kind, "unresolved");
    assert.equal(escape.resolvedPath, null);

    const missing = resolveModuleSpecifier("src/index.ts", "./does-not-exist", known);
    assert.equal(missing.kind, "unresolved");
    assert.equal(missing.resolvedPath, null);
  });
});
