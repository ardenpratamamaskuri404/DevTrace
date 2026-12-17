import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "../../../src/domain/index.js";
import {
  DEFAULT_CONFIG,
  HARD_MAX_FILE_SIZE_BYTES,
  HARD_MAX_RELATIONSHIP_DEPTH,
  parseAndValidateConfigJson,
  resolveConfigPrecedence
} from "../../../src/shared/config/index.js";

void describe("Config schema validator and precedence", () => {
  void it("parses valid version 1 configuration JSON", () => {
    const raw = JSON.stringify({
      version: 1,
      include: ["src/**/*.ts"],
      exclude: ["dist/**"],
      maxFileSizeBytes: 524288,
      analysis: { languages: ["typescript"], relationshipDepth: 2 },
      report: { format: "markdown" }
    });

    const parsed = parseAndValidateConfigJson(raw);
    assert.equal(parsed.version, 1);
    assert.equal(parsed.maxFileSizeBytes, 524288);
    assert.equal(parsed.analysis?.relationshipDepth, 2);
    assert.equal(parsed.report?.format, "markdown");
  });

  void it("rejects unknown keys and unsupported schema versions", () => {
    assert.throws(
      () => parseAndValidateConfigJson('{"version":1,"executeHooks":true}'),
      ValidationError
    );
    assert.throws(
      () => parseAndValidateConfigJson('{"version":1,"analysis":{"deepScan":true}}'),
      ValidationError
    );
    assert.throws(
      () => parseAndValidateConfigJson('{"version":2}'),
      ValidationError
    );
  });

  void it("enforces hard security ceilings on maxFileSizeBytes and relationshipDepth", () => {
    assert.throws(
      () =>
        parseAndValidateConfigJson(
          JSON.stringify({ version: 1, maxFileSizeBytes: HARD_MAX_FILE_SIZE_BYTES + 1 })
        ),
      ValidationError
    );
    assert.throws(
      () =>
        parseAndValidateConfigJson(
          JSON.stringify({
            version: 1,
            analysis: { relationshipDepth: HARD_MAX_RELATIONSHIP_DEPTH + 1 }
          })
        ),
      ValidationError
    );
    assert.throws(
      () =>
        resolveConfigPrecedence({
          cliOverrides: { maxFileSizeBytes: HARD_MAX_FILE_SIZE_BYTES + 100 }
        }),
      ValidationError
    );
  });

  void it("applies precedence: CLI > --config > root config > defaults", () => {
    const effective = resolveConfigPrecedence({
      rootConfig: {
        version: 1,
        maxFileSizeBytes: 200_000,
        report: { format: "markdown" }
      },
      explicitConfig: {
        version: 1,
        maxFileSizeBytes: 300_000,
        analysis: { relationshipDepth: 2 }
      },
      cliOverrides: {
        format: "json"
      }
    });

    assert.equal(effective.maxFileSizeBytes, 300_000);
    assert.equal(effective.analysis.relationshipDepth, 2);
    assert.equal(effective.report.format, "json");
    assert.deepEqual(effective.include, DEFAULT_CONFIG.include);
  });
});
