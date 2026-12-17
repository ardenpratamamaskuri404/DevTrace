import { builtinModules } from "node:module";
import path from "node:path";
import type { ModuleReference } from "../../domain/index.js";
import { normalizePosixPath } from "../../shared/paths/index.js";

const NODE_BUILTINS: ReadonlySet<string> = new Set(
  builtinModules.map((name) => name.replace(/^node:/, ""))
);

/**
 * Deterministic extension probe order documented in `docs/architecture/ANALYSIS-PIPELINE.md`.
 */
export const EXTENSION_PROBE_ORDER: readonly string[] = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs"
];

export const INDEX_PROBE_ORDER: readonly string[] = [
  "index.ts",
  "index.tsx",
  "index.mts",
  "index.js",
  "index.jsx",
  "index.mjs"
];

const ESM_TS_EXTENSION_REMAP: Readonly<Record<string, readonly string[]>> = {
  ".js": [".ts", ".tsx", ".js", ".jsx"],
  ".jsx": [".tsx", ".jsx"],
  ".mjs": [".mts", ".mjs"],
  ".cjs": [".cts", ".cjs"]
};

function isRelativeSpecifier(specifier: string): boolean {
  return specifier === "." || specifier === ".." || specifier.startsWith("./") || specifier.startsWith("../");
}

function isBuiltinSpecifier(specifier: string): boolean {
  if (specifier.startsWith("node:")) {
    return true;
  }
  const base = specifier.split("/")[0] ?? "";
  return NODE_BUILTINS.has(base);
}

function buildCandidates(basePosixPath: string): string[] {
  const candidates: string[] = [basePosixPath];

  const ext = path.posix.extname(basePosixPath).toLowerCase();
  const remapped = ESM_TS_EXTENSION_REMAP[ext];
  if (remapped !== undefined) {
    const stem = basePosixPath.slice(0, -ext.length);
    for (const altExt of remapped) {
      candidates.push(`${stem}${altExt}`);
    }
  } else {
    for (const probeExt of EXTENSION_PROBE_ORDER) {
      candidates.push(`${basePosixPath}${probeExt}`);
    }
  }

  for (const indexFile of INDEX_PROBE_ORDER) {
    candidates.push(
      basePosixPath === "." ? indexFile : `${basePosixPath}/${indexFile}`
    );
  }

  return candidates;
}

/**
 * Conservatively resolves a module import specifier against scanned repository module paths.
 * - Rejects paths escaping the project root (`../...`).
 * - Never traverses `node_modules`.
 * - Reports unresolved relative imports honestly instead of guessing.
 */
export function resolveModuleSpecifier(
  importerPosixPath: string,
  specifier: string,
  knownModulePaths: ReadonlySet<string>
): ModuleReference {
  const trimmed = specifier.trim();
  if (trimmed.length === 0) {
    return { specifier, resolvedPath: null, kind: "unresolved" };
  }

  if (isBuiltinSpecifier(trimmed)) {
    return { specifier: trimmed, resolvedPath: null, kind: "builtin" };
  }

  if (!isRelativeSpecifier(trimmed)) {
    return { specifier: trimmed, resolvedPath: null, kind: "package" };
  }

  const importerDir = path.posix.dirname(normalizePosixPath(importerPosixPath));
  const joined = path.posix.normalize(
    importerDir === "." ? trimmed : `${importerDir}/${trimmed}`
  );
  const normalized = normalizePosixPath(joined);

  if (normalized === ".." || normalized.startsWith("../") || path.posix.isAbsolute(normalized)) {
    return { specifier: trimmed, resolvedPath: null, kind: "unresolved" };
  }

  for (const candidate of buildCandidates(normalized)) {
    const cleanCandidate = normalizePosixPath(candidate);
    if (knownModulePaths.has(cleanCandidate)) {
      return {
        specifier: trimmed,
        resolvedPath: cleanCandidate,
        kind: "relative"
      };
    }
  }

  return { specifier: trimmed, resolvedPath: null, kind: "unresolved" };
}
