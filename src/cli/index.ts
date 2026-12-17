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
  void runCli(process.argv.slice(2)).then((exitCode) => {
    process.exitCode = exitCode;
  });
}
