import {
  ValidationError,
  type FailOnThreshold,
  type ReportFormat
} from "../../domain/index.js";
import {
  validateMaxFileSizeBytes,
  validateRelationshipDepth,
  validateReportFormat
} from "../../shared/config/index.js";
import { stripControlAndAnsi } from "../../shared/security/index.js";
import {
  assertCommandSupports,
  isValidCommandName,
  parseStrictInteger,
  requireNextValue,
  sanitizeUnknownToken,
  validateFailOnOption,
  validateGitRefInput,
  type CliCommandName
} from "./arg-validators.js";

export { validateGitRefInput, type CliCommandName };

export interface GlobalCliFlags {
  readonly help: boolean;
  readonly version: boolean;
  readonly noColor: boolean;
  readonly json: boolean;
  readonly quiet: boolean;
  readonly verbose: boolean;
  readonly force: boolean;
  readonly configPath?: string;
}

export interface ParsedCommandArgs {
  readonly command: CliCommandName | null;
  readonly targetPath: string;
  readonly global: GlobalCliFlags;
  readonly base?: string;
  readonly target?: string;
  readonly workingTree: boolean;
  readonly staged: boolean;
  readonly include: readonly string[];
  readonly exclude: readonly string[];
  readonly format?: ReportFormat;
  readonly output?: string;
  readonly input?: string;
  readonly title?: string;
  readonly maxFileSizeBytes?: number;
  readonly maxDepth?: number;
  readonly failOn?: FailOnThreshold;
}

/**
 * Parses and validates CLI arguments according to `docs/specs/CLI-SPECIFICATION.md`.
 */
export function parseCliArgs(argv: readonly string[]): ParsedCommandArgs {
  let command: CliCommandName | null = null;
  let targetPath: string | undefined;

  let help = false;
  let version = false;
  let noColor = false;
  let json = false;
  let quiet = false;
  let verbose = false;
  let force = false;
  let configPath: string | undefined;

  let base: string | undefined;
  let target: string | undefined;
  let workingTree = false;
  let staged = false;
  const include: string[] = [];
  const exclude: string[] = [];
  let format: ReportFormat | undefined;
  let output: string | undefined;
  let input: string | undefined;
  let title: string | undefined;
  let maxFileSizeBytes: number | undefined;
  let maxDepth: number | undefined;
  let failOn: FailOnThreshold | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === undefined) {
      continue;
    }

    if (!token.startsWith("-")) {
      if (command === null) {
        if (!isValidCommandName(token)) {
          throw new ValidationError(
            `Unknown command "${sanitizeUnknownToken(token)}". Run "devtrace --help" for usage.`
          );
        }
        command = token;
      } else if (targetPath === undefined) {
        targetPath = token;
      } else {
        throw new ValidationError(
          `Unexpected positional argument "${sanitizeUnknownToken(token)}".`
        );
      }
      continue;
    }

    switch (token) {
      case "-h":
      case "--help":
        help = true;
        break;
      case "-V":
      case "--version":
        version = true;
        break;
      case "--no-color":
        noColor = true;
        break;
      case "--json":
        json = true;
        break;
      case "--quiet":
        quiet = true;
        break;
      case "--verbose":
        verbose = true;
        break;
      case "--force":
        force = true;
        break;
      case "--config":
        configPath = requireNextValue(argv, i, token);
        i += 1;
        break;
      case "--base":
        assertCommandSupports(command, ["analyze", "compare", "report"], token);
        base = validateGitRefInput(requireNextValue(argv, i, token), token);
        i += 1;
        break;
      case "--target":
        assertCommandSupports(command, ["compare"], token);
        target = validateGitRefInput(requireNextValue(argv, i, token), token);
        i += 1;
        break;
      case "--working-tree":
        assertCommandSupports(command, ["compare"], token);
        workingTree = true;
        break;
      case "--staged":
        assertCommandSupports(command, ["compare"], token);
        staged = true;
        break;
      case "--include":
        assertCommandSupports(command, ["analyze", "compare"], token);
        include.push(requireNextValue(argv, i, token));
        i += 1;
        break;
      case "--exclude":
        assertCommandSupports(command, ["analyze", "compare"], token);
        exclude.push(requireNextValue(argv, i, token));
        i += 1;
        break;
      case "--format":
        assertCommandSupports(command, ["analyze", "compare", "report"], token);
        format = validateReportFormat(requireNextValue(argv, i, token));
        i += 1;
        break;
      case "--output":
        assertCommandSupports(command, ["analyze", "compare", "report"], token);
        output = requireNextValue(argv, i, token);
        i += 1;
        break;
      case "--input":
        assertCommandSupports(command, ["report"], token);
        input = requireNextValue(argv, i, token);
        i += 1;
        break;
      case "--title":
        assertCommandSupports(command, ["report"], token);
        title = stripControlAndAnsi(requireNextValue(argv, i, token), false).trim();
        i += 1;
        break;
      case "--max-file-size":
        assertCommandSupports(command, ["analyze", "compare"], token);
        maxFileSizeBytes = validateMaxFileSizeBytes(
          parseStrictInteger(requireNextValue(argv, i, token), token)
        );
        i += 1;
        break;
      case "--max-depth":
        assertCommandSupports(command, ["analyze", "compare"], token);
        maxDepth = validateRelationshipDepth(
          parseStrictInteger(requireNextValue(argv, i, token), token)
        );
        i += 1;
        break;
      case "--fail-on":
        assertCommandSupports(command, ["analyze", "compare"], token);
        failOn = validateFailOnOption(requireNextValue(argv, i, token));
        i += 1;
        break;
      default:
        throw new ValidationError(
          `Unknown option "${sanitizeUnknownToken(token)}". Run "devtrace --help" for usage.`
        );
    }
  }

  if (json && format !== undefined && format !== "json") {
    throw new ValidationError('Option "--json" cannot be combined with a non-json "--format".');
  }
  const effectiveFormat = json ? "json" : format;

  if (command === "compare") {
    const modeCount = Number(target !== undefined) + Number(workingTree) + Number(staged);
    if (modeCount > 1) {
      throw new ValidationError(
        'Options "--target", "--working-tree", and "--staged" are mutually exclusive.'
      );
    }
  }

  if (command === "report") {
    if (input !== undefined && base !== undefined) {
      throw new ValidationError('Options "--input" and "--base" cannot be combined.');
    }
    if (effectiveFormat === "terminal") {
      throw new ValidationError('Command "report" only supports "--format markdown" or "json".');
    }
  }

  return {
    command,
    targetPath: targetPath ?? ".",
    global: {
      help,
      version,
      noColor,
      json,
      quiet,
      verbose,
      force,
      ...(configPath !== undefined ? { configPath } : {})
    },
    ...(base !== undefined ? { base } : {}),
    ...(target !== undefined ? { target } : {}),
    workingTree,
    staged,
    include,
    exclude,
    ...(effectiveFormat !== undefined ? { format: effectiveFormat } : {}),
    ...(output !== undefined ? { output } : {}),
    ...(input !== undefined ? { input } : {}),
    ...(title !== undefined ? { title } : {}),
    ...(maxFileSizeBytes !== undefined ? { maxFileSizeBytes } : {}),
    ...(maxDepth !== undefined ? { maxDepth } : {}),
    ...(failOn !== undefined ? { failOn } : {})
  };
}
