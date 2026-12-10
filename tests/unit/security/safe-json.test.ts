import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "../../../src/domain/index.js";
import {
  isForbiddenJsonKey,
  isPlainObject,
  parseSafeJson
} from "../../../src/shared/security/index.js";

void describe("Prototype-pollution-safe bounded JSON parser", () => {
  void it("parses valid plain JSON objects safely", () => {
    const parsed = parseSafeJson('{"version":1,"include":["src/**/*.ts"]}');
    assert.equal(isPlainObject(parsed), true);
    assert.deepEqual(parsed, { version: 1, include: ["src/**/*.ts"] });
  });

  void it("rejects __proto__, constructor, and prototype keys at any nesting level", () => {
    const payloads = [
      '{"__proto__":{"polluted":true}}',
      '{"nested":[{"constructor":{"prototype":{"admin":true}}}]}',
      '{"safe":{"prototype":"bad"}}'
    ];

    for (const payload of payloads) {
      assert.throws(() => parseSafeJson(payload), ValidationError);
    }
    assert.equal(isForbiddenJsonKey("__proto__"), true);
    assert.equal(isForbiddenJsonKey("version"), false);
  });

  void it("rejects oversized and overly deeply nested JSON inputs", () => {
    assert.throws(
      () => parseSafeJson('{"a":123}', { maxBytes: 4, sourceLabel: "config" }),
      ValidationError
    );

    const deepJson = `${"[".repeat(12)}1${"]".repeat(12)}`;
    assert.throws(
      () => parseSafeJson(deepJson, { maxDepth: 8, sourceLabel: "report input" }),
      ValidationError
    );
  });

  void it("strips ANSI control chars from malformed JSON error messages", () => {
    assert.throws(() => parseSafeJson("{bad\x1b[31mjson"), (err: unknown) => {
      assert.equal(err instanceof ValidationError, true);
      if (err instanceof ValidationError) {
        assert.equal(err.message.includes("\x1b"), false);
      }
      return true;
    });
  });
});
