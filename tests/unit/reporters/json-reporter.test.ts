import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REPORT_SCHEMA_VERSION, type AnalysisResult } from "../../../src/domain/index.js";
import {
  normalizeAnalysisResult,
  serializeAnalysisResultJson
} from "../../../src/infrastructure/reporters/index.js";

function createSampleResult(shuffled: boolean): AnalysisResult {
  const changes = shuffled
    ? [
        { path: "src/z.ts", status: "modified" as const, changeSource: "working-tree" as const, binary: false },
        { path: "src/a.ts", status: "added" as const, changeSource: "working-tree" as const, binary: false }
      ]
    : [
        { path: "src/a.ts", status: "added" as const, changeSource: "working-tree" as const, binary: false },
        { path: "src/z.ts", status: "modified" as const, changeSource: "working-tree" as const, binary: false }
      ];

  const findings = [
    {
      id: "DOCS-001:src/z.ts",
      ruleId: "DOCS-001",
      title: "Docs update suggested",
      description: "Code changed without docs",
      severity: "info" as const,
      confidence: "low" as const,
      impact: "possible" as const,
      paths: shuffled ? ["src/z.ts", "src/a.ts"] : ["src/a.ts", "src/z.ts"],
      evidence: [
        { kind: "changed-file" as const, path: "src/z.ts", detail: "Changed file" }
      ],
      recommendation: "Review README",
      limitations: ["Static heuristic only"]
    },
    {
      id: "API-001:src/a.ts",
      ruleId: "API-001",
      title: "Export removed \x1b[31mghp_1234567890abcdef1234567890abcdef1234\x1b[0m",
      description: "Removed export foo",
      severity: "high" as const,
      confidence: "high" as const,
      impact: "direct" as const,
      paths: ["src/a.ts"],
      evidence: [
        { kind: "export-symbol" as const, path: "src/a.ts", symbol: "foo", detail: "Removed" }
      ],
      recommendation: "Check callers",
      limitations: []
    }
  ];

  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    tool: { name: "DevTrace", version: "0.1.0" },
    analyzers: shuffled
      ? [
          { id: "zeta", version: "1.0.0" },
          { id: "alpha", version: "0.1.0" }
        ]
      : [
          { id: "alpha", version: "0.1.0" },
          { id: "zeta", version: "1.0.0" }
        ],
    project: { root: "/abs/leaked/path", name: "demo\x1b[32m-app", gitRepository: true },
    scope: {
      kind: "working-tree",
      base: "HEAD",
      target: null,
      include: ["src/**/*.ts"],
      exclude: ["dist/**"],
      maxFileSizeBytes: 1048576,
      relationshipDepth: 1
    },
    summary: { changedFiles: 99, findings: 99, skippedFiles: 99 },
    changes,
    findings: shuffled ? findings : [...findings].reverse(),
    skippedFiles: shuffled
      ? [
          { path: "z.bin", reason: "binary" as const },
          { path: ".env", reason: "secret-denylist" as const }
        ]
      : [
          { path: ".env", reason: "secret-denylist" as const },
          { path: "z.bin", reason: "binary" as const }
        ],
    warnings: shuffled ? ["w2", "w1"] : ["w1", "w2"],
    limitations: ["Static analysis only"]
  };
}

void describe("Deterministic JSON reporter", () => {
  void it("produces byte-for-byte identical JSON regardless of input array order", () => {
    const out1 = serializeAnalysisResultJson(createSampleResult(false));
    const out2 = serializeAnalysisResultJson(createSampleResult(true));
    assert.equal(out1, out2);

    const parsed = JSON.parse(out1) as Record<string, unknown>;
    assert.deepEqual(Object.keys(parsed), [
      "schemaVersion",
      "tool",
      "analyzers",
      "project",
      "scope",
      "summary",
      "changes",
      "findings",
      "skippedFiles",
      "warnings",
      "limitations"
    ]);
  });

  void it("normalizes project root, recomputes summary, strips ANSI, and redacts secrets", () => {
    const normalized = normalizeAnalysisResult(createSampleResult(true));
    assert.equal(normalized.project.root, ".");
    assert.equal(normalized.project.name, "demo-app");
    assert.deepEqual(normalized.summary, {
      changedFiles: 2,
      findings: 2,
      skippedFiles: 2
    });
    const first = normalized.findings[0];
    assert.ok(first !== undefined);
    assert.equal(first.ruleId, "API-001");
    assert.equal(first.title.includes("ghp_"), false);
    assert.equal(first.title.includes("\x1b["), false);
    assert.equal(first.title.includes("[REDACTED]"), true);
  });
});
