import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseJsTsSource } from "../../../src/infrastructure/parsers/index.js";

void describe("Bounded JS/TS static syntax parser", () => {
  void it("extracts static ESM imports, re-exports, static require, and top-level exports", () => {
    const code = [
      'import { helper } from "./helper.js";',
      'import "./side-effect.js";',
      'export { util } from "./util.js";',
      'export * from "./barrel.js";',
      'const cjs = require("./legacy.cjs");',
      "export function compute(x: number): number { return x + 1; }",
      "export const VERSION = 1;",
      "export interface Config { ok: boolean }",
      "export type Id = string;",
      "export default class App {}"
    ].join("\n");

    const parsed = parseJsTsSource({ filePath: "src/app.ts", content: code });
    assert.equal(parsed.syntaxErrorCount, 0);
    assert.equal(parsed.budgetExceeded, false);
    assert.equal(parsed.dynamicImportCount, 0);
    assert.equal(parsed.dynamicRequireCount, 0);

    assert.deepEqual(
      parsed.imports.map((i) => `${i.kind}:${i.specifier}`),
      [
        "re-export:./barrel.js",
        "static-import:./helper.js",
        "static-require:./legacy.cjs",
        "static-import:./side-effect.js",
        "re-export:./util.js"
      ]
    );

    assert.deepEqual(
      parsed.exports.map((e) => e.name),
      ["*", "Config", "Id", "VERSION", "compute", "default", "util"]
    );
  });

  void it("records dynamic import() and computed require() honestly without guessing specifiers", () => {
    const code = [
      "const name = './dyn.js';",
      "const a = import(name);",
      "const b = require(name);"
    ].join("\n");

    const parsed = parseJsTsSource({ filePath: "src/dynamic.js", content: code });
    assert.equal(parsed.imports.length, 0);
    assert.equal(parsed.dynamicImportCount, 1);
    assert.equal(parsed.dynamicRequireCount, 1);
  });

  void it("handles malformed syntax non-fatally with file warnings", () => {
    const broken = 'import { a } from "./a.js";\nexport function broken( { const ===';
    const parsed = parseJsTsSource({ filePath: "src/broken.ts", content: broken });
    assert.ok(parsed.syntaxErrorCount > 0);
    assert.ok(parsed.warnings.length > 0);
    assert.equal(parsed.imports[0]?.specifier, "./a.js");
  });
});
