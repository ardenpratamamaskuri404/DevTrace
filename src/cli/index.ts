#!/usr/bin/env node

import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
  DEVTRACE_TOOL_NAME,
  DEVTRACE_VERSION,
  runCli
} from "./commands/router.js";

export { DEVTRACE_TOOL_NAME, DEVTRACE_VERSION, runCli };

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
  const controller = new AbortController();
  const handleSignal = (): void => {
    controller.abort();
  };

  process.once("SIGINT", handleSignal);
  process.once("SIGTERM", handleSignal);

  void runCli(process.argv.slice(2), {
    writeStdout: (chunk: string) => {
      process.stdout.write(chunk);
    },
    writeStderr: (chunk: string) => {
      process.stderr.write(chunk);
    },
    signal: controller.signal
  })
    .then((exitCode) => {
      process.exitCode = exitCode;
    })
    .finally(() => {
      process.off("SIGINT", handleSignal);
      process.off("SIGTERM", handleSignal);
    });
}
