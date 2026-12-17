import { compareCodeUnits, type Relationship } from "../../domain/index.js";
import type { ParsedModuleInfo } from "../../infrastructure/parsers/index.js";
import { HARD_MAX_RELATIONSHIP_DEPTH } from "../../shared/config/index.js";
import { resolveModuleSpecifier } from "./module-resolver.js";

export interface ResolvedImportEdge extends Relationship {
  readonly specifier: string;
  readonly line: number;
  readonly column: number;
}

export interface UnresolvedImportEdge {
  readonly importer: string;
  readonly specifier: string;
  readonly line: number;
  readonly column: number;
}

export interface ReverseImporterMatch {
  readonly importer: string;
  readonly via: string;
  readonly depth: number;
  readonly edge: ResolvedImportEdge;
}

export interface RelationshipIndex {
  readonly importsOf: ReadonlyMap<string, readonly ResolvedImportEdge[]>;
  readonly importersOf: ReadonlyMap<string, readonly ResolvedImportEdge[]>;
  readonly relationships: readonly Relationship[];
  readonly unresolvedImports: readonly UnresolvedImportEdge[];
  readonly packageImports: ReadonlyMap<string, readonly string[]>;
}

function sortEdges(edges: readonly ResolvedImportEdge[]): ResolvedImportEdge[] {
  return [...edges].sort((a, b) => {
    return (
      compareCodeUnits(a.importer, b.importer) ||
      compareCodeUnits(a.imported, b.imported) ||
      a.line - b.line ||
      a.column - b.column
    );
  });
}

function sortUnresolved(items: readonly UnresolvedImportEdge[]): UnresolvedImportEdge[] {
  return [...items].sort((a, b) => {
    return (
      compareCodeUnits(a.importer, b.importer) ||
      compareCodeUnits(a.specifier, b.specifier) ||
      a.line - b.line ||
      a.column - b.column
    );
  });
}

/**
 * Builds a deterministic directed module dependency index (`importer -> imported`)
 * and reverse-importer lookup (`imported -> importers`) over parsed JS/TS modules.
 */
export function buildRelationshipIndex(
  parsedModules: readonly ParsedModuleInfo[]
): RelationshipIndex {
  const knownPaths = new Set(parsedModules.map((mod) => mod.path));
  const importsMap = new Map<string, ResolvedImportEdge[]>();
  const importersMap = new Map<string, ResolvedImportEdge[]>();
  const packageMap = new Map<string, Set<string>>();
  const allEdges: ResolvedImportEdge[] = [];
  const unresolved: UnresolvedImportEdge[] = [];

  for (const mod of parsedModules) {
    for (const imp of mod.imports) {
      const ref = resolveModuleSpecifier(mod.path, imp.specifier, knownPaths);

      if (ref.kind === "relative" && ref.resolvedPath !== null) {
        const edge: ResolvedImportEdge = {
          importer: mod.path,
          imported: ref.resolvedPath,
          kind: imp.kind,
          specifier: imp.specifier,
          line: imp.line,
          column: imp.column
        };
        allEdges.push(edge);

        const outList = importsMap.get(mod.path) ?? [];
        outList.push(edge);
        importsMap.set(mod.path, outList);

        const revList = importersMap.get(ref.resolvedPath) ?? [];
        revList.push(edge);
        importersMap.set(ref.resolvedPath, revList);
      } else if (ref.kind === "package") {
        const pkgSet = packageMap.get(mod.path) ?? new Set<string>();
        pkgSet.add(ref.specifier);
        packageMap.set(mod.path, pkgSet);
      } else if (ref.kind === "unresolved") {
        unresolved.push({
          importer: mod.path,
          specifier: imp.specifier,
          line: imp.line,
          column: imp.column
        });
      }
    }
  }

  const sortedImportsOf = new Map<string, readonly ResolvedImportEdge[]>();
  for (const [k, v] of importsMap.entries()) {
    sortedImportsOf.set(k, sortEdges(v));
  }

  const sortedImportersOf = new Map<string, readonly ResolvedImportEdge[]>();
  for (const [k, v] of importersMap.entries()) {
    sortedImportersOf.set(k, sortEdges(v));
  }

  const sortedPackages = new Map<string, readonly string[]>();
  for (const [k, v] of packageMap.entries()) {
    sortedPackages.set(k, [...v].sort(compareCodeUnits));
  }

  const sortedAll = sortEdges(allEdges);

  return {
    importsOf: sortedImportsOf,
    importersOf: sortedImportersOf,
    relationships: sortedAll.map(({ importer, imported, kind }) => ({
      importer,
      imported,
      kind
    })),
    unresolvedImports: sortUnresolved(unresolved),
    packageImports: sortedPackages
  };
}

/**
 * Performs cycle-safe, depth-bounded BFS to find reverse importers of `targetModulePath`.
 * `maxDepth = 1` returns direct importers only; `maxDepth` is clamped to `HARD_MAX_RELATIONSHIP_DEPTH` (3).
 */
export function findReverseImporters(
  index: RelationshipIndex,
  targetModulePath: string,
  maxDepth = 1
): ReverseImporterMatch[] {
  const effectiveMaxDepth = Math.max(0, Math.min(maxDepth, HARD_MAX_RELATIONSHIP_DEPTH));
  if (effectiveMaxDepth === 0) {
    return [];
  }

  const visited = new Set<string>([targetModulePath]);
  const matches: ReverseImporterMatch[] = [];
  const queue: Array<{ readonly modulePath: string; readonly depth: number }> = [
    { modulePath: targetModulePath, depth: 0 }
  ];

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined || current.depth >= effectiveMaxDepth) {
      continue;
    }

    const incoming = index.importersOf.get(current.modulePath) ?? [];
    for (const edge of incoming) {
      if (visited.has(edge.importer)) {
        continue;
      }
      visited.add(edge.importer);
      const nextDepth = current.depth + 1;
      matches.push({
        importer: edge.importer,
        via: current.modulePath,
        depth: nextDepth,
        edge
      });
      if (nextDepth < effectiveMaxDepth) {
        queue.push({ modulePath: edge.importer, depth: nextDepth });
      }
    }
  }

  return matches.sort((a, b) => {
    return (
      a.depth - b.depth ||
      compareCodeUnits(a.importer, b.importer) ||
      compareCodeUnits(a.via, b.via)
    );
  });
}
