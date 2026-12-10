import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  escapeMarkdownText,
  parseSafeJson,
  redactSecrets,
  stripControlAndAnsi
} from "../../src/shared/security/index.js";

void describe("Adversarial sanitization and ReDoS resilience", () => {
  void it("handles deeply nested JSON without call-stack overflow", () => {
    const depth = 500;
    const hugeNested = `${'{"a":'.repeat(depth)}1${"}".repeat(depth)}`;
    assert.throws(() => parseSafeJson(hugeNested, { maxDepth: 32 }));
  });

  void it("sanitizes combined ANSI, secret, and Markdown injection payloads", () => {
    const hostile =
      "\x1b[2J\x1b[H[Click](javascript:alert(1)) token=ghp_1234567890abcdef1234567890abcdef";
    const md = escapeMarkdownText(hostile);
    assert.equal(md.includes("\x1b"), false);
    assert.equal(md.includes("1234567890abcdef"), false);
    assert.equal(md.includes("[Click]("), false);
  });

  void it("processes large repetitive inputs in bounded linear time (no ReDoS)", () => {
    const start = performance.now();
    const repetitive = `${"a=".repeat(10000)}\x1b[${"0;".repeat(2000)}`;
    const redacted = redactSecrets(repetitive);
    const stripped = stripControlAndAnsi(redacted);
    const elapsedMs = performance.now() - start;

    assert.ok(stripped.length > 0);
    assert.ok(elapsedMs < 500, `Expected linear runtime < 500ms, took ${String(elapsedMs)}ms`);
  });
});
