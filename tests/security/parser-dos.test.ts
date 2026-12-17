import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseJsTsSource } from "../../src/infrastructure/parsers/index.js";

void describe("Parser DoS and adversarial input resilience", () => {
  void it("bounds deeply nested expressions without stack overflow or crash", () => {
    const deepExpr = `${"(".repeat(250)}1${")".repeat(250)};\n`;
    const parsed = parseJsTsSource({
      filePath: "src/deep.js",
      content: deepExpr,
      maxAstDepth: 32
    });

    assert.equal(parsed.budgetExceeded, true);
    assert.ok(parsed.warnings.some((w) => w.includes("AST depth limit")));
  });

  void it("enforces AST node budget on huge minified payloads", () => {
    const huge = Array.from({ length: 500 }, (_, i) => `const v${String(i)} = ${String(i)};`).join(
      " "
    );
    const parsed = parseJsTsSource({
      filePath: "src/minified.js",
      content: huge,
      maxAstNodes: 200
    });

    assert.equal(parsed.budgetExceeded, true);
    assert.ok(parsed.warnings.some((w) => w.includes("AST node budget")));
  });
});
