import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  escapeMarkdownCodeSpan,
  escapeMarkdownText,
  sanitizeSingleLineText,
  sanitizeTerminalText,
  sanitizeUrlDisplay,
  stripControlAndAnsi
} from "../../../src/shared/security/index.js";

void describe("ANSI and Markdown sanitizers", () => {
  void it("strips CSI, OSC, and control bytes from terminal text", () => {
    const raw = "\x1b[31mFAKE_OK\x1b[0m\x1b]8;;https://evil.test\x07link\x1b]8;;\x07\x00\nline2";
    assert.equal(sanitizeTerminalText(raw), "FAKE_OKlink\nline2");
    assert.equal(sanitizeSingleLineText(raw), "FAKE_OKlink line2");
  });

  void it("normalizes newlines cleanly when preserveNewlines is true or false", () => {
    assert.equal(stripControlAndAnsi("a\r\nb\rc", true), "a\nb\nc");
    assert.equal(stripControlAndAnsi("a\r\nb\tc", false), "a b c");
  });

  void it("escapes Markdown link, heading, and HTML characters", () => {
    const payload = "[click](https://evil.test) <script>alert(1)</script> # H1";
    const escaped = escapeMarkdownText(payload);
    assert.equal(escaped.includes("<script>"), false);
    assert.equal(escaped.includes("[click]("), false);
    assert.match(escaped, /\\\[click\\\]/);
    assert.match(escaped, /\\<script\\>/);
  });

  void it("safely fences inline code spans containing backticks", () => {
    assert.equal(escapeMarkdownCodeSpan("src/a`b.ts"), "``src/a`b.ts``");
    assert.equal(escapeMarkdownCodeSpan("`leading`"), "`` `leading` ``");
  });

  void it("blocks dangerous URI schemes and redacts URL credentials", () => {
    assert.equal(sanitizeUrlDisplay("javascript:alert(1)"), "[BLOCKED_URI_SCHEME]");
    assert.equal(sanitizeUrlDisplay("  java\tscript:alert(1)"), "[BLOCKED_URI_SCHEME]");
    assert.equal(sanitizeUrlDisplay("data:text/html,<script>"), "[BLOCKED_URI_SCHEME]");
    assert.equal(
      sanitizeUrlDisplay("https://alice:s3cr3t@github.com/org/repo.git"),
      "https://[REDACTED]@github.com/org/repo.git"
    );
  });
});
