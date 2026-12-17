import ts from "typescript";

export interface ExtractedImport {
  readonly specifier: string;
  readonly kind: "static-import" | "re-export" | "static-require";
  readonly line: number;
  readonly column: number;
}

export interface ExtractedExport {
  readonly name: string;
  readonly kind: "value" | "type" | "default" | "re-export";
  readonly line: number;
  readonly column: number;
}

function getLineCol(
  sourceFile: ts.SourceFile,
  node: ts.Node
): { readonly line: number; readonly column: number } {
  const pos = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
  return { line: pos.line + 1, column: pos.character + 1 };
}

function hasExportModifier(node: ts.Node): boolean {
  if (!ts.canHaveModifiers(node)) {
    return false;
  }
  const mods = ts.getModifiers(node);
  return mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) === true;
}

function hasDefaultModifier(node: ts.Node): boolean {
  if (!ts.canHaveModifiers(node)) {
    return false;
  }
  const mods = ts.getModifiers(node);
  return mods?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword) === true;
}

function getStaticStringLiteral(expr: ts.Expression): string | null {
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return expr.text;
  }
  return null;
}

/**
 * Extracts static imports, re-exports, static `require("...")`, and top-level exports
 * from a single AST node without executing any code.
 */
export function inspectAstNode(
  node: ts.Node,
  sourceFile: ts.SourceFile,
  out: {
    readonly imports: ExtractedImport[];
    readonly exports: ExtractedExport[];
    onDynamicImport: () => void;
    onDynamicRequire: () => void;
  }
): void {
  if (ts.isImportDeclaration(node)) {
    const spec = getStaticStringLiteral(node.moduleSpecifier);
    if (spec !== null) {
      const loc = getLineCol(sourceFile, node);
      out.imports.push({ specifier: spec, kind: "static-import", ...loc });
    }
    return;
  }

  if (ts.isExportDeclaration(node)) {
    const loc = getLineCol(sourceFile, node);
    if (node.moduleSpecifier !== undefined) {
      const spec = getStaticStringLiteral(node.moduleSpecifier);
      if (spec !== null) {
        out.imports.push({ specifier: spec, kind: "re-export", ...loc });
      }
    }
    if (node.exportClause !== undefined && ts.isNamedExports(node.exportClause)) {
      for (const el of node.exportClause.elements) {
        out.exports.push({
          name: el.name.text,
          kind: node.moduleSpecifier !== undefined ? "re-export" : "value",
          ...loc
        });
      }
    } else if (node.exportClause !== undefined && ts.isNamespaceExport(node.exportClause)) {
      out.exports.push({ name: node.exportClause.name.text, kind: "re-export", ...loc });
    } else if (node.moduleSpecifier !== undefined) {
      out.exports.push({ name: "*", kind: "re-export", ...loc });
    }
    return;
  }

  if (ts.isExportAssignment(node)) {
    const loc = getLineCol(sourceFile, node);
    out.exports.push({ name: "default", kind: "default", ...loc });
    return;
  }

  if (ts.isCallExpression(node)) {
    if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      out.onDynamicImport();
      return;
    }
    if (ts.isIdentifier(node.expression) && node.expression.text === "require") {
      const firstArg = node.arguments[0];
      if (firstArg !== undefined) {
        const spec = getStaticStringLiteral(firstArg);
        if (spec !== null) {
          const loc = getLineCol(sourceFile, node);
          out.imports.push({ specifier: spec, kind: "static-require", ...loc });
        } else {
          out.onDynamicRequire();
        }
      }
    }
    return;
  }

  if (node.parent === sourceFile && hasExportModifier(node)) {
    const loc = getLineCol(sourceFile, node);
    if (hasDefaultModifier(node)) {
      out.exports.push({ name: "default", kind: "default", ...loc });
      return;
    }
    if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isEnumDeclaration(node)) {
      if (node.name !== undefined) {
        out.exports.push({ name: node.name.text, kind: "value", ...loc });
      }
      return;
    }
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      out.exports.push({ name: node.name.text, kind: "type", ...loc });
      return;
    }
    if (ts.isVariableStatement(node)) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) {
          out.exports.push({ name: decl.name.text, kind: "value", ...loc });
        }
      }
    }
  }
}
