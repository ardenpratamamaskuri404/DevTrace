#!/usr/bin/env node

import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const DEVTRACE_TOOL_NAME = "DevTrace";
export const DEVTRACE_VERSION = "0.1.0";

export interface CliIo {
  readonly writeStdout: (chunk: string) => void;
}

const DEFAULT_IO: CliIo = {
  writeStdout: (chunk: string) => {
    process.stdout.write(chunk);
  }
};

/**
 * Temporary Phase 1.1 CLI scaffold entrypoint.
 * Full command routing and branded rendering land in PR 1.6.
 */
export function runScaffoldCli(
  argv: readonly string[],
  io: CliIo = DEFAULT_IO
): number {
  if (argv.includes("--version") || argv.includes("-V")) {
    io.writeStdout(`${DEVTRACE_TOOL_NAME} ${DEVTRACE_VERSION}\n`);
    return 0;
  }

  io.writeStdout(
    `${DEVTRACE_TOOL_NAME} ${DEVTRACE_VERSION} — scaffold ready (commands implemented in Phase 1).\n`
  );
  return 0;
}

function isExecutedDirectly(): boolean {
  const entryPath = process.argv[1];
  if (typeof entryPath !== "string" || entryPath.length === 0) {
    return false;
  }
  try {
    return pathToFileURL(realpathSync(entryPath)).href === import.meta.url;
  } catch {
    return false;
  }
}

if (isExecutedDirectly()) {
  process.exitCode = runScaffoldCli(process.argv.slice(2));
}
