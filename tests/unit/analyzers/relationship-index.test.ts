import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildRelationshipIndex,
  findReverseImporters
} from "../../../src/analyzers/index.js";
import { parseJsTsSource } from "../../../src/infrastructure/parsers/index.js";

void describe("Module relationship index and reverse-importer BFS", () => {
  void it("finds direct (depth 1) and indirect (depth 2) reverse importers deterministically", () => {
    const modules = [
      parseJsTsSource({ filePath: "src/core.ts", content: "export const base = 1;\n" }),
      parseJsTsSource({
        filePath: "src/service.ts",
        content: 'import { base } from "./core.js";\nexport const svc = base;\n'
      }),
      parseJsTsSource({
        filePath: "src/app.ts",
        content: 'import { svc } from "./service.js";\nimport "./missing.js";\nconsole.log(svc);\n'
      })
    ];

    const index = buildRelationshipIndex(modules);
    assert.equal(index.relationships.length, 2);
    assert.equal(index.unresolvedImports.length, 1);
    assert.equal(index.unresolvedImports[0]?.specifier, "./missing.js");

    const direct = findReverseImporters(index, "src/core.ts", 1);
    assert.deepEqual(
      direct.map((m) => `${String(m.depth)}:${m.importer}`),
      ["1:src/service.ts"]
    );

    const multi = findReverseImporters(index, "src/core.ts", 2);
    assert.deepEqual(
      multi.map((m) => `${String(m.depth)}:${m.importer}`),
      ["1:src/service.ts", "2:src/app.ts"]
    );
  });

  void it("handles circular import graphs safely without infinite loops", () => {
    const modules = [
      parseJsTsSource({ filePath: "src/a.ts", content: 'import "./b.js";\n' }),
      parseJsTsSource({ filePath: "src/b.ts", content: 'import "./a.js";\n' })
    ];

    const index = buildRelationshipIndex(modules);
    const reverse = findReverseImporters(index, "src/a.ts", 3);
    assert.deepEqual(
      reverse.map((m) => m.importer),
      ["src/b.ts"]
    );
  });
});
