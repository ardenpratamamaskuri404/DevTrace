import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  evaluateRules,
  type AnalysisRule,
  type RuleContext
} from "../../../src/domain/index.js";

void describe("MVP deterministic rule engine", () => {
  void it("emits CHANGE-001, IMPACT-001, CONFIG-001, API-001, and DOCS-001 with evidence", () => {
    const context: RuleContext = {
      changes: [
        { path: "package.json", status: "modified", changeSource: "working-tree", binary: false },
        { path: "src/core.ts", status: "modified", changeSource: "working-tree", binary: false }
      ],
      reverseImportersByTarget: new Map([
        [
          "src/core.ts",
          [
            {
              importer: "src/service.ts",
              via: "src/core.ts",
              depth: 1,
              specifier: "./core.js",
              line: 1,
              column: 1
            },
            {
              importer: "src/app.ts",
              via: "src/service.ts",
              depth: 2,
              specifier: "./service.js",
              line: 2,
              column: 1
            }
          ]
        ]
      ]),
      exportDiffs: [
        { path: "src/core.ts", addedExports: ["newFn"], removedExports: ["oldFn"] }
      ],
      relationshipDepth: 2
    };

    const findings = evaluateRules(context);
    const ruleIds = new Set(findings.map((f) => f.ruleId));

    assert.equal(ruleIds.has("CHANGE-001"), true);
    assert.equal(ruleIds.has("IMPACT-001"), true);
    assert.equal(ruleIds.has("CONFIG-001"), true);
    assert.equal(ruleIds.has("API-001"), true);
    assert.equal(ruleIds.has("DOCS-001"), true);

    const apiFinding = findings.find((f) => f.ruleId === "API-001");
    assert.ok(apiFinding !== undefined);
    assert.equal(apiFinding.severity, "high");
    assert.equal(apiFinding.evidence.length, 2);

    const directImpact = findings.find((f) => f.id === "IMPACT-001:direct:src/core.ts");
    assert.ok(directImpact !== undefined);
    assert.equal(directImpact.impact, "direct");
    assert.equal(directImpact.confidence, "high");

    const indirectImpact = findings.find((f) => f.id === "IMPACT-001:indirect:src/core.ts");
    assert.ok(indirectImpact !== undefined);
    assert.equal(indirectImpact.impact, "indirect");
    assert.equal(indirectImpact.severity, "low");

    for (const finding of findings) {
      assert.ok(finding.evidence.length > 0);
      assert.ok(finding.limitations.length > 0);
    }
  });

  void it("suppresses DOCS-001 when README or docs are updated in the same changeset", () => {
    const context: RuleContext = {
      changes: [
        { path: "README.md", status: "modified", changeSource: "working-tree", binary: false },
        { path: "src/core.ts", status: "modified", changeSource: "working-tree", binary: false }
      ],
      reverseImportersByTarget: new Map(),
      exportDiffs: [],
      relationshipDepth: 1
    };

    const findings = evaluateRules(context);
    assert.equal(findings.some((f) => f.ruleId === "DOCS-001"), false);
  });

  void it("suppresses any finding produced without concrete evidence", () => {
    const badRule: AnalysisRule = {
      id: "EMPTY-001",
      evaluate: () => [
        {
          id: "EMPTY-001:x",
          ruleId: "EMPTY-001",
          title: "No evidence",
          description: "Should be dropped",
          severity: "high",
          confidence: "low",
          impact: "unknown",
          paths: ["src/a.ts"],
          evidence: [],
          recommendation: "none",
          limitations: []
        }
      ]
    };

    const findings = evaluateRules(
      {
        changes: [],
        reverseImportersByTarget: new Map(),
        exportDiffs: [],
        relationshipDepth: 1
      },
      [badRule]
    );
    assert.equal(findings.length, 0);
  });
});
