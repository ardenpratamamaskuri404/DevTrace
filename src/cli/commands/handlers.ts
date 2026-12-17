import {
  analyzeProject,
  compareChanges,
  generateReport
} from "../../application/index.js";
import {
  EXIT_CODES,
  meetsSeverityThreshold,
  type AnalysisResult,
  type ExitCode,
  type ReportFormat
} from "../../domain/index.js";
import { writeSafeOutputFile } from "../../infrastructure/filesystem/index.js";
import {
  renderMarkdownReport,
  serializeAnalysisResultJson
} from "../../infrastructure/reporters/index.js";
import { renderTerminalAnalysis } from "../formatters/terminal-report.js";
import type { CommandExecutionContext, CommandHandler } from "./router.js";
import type { CliCommandName } from "./parse-args.js";

function renderOutput(
  result: AnalysisResult,
  format: ReportFormat,
  context: CommandExecutionContext
): string {
  if (format === "json") {
    return serializeAnalysisResultJson(result);
  }
  if (format === "markdown") {
    return renderMarkdownReport(result, {
      ...(context.args.title !== undefined ? { title: context.args.title } : {})
    });
  }
  return `${renderTerminalAnalysis(result, {
    colorLevel: context.colorLevel,
    quiet: context.args.global.quiet
  })}\n`;
}

async function emitResult(
  result: AnalysisResult,
  format: ReportFormat,
  context: CommandExecutionContext,
  checkThreshold: boolean
): Promise<ExitCode> {
  const rendered = renderOutput(result, format, context);

  if (context.args.output !== undefined) {
    const writtenPath = await writeSafeOutputFile({
      outputPath: context.args.output,
      content: rendered,
      force: context.args.global.force
    });
    context.logger.info(`Report written to ${writtenPath}`);
  } else {
    context.io.writeStdout(rendered);
  }

  if (
    checkThreshold &&
    context.args.failOn !== undefined &&
    result.findings.some((f) => meetsSeverityThreshold(f.severity, context.args.failOn ?? "high"))
  ) {
    return EXIT_CODES.THRESHOLD_MET;
  }

  return EXIT_CODES.SUCCESS;
}

export function createBuiltinCommandHandlers(
  toolName: string,
  toolVersion: string
): Record<CliCommandName, CommandHandler> {
  return {
    analyze: async (context: CommandExecutionContext): Promise<ExitCode> => {
      const result = await analyzeProject({
        targetPath: context.args.targetPath,
        config: context.config,
        toolName,
        toolVersion,
        mode: "working-tree",
        ...(context.args.base !== undefined ? { baseRef: context.args.base } : {}),
        ...(context.signal !== undefined ? { signal: context.signal } : {})
      });
      const format = context.args.format ?? context.config.report.format;
      return emitResult(result, format, context, true);
    },

    compare: async (context: CommandExecutionContext): Promise<ExitCode> => {
      const result = await compareChanges({
        targetPath: context.args.targetPath,
        config: context.config,
        toolName,
        toolVersion,
        ...(context.args.base !== undefined ? { baseRef: context.args.base } : {}),
        ...(context.args.target !== undefined ? { targetRef: context.args.target } : {}),
        workingTree: context.args.workingTree,
        staged: context.args.staged,
        ...(context.signal !== undefined ? { signal: context.signal } : {})
      });
      const format = context.args.format ?? context.config.report.format;
      return emitResult(result, format, context, true);
    },

    report: async (context: CommandExecutionContext): Promise<ExitCode> => {
      const result = await generateReport({
        targetPath: context.args.targetPath,
        config: context.config,
        toolName,
        toolVersion,
        ...(context.args.input !== undefined ? { inputPath: context.args.input } : {}),
        ...(context.args.base !== undefined ? { baseRef: context.args.base } : {}),
        ...(context.signal !== undefined ? { signal: context.signal } : {})
      });
      const format: ReportFormat = context.args.format ?? "markdown";
      return emitResult(result, format, context, false);
    }
  };
}
