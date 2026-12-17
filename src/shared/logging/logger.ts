import { redactSecrets, sanitizeTerminalText } from "../security/index.js";

export interface LoggerOptions {
  readonly quiet: boolean;
  readonly verbose: boolean;
  readonly writeStderr: (chunk: string) => void;
}

export interface SafeLogger {
  readonly info: (message: string) => void;
  readonly warn: (message: string) => void;
  readonly debug: (message: string) => void;
  readonly error: (message: string) => void;
}

function formatSafeLine(prefix: string, message: string): string {
  const sanitized = redactSecrets(sanitizeTerminalText(message));
  return `${prefix}${sanitized}\n`;
}

/**
 * Creates a stderr-only logger that always strips ANSI/control characters
 * and redacts secrets before writing output.
 */
export function createSafeLogger(options: LoggerOptions): SafeLogger {
  return {
    info(message: string): void {
      if (!options.quiet) {
        options.writeStderr(formatSafeLine("", message));
      }
    },
    warn(message: string): void {
      if (!options.quiet) {
        options.writeStderr(formatSafeLine("warning: ", message));
      }
    },
    debug(message: string): void {
      if (options.verbose && !options.quiet) {
        options.writeStderr(formatSafeLine("[debug] ", message));
      }
    },
    error(message: string): void {
      options.writeStderr(formatSafeLine("error: ", message));
    }
  };
}
