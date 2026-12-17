import {
  ValidationError,
  type FailOnThreshold
} from "../../domain/index.js";
import { stripControlAndAnsi } from "../../shared/security/index.js";

export type CliCommandName = "analyze" | "compare" | "report";

const VALID_COMMANDS = new Set<string>(["analyze", "compare", "report"]);
const VALID_FAIL_ON = new Set<string>(["low", "medium", "high"]);
const UNSAFE_REF_META_RE = /[\s~^:?*[\]\\]|\.\.|@\{/;

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function isValidCommandName(token: string): token is CliCommandName {
  return VALID_COMMANDS.has(token);
}

export function requireNextValue(
  argv: readonly string[],
  index: number,
  flag: string
): string {
  const next = argv[index + 1];
  if (next === undefined || next.length === 0) {
    throw new ValidationError(`Option "${flag}" requires a value.`);
  }
  return next;
}

export function validateGitRefInput(ref: string, flagName: string): string {
  const trimmed = ref.trim();
  if (trimmed.length === 0) {
    throw new ValidationError(`Option "${flagName}" must not be empty.`);
  }
  if (trimmed.startsWith("-")) {
    throw new ValidationError(
      `Option "${flagName}" cannot start with "-" (blocked to prevent Git option injection).`
    );
  }
  if (hasControlCharacter(trimmed) || UNSAFE_REF_META_RE.test(trimmed)) {
    throw new ValidationError(
      `Option "${flagName}" contains invalid Git reference characters.`
    );
  }
  return trimmed;
}

export function parseStrictInteger(raw: string, flagName: string): number {
  if (!/^\d+$/.test(raw)) {
    throw new ValidationError(`Option "${flagName}" must be a non-negative integer.`);
  }
  return Number.parseInt(raw, 10);
}

export function validateFailOnOption(raw: string): FailOnThreshold {
  if (!VALID_FAIL_ON.has(raw)) {
    throw new ValidationError('Option "--fail-on" must be "low", "medium", or "high".');
  }
  return raw as FailOnThreshold;
}

export function assertCommandSupports(
  command: CliCommandName | null,
  allowed: readonly CliCommandName[],
  flag: string
): void {
  if (command === null || !allowed.includes(command)) {
    throw new ValidationError(`Option "${flag}" is not valid for this command.`);
  }
}

export function sanitizeUnknownToken(token: string): string {
  return stripControlAndAnsi(token, false);
}
