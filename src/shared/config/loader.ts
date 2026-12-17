import { lstat, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { ValidationError } from "../../domain/errors/devtrace-error.js";
import { stripControlAndAnsi } from "../security/index.js";
import {
  MAX_CONFIG_FILE_BYTES,
  type CliConfigOverrides,
  type DevTraceConfig,
  type PartialDevTraceConfig
} from "./schema.js";
import { parseAndValidateConfigJson, resolveConfigPrecedence } from "./validator.js";

export const DEFAULT_CONFIG_FILENAME = "devtrace.config.json";

const WINDOWS_RESERVED_NAME_RE = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/i;

export interface LoadConfigOptions {
  readonly projectRoot: string;
  readonly explicitConfigPath?: string | undefined;
  readonly cliOverrides?: CliConfigOverrides | undefined;
}

export interface LoadedConfigResult {
  readonly config: DevTraceConfig;
  readonly loadedFiles: readonly string[];
}

function assertNotReservedDeviceName(targetPath: string, label: string): void {
  const baseName = path.basename(targetPath);
  if (WINDOWS_RESERVED_NAME_RE.test(baseName)) {
    throw new ValidationError(`Refusing OS reserved device name in ${label}.`);
  }
}

function isWithinDirectory(candidatePath: string, rootPath: string): boolean {
  const normalizedCandidate =
    process.platform === "win32" ? candidatePath.toLowerCase() : candidatePath;
  const normalizedRoot = process.platform === "win32" ? rootPath.toLowerCase() : rootPath;
  if (normalizedCandidate === normalizedRoot) {
    return false;
  }
  const rootWithSep = normalizedRoot.endsWith(path.sep)
    ? normalizedRoot
    : `${normalizedRoot}${path.sep}`;
  return normalizedCandidate.startsWith(rootWithSep);
}

async function readSafeConfigFile(
  filePath: string,
  options: {
    readonly required: boolean;
    readonly containWithinRoot?: string;
    readonly label: string;
  }
): Promise<string | null> {
  const safeLabel = stripControlAndAnsi(options.label, false);
  assertNotReservedDeviceName(filePath, safeLabel);

  let stats;
  try {
    stats = await lstat(filePath);
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "ENOENT" && !options.required) {
      return null;
    }
    throw new ValidationError(`Unable to access configuration file ${safeLabel}.`);
  }

  if (stats.isSymbolicLink()) {
    throw new ValidationError(`Refusing symlinked configuration file ${safeLabel}.`);
  }
  if (!stats.isFile()) {
    throw new ValidationError(`Configuration path ${safeLabel} must be a regular file.`);
  }
  if (stats.size > MAX_CONFIG_FILE_BYTES) {
    throw new ValidationError(
      `Configuration file ${safeLabel} exceeds maximum size (${String(MAX_CONFIG_FILE_BYTES)} bytes).`
    );
  }

  if (options.containWithinRoot !== undefined) {
    const canonicalRoot = await realpath(options.containWithinRoot);
    const canonicalFile = await realpath(filePath);
    if (!isWithinDirectory(canonicalFile, canonicalRoot)) {
      throw new ValidationError(
        `Configuration file ${safeLabel} escapes project root boundaries.`
      );
    }
  }

  return readFile(filePath, "utf8");
}

/**
 * Loads configuration from project-root `devtrace.config.json` and/or explicit `--config`,
 * validates all security constraints, and merges according to documented precedence.
 */
export async function loadDevTraceConfig(
  options: LoadConfigOptions
): Promise<LoadedConfigResult> {
  const loadedFiles: string[] = [];
  let rootConfig: PartialDevTraceConfig | undefined;
  let explicitConfig: PartialDevTraceConfig | undefined;

  const rootConfigPath = path.join(options.projectRoot, DEFAULT_CONFIG_FILENAME);
  const rootRaw = await readSafeConfigFile(rootConfigPath, {
    required: false,
    containWithinRoot: options.projectRoot,
    label: DEFAULT_CONFIG_FILENAME
  });

  if (rootRaw !== null) {
    rootConfig = parseAndValidateConfigJson(rootRaw, DEFAULT_CONFIG_FILENAME);
    loadedFiles.push(DEFAULT_CONFIG_FILENAME);
  }

  if (options.explicitConfigPath !== undefined) {
    const resolvedExplicit = path.resolve(options.explicitConfigPath);
    const explicitLabel = stripControlAndAnsi(options.explicitConfigPath, false);
    const explicitRaw = await readSafeConfigFile(resolvedExplicit, {
      required: true,
      label: explicitLabel
    });
    if (explicitRaw !== null) {
      explicitConfig = parseAndValidateConfigJson(explicitRaw, explicitLabel);
      loadedFiles.push(explicitLabel);
    }
  }

  const config = resolveConfigPrecedence({
    ...(rootConfig !== undefined ? { rootConfig } : {}),
    ...(explicitConfig !== undefined ? { explicitConfig } : {}),
    ...(options.cliOverrides !== undefined ? { cliOverrides: options.cliOverrides } : {})
  });

  return { config, loadedFiles };
}
