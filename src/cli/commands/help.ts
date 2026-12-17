import { renderBrandBanner } from "../formatters/banner.js";
import { styleHeading, styleMuted, type ColorLevel } from "../formatters/theme.js";
import type { CliCommandName } from "./parse-args.js";

function renderRootHelp(version: string, level: ColorLevel): string {
  const banner = renderBrandBanner(version, level);
  const section = (title: string): string => styleHeading(title, level);
  const dim = (text: string): string => styleMuted(text, level);

  return [
    banner,
    "",
    section("USAGE"),
    "  devtrace <command> [path] [options]",
    "",
    section("COMMANDS"),
    "  analyze [path]     Analyze repository structure, Git changes, and direct JS/TS impact",
    "  compare [path]     Compare two Git refs, staged changes, or working tree against a base",
    "  report  [path]     Render Markdown or JSON report from fresh analysis or saved JSON",
    "",
    section("GLOBAL OPTIONS"),
    "  -h, --help         Show help information",
    "  -V, --version      Show DevTrace version",
    "  --no-color         Disable terminal colors (also respects NO_COLOR)",
    "  --json             Shorthand alias for --format json",
    "  --quiet            Suppress non-essential progress banners",
    "  --verbose          Emit redacted diagnostic details to stderr",
    "  --config <path>    Load an explicit devtrace.config.json file",
    "  --force            Allow overwriting an existing --output file",
    "",
    section("EXIT CODES"),
    `  0 ok  |  1 threshold met  |  2 invalid input/config  |  3 repo/git error`,
    `  4 internal error  |  5 report I/O error  |  130 interrupted`,
    "",
    dim('Run "devtrace <command> --help" for command-specific options.')
  ].join("\n");
}

function renderCommandHelp(
  command: CliCommandName,
  version: string,
  level: ColorLevel
): string {
  const banner = renderBrandBanner(version, level);
  const section = (title: string): string => styleHeading(title, level);

  if (command === "analyze") {
    return [
      banner,
      "",
      section("USAGE"),
      "  devtrace analyze [path] [options]",
      "",
      section("OPTIONS"),
      "  --base <ref>               Compare working tree against a Git reference",
      "  --include <glob>           Include matching relative paths (repeatable)",
      "  --exclude <glob>           Exclude matching relative paths (repeatable)",
      "  --format <fmt>             terminal | markdown | json (default: terminal)",
      "  --output <file>            Write output to file instead of stdout",
      "  --force                    Overwrite existing --output file",
      "  --max-file-size <bytes>    Per-file read cap (hard ceiling: 5242880)",
      "  --max-depth <number>       Relationship depth cap (hard ceiling: 3)",
      "  --fail-on <severity>       Exit code 1 on low | medium | high findings"
    ].join("\n");
  }

  if (command === "compare") {
    return [
      banner,
      "",
      section("USAGE"),
      "  devtrace compare [path] [options]",
      "",
      section("OPTIONS"),
      "  --base <ref>               Base Git reference (defaults to HEAD when safe)",
      "  --target <ref>             Target Git reference (mutually exclusive)",
      "  --working-tree             Compare base with working tree (default mode)",
      "  --staged                   Compare staged changes against HEAD",
      "  --include <glob>           Include matching relative paths (repeatable)",
      "  --exclude <glob>           Exclude matching relative paths (repeatable)",
      "  --format <fmt>             terminal | markdown | json (default: terminal)",
      "  --output <file>            Write output to file instead of stdout",
      "  --force                    Overwrite existing --output file",
      "  --max-file-size <bytes>    Per-file read cap (hard ceiling: 5242880)",
      "  --max-depth <number>       Relationship depth cap (hard ceiling: 3)",
      "  --fail-on <severity>       Exit code 1 on low | medium | high findings"
    ].join("\n");
  }

  return [
    banner,
    "",
    section("USAGE"),
    "  devtrace report [path] [options]",
    "",
    section("OPTIONS"),
    "  --input <file>             Load a saved DevTrace JSON report",
    "  --base <ref>               Base ref for fresh analysis (not with --input)",
    "  --format <fmt>             markdown | json (default: markdown)",
    "  --output <file>            Write report to destination path",
    "  --force                    Overwrite existing --output file",
    "  --title <text>             Custom sanitized report title"
  ].join("\n");
}

export function renderHelpScreen(
  command: CliCommandName | null,
  version: string,
  level: ColorLevel
): string {
  if (command === null) {
    return renderRootHelp(version, level);
  }
  return renderCommandHelp(command, version, level);
}
