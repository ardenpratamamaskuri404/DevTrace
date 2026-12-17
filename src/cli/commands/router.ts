import path from "node:path";
import { analyzeProject, compareChanges } from "../../application/index.js";
import {
  EXIT_CODES,
  isDevTraceError,
  meetsSeverityThreshold,
  resolveExitCode,
  type ExitCode
} from "../../domain/index.js";
import {
  loadDevTraceConfig,
  type CliConfigOverrides,
  type DevTraceConfig
} from "../../shared/config/index.js";
import { serializeAnalysisResultJson } from "../../infrastructure/reporters/index.js";
import { createSafeLogger, type SafeLogger } from "../../shared/logging/index.js";
import { redactSecrets, sanitizeTerminalText } from "../../shared/security/index.js";
import { renderBrandBanner } from "../formatters/banner.js";
import { renderTerminalAnalysis } from "../formatters/terminal-report.js";
import {
  BRAND_PALETTE,
  detectColorLevel,
  styleRgb,
  type ColorLevel
} from "../formatters/theme.js";
import { renderHelpScreen } from "./help.js";
import {
  parseCliArgs,
  type CliCommandName,
  type ParsedCommandArgs
} from "./parse-args.js";

export const DEVTRACE_TOOL_NAME = "DevTrace";
export const DEVTRACE_VERSION = "0.1.0";

