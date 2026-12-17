import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REPORT_SCHEMA_VERSION, type AnalysisResult } from "../../../src/domain/index.js";
import { renderMarkdownReport } from "../../../src/infrastructure/reporters/index.js";

function createMaliciousResult(): AnalysisResult {
  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    tool: { name: "DevTrace", version: "0.1.0" },
    analyzers: [{ id: "typescript-javascript", version: "0.1.0" }],
    project: {
      root: ".",
      name: "<script>alert(1)</script> [evil](javascript:alert(2))",
      gitRepository: true
    },
    scope: {
      kind: "commit-range",
      base: "main",
      target: "feat/x",
      include: ["src/**/*.ts"],
      exclude: ["dist/**"],
      maxFileSizeBytes: 1048576,
      relationshipDepth: 1
    },
    summary: { changedFiles: 1, findings: 2, skippedFiles: 1 },
    changes: [
      {
        path: "src/auth.ts",
        status: "modified",
        changeSource: "commit-range",
        binary: false
      }
    ],
    findings: [
      {
        id: "DOCS-001:src/auth.ts",
        ruleId: "DOCS-001",
        title: "Docs follow-up",
        description: "Source changed without README update",
        severity: "info",
        confidence: "low",
        impact: "possible",
        paths: ["src/auth.ts"],
        evidence: [
          { kind: "changed-file", path: "src/auth.ts", detail: "Changed file" }
        ],
        recommendation: "Review docs",
        limitations: []
      },
      {
        id: "API-001:src/auth.ts",
        ruleId: "API-001",
        title: "Removed export \x1b[31mghp_1234567890abcdef1234567890abcdef1234\x1b[0m",
        description: "Removed <img src=x onerror=alert(1)> export",
        severity: "high",
        confidence: "high",
        impact: "direct",
        paths: ["src/auth.ts"],
        evidence: [
          {
            kind: "export-symbol",
            path: "src/auth.ts",
            line: 10,
            symbol: "login`hack`",
            detail: "Removed from https://admin:supersecret@example.com/repo"
          }
        ],
        recommendation: "Audit callers before merging",
        limitations: ["Static export check only"]
      }
    ],
    skippedFiles: [{ path: ".env", reason: "secret-denylist" }],
    warnings: ["Skipped 1 secret file"],
    limitations: ["Static analysis only"]
  };
}

void describe("Sanitized Markdown reporter", () => {
  void it("renders all 10 required sections in fixed order", () => {
    const md = renderMarkdownReport(createMaliciousResult(), {
      title: "Custom Review <img src=x onerror=alert(9)>"
    });

    const expectedHeadings = [
      "# Custom Review",
      "## 1. Project & Scope",
      "## 2. Executive Summary",
      "## 3. Changed Files",
      "## 4. Findings by Severity",
      "## 5. Evidence & Affected Paths",
      "## 6. Recommended Review Actions",
      "## 7. Skipped Files & Warnings",
      "## 8. Analysis Limitations",
      "## 9. Tool & Analyzer Versions"
    ];

    let prevIndex = -1;
    for (const heading of expectedHeadings) {
      const idx = md.indexOf(heading);
      assert.ok(idx > prevIndex, `Expected heading "${heading}" after index ${String(prevIndex)}`);
      prevIndex = idx;
    }

    const highIdx = md.indexOf("### HIGH (1)");
    const infoIdx = md.indexOf("### INFO (1)");
    assert.ok(highIdx > 0 && infoIdx > highIdx);
  });

  void it("escapes HTML/Markdown payloads, strips ANSI escapes, and redacts secrets", () => {
    const md = renderMarkdownReport(createMaliciousResult(), {
      title: "<script>evil()</script> Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123def456"
    });

    assert.equal(/(?<!\\)<(?:script|img)/i.test(md), false);
    assert.equal(md.includes("\\<script\\>"), true);
    assert.equal(md.includes("\\<img "), true);
    assert.equal(md.includes("[evil](javascript:"), false);
    assert.equal(md.includes("\x1b["), false);
    assert.equal(md.includes("ghp_1234567890"), false);
    assert.equal(md.includes("supersecret"), false);
    assert.equal(md.includes("eyJhbGciOiJIUzI1NiJ9"), false);
    assert.equal(md.includes("\\[REDACTED\\]"), true);
    assert.equal(md.includes("`` login`hack` ``"), true);
  });
});
