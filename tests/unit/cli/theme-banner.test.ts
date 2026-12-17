import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderBrandBanner } from "../../../src/cli/formatters/banner.js";
import {
  applyBrandGradient,
  detectColorLevel,
  formatSeverityBadge
} from "../../../src/cli/formatters/theme.js";
import { createSafeLogger } from "../../../src/shared/logging/index.js";

void describe("Branded terminal theme, banner, and safe logger", () => {
  void it("disables colors on --no-color, NO_COLOR env, TERM=dumb, or non-TTY", () => {
    assert.equal(detectColorLevel({ noColorFlag: true, isTty: true, env: { COLORTERM: "truecolor" } }), "none");
    assert.equal(detectColorLevel({ isTty: true, env: { NO_COLOR: "1", COLORTERM: "truecolor" } }), "none");
    assert.equal(detectColorLevel({ isTty: false, env: { COLORTERM: "truecolor" } }), "none");
    assert.equal(detectColorLevel({ isTty: true, env: { TERM: "dumb" } }), "none");
    assert.equal(detectColorLevel({ isTty: true, env: { COLORTERM: "truecolor" } }), "truecolor");
    assert.equal(detectColorLevel({ isTty: true, env: {} }), "16");
  });

  void it("renders DevTrace logo banner cleanly in plain and truecolor modes", () => {
    const plain = renderBrandBanner("0.1.0", "none");
    assert.equal(plain.includes("\x1b["), false);
    assert.match(plain, /DevTrace v0\.1\.0/);
    assert.match(plain, /Understand Changes\. Predict Impact\./);
    assert.match(plain, /<>\)/);

    const colored = renderBrandBanner("0.1.0", "truecolor");
    assert.equal(colored.includes("\x1b["), true);
    assert.equal(applyBrandGradient("Trace", "truecolor").includes("38;2;"), true);
  });

  void it("pairs every severity badge with an explicit accessible text label", () => {
    assert.equal(formatSeverityBadge("high", "none"), "[HIGH]");
    assert.equal(formatSeverityBadge("medium", "none"), "[MEDIUM]");
    assert.equal(formatSeverityBadge("low", "none"), "[LOW]");
    assert.equal(formatSeverityBadge("info", "none"), "[INFO]");
    assert.match(formatSeverityBadge("high", "truecolor"), /\[HIGH\]/);
  });

  void it("redacts secrets and strips ANSI escapes in safe logger output", () => {
    let stderr = "";
    const logger = createSafeLogger({
      quiet: false,
      verbose: true,
      writeStderr: (chunk) => {
        stderr += chunk;
      }
    });

    logger.error("\x1b[31mLeak https://user:pass123@example.com\x1b[0m");
    logger.debug("token=ghp_1234567890abcdef1234567890abcdef");

    assert.equal(stderr.includes("\x1b"), false);
    assert.equal(stderr.includes("pass123"), false);
    assert.equal(stderr.includes("1234567890abcdef"), false);
    assert.match(stderr, /\[REDACTED\]/);
  });
});
