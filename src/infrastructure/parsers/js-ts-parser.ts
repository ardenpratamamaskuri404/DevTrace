import path from "node:path";
import ts from "typescript";
import { compareCodeUnits } from "../../domain/index.js";
import {
  inspectAstNode,
  type ExtractedExport,
  type ExtractedImport
} from "./ast-extractors.js";

export const JS_TS_ANALYZER_ID = "typescript-javascript";
export const JS_TS_ANALYZER_VERSION = "1.0.0";

export const DEFAULT_MAX_AST_NODES = 25_000;
export const DEFAULT_MAX_AST_DEPTH = 64;

export interface ParseJsTsOptions {
  readonly filePath: string;
  readonly content: string;
  readonly maxAstNodes?: number;
  readonly maxAstDepth?: number;
}

export interface ParsedModuleInfo {
  readonly path: string;
  readonly imports: readonly ExtractedImport[];
  readonly exports: readonly ExtractedExport[];
  readonly dynamicImportCount: number;
  readonly dynamicRequireCount: number;
  readonly syntaxErrorCount: number;
  readonly budgetExceeded: boolean;
  readonly warnings: readonly string[];
}

function detectScriptKind(filePath: string): ts.ScriptKind {
  switch (path.extname(filePath).toLowerCase()) {
    case ".ts":
    case ".mts":
    case ".cts":
      return ts.ScriptKind.TS;
    case ".tsx":
      return ts.ScriptKind.TSX;
    case ".jsx":
      return ts.ScriptKind.JSX;
    default:
      return ts.ScriptKind.JS;
  }
}

function getParseDiagnosticCount(sourceFile: ts.SourceFile): number {
  const internal = sourceFile as unknown as { parseDiagnostics?: readonly unknown[] };
  return Array.isArray(internal.parseDiagnostics) ? internal.parseDiagnostics.length : 0;
}

function sortImports(items: readonly ExtractedImport[]): ExtractedImport[] {
  return [...items].sort((a, b) => {
    return (
      compareCodeUnits(a.specifier, b.specifier) ||
      a.line - b.line ||
      a.column - b.column ||
      compareCodeUnits(a.kind, b.kind)
    );
  });
}

function sortExports(items: readonly ExtractedExport[]): ExtractedExport[] {
  return [...items].sort((a, b) => {
    return (
      compareCodeUnits(a.name, b.name) ||
      a.line - b.line ||
      a.column - b.column ||
      compareCodeUnits(a.kind, b.kind)
    );
  });
}

/**
 * Parses a JS/TS file strictly in syntax-only AST mode using an iterative stack
 * bounded by node count and nesting depth (never executes user code or overflows call stack).
 */
export function parseJsTsSource(options: ParseJsTsOptions): ParsedModuleInfo {
  const maxNodes = options.maxAstNodes ?? DEFAULT_MAX_AST_NODES;
  const maxDepth = options.maxAstDepth ?? DEFAULT_MAX_AST_DEPTH;
  const scriptKind = detectScriptKind(options.filePath);

  const sourceFile = ts.createSourceFile(
    options.filePath,
    options.content,
    ts.ScriptTarget.Latest,
    true,
    scriptKind
  );

  const imports: ExtractedImport[] = [];
  const exportsList: ExtractedExport[] = [];
  const warnings: string[] = [];
  let dynamicImportCount = 0;
  let dynamicRequireCount = 0;
  let visitedNodes = 0;
  let budgetExceeded = false;

  const syntaxErrorCount = getParseDiagnosticCount(sourceFile);
  if (syntaxErrorCount > 0) {
    warnings.push(
      `Syntax error(s) detected in "${options.filePath}" (${String(syntaxErrorCount)} diagnostic(s)); static edges may be incomplete.`
    );
  }

  const stack: Array<{ readonly node: ts.Node; readonly depth: number }> = [
    { node: sourceFile, depth: 0 }
  ];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      continue;
    }

    visitedNodes += 1;
    if (visitedNodes > maxNodes) {
      budgetExceeded = true;
      warnings.push(
        `AST node budget (${String(maxNodes)}) exceeded in "${options.filePath}"; skipping remaining syntax.`
      );
      break;
    }

    if (current.depth > maxDepth) {
      budgetExceeded = true;
      warnings.push(
        `AST depth limit (${String(maxDepth)}) exceeded in "${options.filePath}"; truncating deep subtree.`
      );
      continue;
    }

    inspectAstNode(current.node, sourceFile, {
      imports,
      exports: exportsList,
      onDynamicImport: () => {
        dynamicImportCount += 1;
      },
      onDynamicRequire: () => {
        dynamicRequireCount += 1;
      }
    });

    const children: ts.Node[] = [];
    current.node.forEachChild((child) => {
      children.push(child);
    });
    for (let i = children.length - 1; i >= 0; i -= 1) {
      const child = children[i];
      if (child !== undefined) {
        stack.push({ node: child, depth: current.depth + 1 });
      }
    }
  }

  return {
    path: options.filePath,
    imports: sortImports(imports),
    exports: sortExports(exportsList),
    dynamicImportCount,
    dynamicRequireCount,
    syntaxErrorCount,
    budgetExceeded,
    warnings
  };
}
