import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compareCodeUnits,
  meetsSeverityThreshold,
  sortChanges,
  sortEvidence,
  sortFindings,
  sortSkippedFiles,
  type ChangedFile,
  type Evidence,
  type Finding,
  type SkippedFile
} from "../../../src/domain/index.js";

void describe("Domain deterministic sorting and threshold checks", () => {
  void it("sorts strings deterministically by code unit", () => {
    const input = ["src/z.ts", "src/A.ts", "src/a.ts"];
    const sorted = [...input].sort(compareCodeUnits);
    assert.deepEqual(sorted, ["src/A.ts", "src/a.ts", "src/z.ts"]);
  });

  void it("evaluates --fail-on severity thresholds accurately", () => {
    assert.equal(meetsSeverityThreshold("info", "low"), false);
    assert.equal(meetsSeverityThreshold("low", "low"), true);
    assert.equal(meetsSeverityThreshold("medium", "low"), true);
    assert.equal(meetsSeverityThreshold("medium", "high"), false);
    assert.equal(meetsSeverityThreshold("high", "high"), true);
  });

  void it("sorts findings by severity, ruleId, primary path, and id without mutating input", () => {
    const evB: Evidence = { kind: "import-edge", path: "src/b.ts", line: 12, detail: "imports a" };
    const evA: Evidence = { kind: "import-edge", path: "src/a.ts", line: 2, detail: "imports c" };
    const findings: readonly Finding[] = [
      {
        id: "2",
        ruleId: "CHANGE-001",
        title: "Changed",
        description: "desc",
        severity: "info",
        confidence: "high",
        impact: "unknown",
        paths: ["src/z.ts", "src/a.ts"],
        evidence: [evB, evA],
        recommendation: "review",
        limitations: []
      },
      {
        id: "1",
        ruleId: "IMPACT-001",
        title: "Impact",
        description: "desc",
        severity: "high",
        confidence: "high",
        impact: "direct",
        paths: ["src/c.ts"],
        evidence: [evA],
        recommendation: "review",
        limitations: []
      }
    ];

    const sorted = sortFindings(findings);
    const first = sorted[0];
    const second = sorted[1];
    assert.ok(first !== undefined && second !== undefined);
    assert.equal(first.ruleId, "IMPACT-001");
    assert.equal(second.ruleId, "CHANGE-001");
    assert.deepEqual(second.paths, ["src/a.ts", "src/z.ts"]);
    assert.equal(second.evidence[0]?.path, "src/a.ts");
    assert.deepEqual(findings[0]?.paths, ["src/z.ts", "src/a.ts"]);
  });

  void it("sorts evidence, changes, and skipped files consistently", () => {
    const changes: readonly ChangedFile[] = [
      { path: "src/b.ts", status: "modified", changeSource: "working-tree", binary: false },
      { path: "src/a.ts", status: "added", changeSource: "working-tree", binary: false }
    ];
    const skipped: readonly SkippedFile[] = [
      { path: ".env", reason: "secret-denylist" },
      { path: ".env.local", reason: "secret-denylist" }
    ];

    assert.deepEqual(sortEvidence([]), []);
    assert.equal(sortChanges(changes)[0]?.path, "src/a.ts");
    assert.equal(sortSkippedFiles(skipped)[0]?.path, ".env");
  });
});
