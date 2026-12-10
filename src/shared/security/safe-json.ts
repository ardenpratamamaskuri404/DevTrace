import { ValidationError } from "../../domain/errors/devtrace-error.js";
import { stripControlAndAnsi } from "./ansi-sanitizer.js";

export const DEFAULT_MAX_JSON_BYTES = 5 * 1024 * 1024;
export const DEFAULT_MAX_JSON_DEPTH = 32;

const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype"
]);

export interface SafeJsonOptions {
  readonly maxBytes?: number;
  readonly maxDepth?: number;
  readonly sourceLabel?: string;
}

function validateJsonTree(root: unknown, maxDepth: number, label: string): void {
  const stack: Array<{ value: unknown; depth: number }> = [{ value: root, depth: 0 }];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      continue;
    }
    const { value, depth } = current;
    if (depth > maxDepth) {
      throw new ValidationError(
        `${label} exceeds maximum JSON nesting depth (${String(maxDepth)}).`
      );
    }

    if (value === null || typeof value !== "object") {
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        stack.push({ value: item, depth: depth + 1 });
      }
      continue;
    }

    for (const key of Object.getOwnPropertyNames(value)) {
      if (FORBIDDEN_KEYS.has(key)) {
        throw new ValidationError(
          `${label} contains forbidden prototype-pollution key "${key}".`
        );
      }
      const record = value as Record<string, unknown>;
      stack.push({ value: record[key], depth: depth + 1 });
    }
  }
}

/**
 * Parses untrusted JSON with strict byte-size, nesting-depth, and prototype-pollution guards.
 */
export function parseSafeJson(raw: string, options: SafeJsonOptions = {}): unknown {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_JSON_BYTES;
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_JSON_DEPTH;
  const label = stripControlAndAnsi(options.sourceLabel ?? "JSON input", false);

  const byteLength = Buffer.byteLength(raw, "utf8");
  if (byteLength > maxBytes) {
    throw new ValidationError(
      `${label} exceeds maximum allowed size (${String(byteLength)} > ${String(maxBytes)} bytes).`
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    const detail = error instanceof Error ? stripControlAndAnsi(error.message, false) : "Malformed JSON";
    throw new ValidationError(`Invalid JSON in ${label}: ${detail}`);
  }

  validateJsonTree(parsed, maxDepth, label);
  return parsed;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function isForbiddenJsonKey(key: string): boolean {
  return FORBIDDEN_KEYS.has(key);
}
