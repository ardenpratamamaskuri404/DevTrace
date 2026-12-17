import { compareCodeUnits, type ExportDiffRecord } from "../../domain/index.js";
import { SUPPORTED_SOURCE_EXTENSIONS } from "../../infrastructure/filesystem/index.js";
import { readFileAtGitRef } from "../../infrastructure/git/index.js";
import { parseJsTsSource, type ParsedModuleInfo } from "../../infrastructure/parsers/index.js";
import { normalizePosixPath, toPosixRelativePath } from "../../shared/paths/index.js";
import { isHardSecretDenylistedPath } from "../../shared/security/index.js";

export interface ComputeExportDiffsInput {
  readonly gitTopLevel: string | null;
  readonly canonicalRoot: string;
  readonly baseRef: string | null;
  readonly targetRef: string | null;
  readonly changes: readonly { readonly path: string; readonly status: string }[];
  readonly parsedByPath: ReadonlyMap<string, ParsedModuleInfo>;
  readonly maxFileSizeBytes: number;
  readonly signal?: AbortSignal;
}

function hasSupportedExtension(posixPath: string): boolean {
  const dot = posixPath.lastIndexOf(".");
  if (dot === -1) {
    return false;
  }
  return SUPPORTED_SOURCE_EXTENSIONS.has(posixPath.slice(dot).toLowerCase());
}

function toGitRepoPath(
  gitTopLevel: string,
  canonicalRoot: string,
  projectRelPath: string
): string {
  const relSub = toPosixRelativePath(gitTopLevel, canonicalRoot);
  if (relSub === null || relSub === ".") {
    return normalizePosixPath(projectRelPath);
  }
  return normalizePosixPath(`${relSub}/${projectRelPath}`);
}

/**
 * Compares top-level static JS/TS export symbol sets between `baseRef` and the target/working-tree.
 */
export async function computeExportDiffs(
  params: ComputeExportDiffsInput
): Promise<ExportDiffRecord[]> {
  if (params.gitTopLevel === null || params.baseRef === null) {
    return [];
  }

  const diffs: ExportDiffRecord[] = [];
  for (const item of params.changes) {
    if (
      (item.status !== "modified" && item.status !== "deleted") ||
      !hasSupportedExtension(item.path) ||
      isHardSecretDenylistedPath(item.path)
    ) {
      continue;
    }

    const gitPath = toGitRepoPath(params.gitTopLevel, params.canonicalRoot, item.path);
    const queryOpts = {
      cwd: params.gitTopLevel,
      ...(params.signal !== undefined ? { signal: params.signal } : {})
    };
    const baseSource = await readFileAtGitRef(
      queryOpts,
      params.baseRef,
      gitPath,
      params.maxFileSizeBytes
    );
    if (baseSource === null) {
      continue;
    }

    const baseParsed = parseJsTsSource({ filePath: item.path, content: baseSource });
    const baseExports = new Set(baseParsed.exports.map((e) => e.name));

    let currentExports = new Set<string>();
    if (item.status !== "deleted") {
      if (params.targetRef !== null) {
        const targetSource = await readFileAtGitRef(
          queryOpts,
          params.targetRef,
          gitPath,
          params.maxFileSizeBytes
        );
        if (targetSource !== null) {
          const targetParsed = parseJsTsSource({ filePath: item.path, content: targetSource });
          currentExports = new Set(targetParsed.exports.map((e) => e.name));
        }
      } else {
        const currentMod = params.parsedByPath.get(item.path);
        if (currentMod !== undefined) {
          currentExports = new Set(currentMod.exports.map((e) => e.name));
        }
      }
    }

    const removedExports = [...baseExports]
      .filter((name) => !currentExports.has(name))
      .sort(compareCodeUnits);
    const addedExports = [...currentExports]
      .filter((name) => !baseExports.has(name))
      .sort(compareCodeUnits);

    if (removedExports.length > 0 || addedExports.length > 0) {
      diffs.push({ path: item.path, addedExports, removedExports });
    }
  }

  return diffs;
}