export interface CliRuntimeIo {
  readonly writeStdout: (chunk: string) => void;
  readonly writeStderr: (chunk: string) => void;
  readonly isTty?: boolean;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export interface CommandExecutionContext {
  readonly args: ParsedCommandArgs;
  readonly config: DevTraceConfig;
  readonly colorLevel: ColorLevel;
  readonly logger: SafeLogger;
  readonly io: CliRuntimeIo;
}

export type CommandHandler = (context: CommandExecutionContext) => Promise<ExitCode>;

export type CommandHandlers = Partial<Record<CliCommandName, CommandHandler>>;

const DEFAULT_IO: CliRuntimeIo = {
  writeStdout: (chunk: string) => {
    process.stdout.write(chunk);
  },
  writeStderr: (chunk: string) => {
    process.stderr.write(chunk);
  }
};

function buildCliOverrides(args: ParsedCommandArgs): CliConfigOverrides {
  return {
    ...(args.include.length > 0 ? { include: args.include } : {}),
    ...(args.exclude.length > 0 ? { exclude: args.exclude } : {}),
    ...(args.maxFileSizeBytes !== undefined
      ? { maxFileSizeBytes: args.maxFileSizeBytes }
      : {}),
    ...(args.maxDepth !== undefined ? { relationshipDepth: args.maxDepth } : {}),
    ...(args.format !== undefined ? { format: args.format } : {})
  };
}

function shouldSuppressBanner(args: ParsedCommandArgs, config: DevTraceConfig): boolean {
  const effectiveFormat = args.format ?? config.report.format;
  return (
    args.global.quiet ||
    args.global.json ||
    effectiveFormat === "json" ||
    effectiveFormat === "markdown"
  );
}

function emitAnalysisAndResolveExit(
  result: Awaited<ReturnType<typeof analyzeProject>>,
  context: CommandExecutionContext
): ExitCode {
  const effectiveFormat = context.args.format ?? context.config.report.format;
  if (effectiveFormat === "json") {
    context.io.writeStdout(serializeAnalysisResultJson(result));
  } else {
    context.io.writeStdout(
      `${renderTerminalAnalysis(result, {
        colorLevel: context.colorLevel,
        quiet: context.args.global.quiet
      })}\n`
    );
  }

  if (
    context.args.failOn !== undefined &&
    result.findings.some((f) => meetsSeverityThreshold(f.severity, context.args.failOn ?? "high"))
  ) {
    return EXIT_CODES.THRESHOLD_MET;
  }

  return EXIT_CODES.SUCCESS;
}

async function runAnalyzeCommand(context: CommandExecutionContext): Promise<ExitCode> {
  const result = await analyzeProject({
    targetPath: context.args.targetPath,
    config: context.config,
    toolName: DEVTRACE_TOOL_NAME,
    toolVersion: DEVTRACE_VERSION,
    mode: "working-tree",
    ...(context.args.base !== undefined ? { baseRef: context.args.base } : {})
  });

  return emitAnalysisAndResolveExit(result, context);
}

async function runCompareCommand(context: CommandExecutionContext): Promise<ExitCode> {
  const result = await compareChanges({
    targetPath: context.args.targetPath,
    config: context.config,
    toolName: DEVTRACE_TOOL_NAME,
    toolVersion: DEVTRACE_VERSION,
    ...(context.args.base !== undefined ? { baseRef: context.args.base } : {}),
    ...(context.args.target !== undefined ? { targetRef: context.args.target } : {}),
    workingTree: context.args.workingTree,
    staged: context.args.staged
  });

  return emitAnalysisAndResolveExit(result, context);
}

function createDefaultHandler(command: CliCommandName): CommandHandler {
  if (command === "analyze") {
    return runAnalyzeCommand;
  }
  if (command === "compare") {
    return runCompareCommand;
  }
  return createPlaceholderHandler(command);
}
function createPlaceholderHandler(command: CliCommandName): CommandHandler {
  return (context: CommandExecutionContext): Promise<ExitCode> => {
    const effectiveFormat = context.args.format ?? context.config.report.format;

    if (effectiveFormat === "json") {
      const payload = {
        status: "not-implemented",
        command,
        tool: { name: DEVTRACE_TOOL_NAME, version: DEVTRACE_VERSION },
        targetPath: sanitizeTerminalText(context.args.targetPath)
      };
      context.io.writeStdout(`${JSON.stringify(payload, null, 2)}\n`);
      return Promise.resolve(EXIT_CODES.SUCCESS);
    }

    if (!shouldSuppressBanner(context.args, context.config)) {
      context.io.writeStdout(`${renderBrandBanner(DEVTRACE_VERSION, context.colorLevel)}\n\n`);
    }

    context.io.writeStdout(
      `Command "${command}" parsed and configured successfully. Pipeline lands in Phase 2.\n`
    );
    return Promise.resolve(EXIT_CODES.SUCCESS);
  };
}

/**
 * Main CLI router: parses arguments, loads & validates configuration,
 * renders branded help/version output, dispatches command handlers,
 * and maps all errors to documented exit codes.
 */
export async function runCli(
  argv: readonly string[],
  io: CliRuntimeIo = DEFAULT_IO,
  handlers: CommandHandlers = {}
): Promise<ExitCode> {
  const noColorPrecheck = argv.includes("--no-color");
  const initialColorLevel = detectColorLevel({
    noColorFlag: noColorPrecheck,
    ...(io.isTty !== undefined ? { isTty: io.isTty } : {}),
    ...(io.env !== undefined ? { env: io.env } : {})
  });
  const fallbackLogger = createSafeLogger({
    quiet: argv.includes("--quiet"),
    verbose: argv.includes("--verbose"),
    writeStderr: io.writeStderr
  });

  try {
    const args = parseCliArgs(argv);
    const colorLevel = detectColorLevel({
      noColorFlag: args.global.noColor,
      ...(io.isTty !== undefined ? { isTty: io.isTty } : {}),
      ...(io.env !== undefined ? { env: io.env } : {})
    });
    const logger = createSafeLogger({
      quiet: args.global.quiet,
      verbose: args.global.verbose,
      writeStderr: io.writeStderr
    });

    if (args.global.version) {
      io.writeStdout(`${DEVTRACE_TOOL_NAME} ${DEVTRACE_VERSION}\n`);
      return EXIT_CODES.SUCCESS;
    }

    if (args.global.help || args.command === null) {
      const helpLevel = args.global.json ? "none" : colorLevel;
      io.writeStdout(`${renderHelpScreen(args.command, DEVTRACE_VERSION, helpLevel)}\n`);
      return EXIT_CODES.SUCCESS;
    }

    const resolvedTarget = path.resolve(args.targetPath);
    const loaded = await loadDevTraceConfig({
      projectRoot: resolvedTarget,
      explicitConfigPath: args.global.configPath,
      cliOverrides: buildCliOverrides(args)
    });

    if (loaded.loadedFiles.length > 0) {
      logger.debug(`Loaded configuration from: ${loaded.loadedFiles.join(", ")}`);
    }

    const handler = handlers[args.command] ?? createDefaultHandler(args.command);
    return await handler({
      args,
      config: loaded.config,
      colorLevel,
      logger,
      io
    });
  } catch (error: unknown) {
    const exitCode = resolveExitCode(error);
    const rawMessage = isDevTraceError(error)
      ? error.message
      : error instanceof Error
        ? error.message
        : "Unexpected error during CLI execution.";
    const safeMessage = sanitizeTerminalText(redactSecrets(rawMessage));
    if (initialColorLevel === "none") {
      fallbackLogger.error(safeMessage);
    } else {
      const label = styleRgb("error:", BRAND_PALETTE.coralRed, "\x1b[91m", initialColorLevel, true);
      io.writeStderr(`${label} ${safeMessage}\n`);
    }
    return exitCode;
  }
}
