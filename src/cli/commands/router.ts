import path from "node:path";
import {
  EXIT_CODES,
  InterruptedError,
  isDevTraceError,
  resolveExitCode,
  type ExitCode
} from "../../domain/index.js";
import {
  loadDevTraceConfig,
  type CliConfigOverrides,
  type DevTraceConfig
} from "../../shared/config/index.js";
import { createSafeLogger, type SafeLogger } from "../../shared/logging/index.js";
import { redactSecrets, sanitizeTerminalText } from "../../shared/security/index.js";
import {
  BRAND_PALETTE,
  detectColorLevel,
  styleRgb,
  type ColorLevel
} from "../formatters/theme.js";
import { createBuiltinCommandHandlers } from "./handlers.js";
import { renderHelpScreen } from "./help.js";
import {
  parseCliArgs,
  type CliCommandName,
  type ParsedCommandArgs
} from "./parse-args.js";

export const DEVTRACE_TOOL_NAME = "DevTrace";
export const DEVTRACE_VERSION = "1.0.0";

export interface CliRuntimeIo {
  readonly writeStdout: (chunk: string) => void;
  readonly writeStderr: (chunk: string) => void;
  readonly isTty?: boolean;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly signal?: AbortSignal;
}

export interface CommandExecutionContext {
  readonly args: ParsedCommandArgs;
  readonly config: DevTraceConfig;
  readonly colorLevel: ColorLevel;
  readonly logger: SafeLogger;
  readonly io: CliRuntimeIo;
  readonly signal?: AbortSignal;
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
    if (io.signal?.aborted === true) {
      throw new InterruptedError("Operation interrupted by user.");
    }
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

    const builtins = createBuiltinCommandHandlers(DEVTRACE_TOOL_NAME, DEVTRACE_VERSION);
    const handler = handlers[args.command] ?? builtins[args.command];
    return await handler({
      args,
      config: loaded.config,
      colorLevel,
      logger,
      io,
      ...(io.signal !== undefined ? { signal: io.signal } : {})
    });
  } catch (error: unknown) {
    const exitCode = resolveExitCode(error);
    const rawMessage = isDevTraceError(error)
      ? error.message
      : error instanceof Error
        ? error.message
        : "Unexpected error during CLI execution.";
    const safeMessage = redactSecrets(sanitizeTerminalText(rawMessage));
    if (initialColorLevel === "none") {
      fallbackLogger.error(safeMessage);
    } else {
      const label = styleRgb("error:", BRAND_PALETTE.coralRed, "\x1b[91m", initialColorLevel, true);
      io.writeStderr(`${label} ${safeMessage}\n`);
    }
    return exitCode;
  }
}
