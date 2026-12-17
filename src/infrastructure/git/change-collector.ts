import path from "node:path";
import {
  RepositoryError,
  sortChanges,
  type ChangedFile,
  type ScopeKind
} from "../../domain/index.js";
import { normalizePosixPath, toPosixRelativePath } from "../../shared/paths/index.js";
import {
  parseDiffNameStatusZ,
  parseDiffNumStatBinaryPaths,
  parsePorcelainStatusZ
} from "./change-parser.js";
import {
  detectGitRepository,
  getDiffNameStatusZ,
  getDiffNumStatZ,
  getStatusPorcelainZ,
  hasHeadCommit,
  verifyGitCommitRef
} from "./git-queries.js";

export type CollectChangeMode = "working-tree" | "staged" | "commit-range";

export interface CollectChangesOptions {
  readonly canonicalRoot: string;
  readonly mode: CollectChangeMode;
  readonly baseRef?: string;
  readonly targetRef?: string;
  readonly requireGit?: boolean;
  readonly signal?: AbortSignal;
}

export interface CollectedChangesResult {
  readonly gitRepository: boolean;
  readonly gitTopLevel: string | null;
  readonly scopeKind: ScopeKind;
  readonly base: string | null;
  readonly target: string | null;
  readonly changes: readonly ChangedFile[];
  readonly warnings: readonly string[];
}

function rebaseToProjectRoot(
  changes: readonly ChangedFile[],
  gitTopLevel: string,
  canonicalRoot: string
): ChangedFile[] {
  const relSubdir = toPosixRelativePath(gitTopLevel, canonicalRoot);
  if (relSubdir === null || relSubdir === ".") {
    return sortChanges(changes);
  }

  const prefix = `${normalizePosixPath(relSubdir)}/`;
  const rebased: ChangedFile[] = [];

  for (const item of changes) {
    if (!item.path.startsWith(prefix)) {
      continue;
    }
    const localPath = item.path.slice(prefix.length);
    const localOldPath =
      item.oldPath !== undefined && item.oldPath.startsWith(prefix)
        ? item.oldPath.slice(prefix.length)
        : item.oldPath;
    rebased.push({
      ...item,
      path: localPath,
      ...(localOldPath !== undefined ? { oldPath: localOldPath } : {})
    });
  }

  return sortChanges(rebased);
}

function mergeWorkingTreeWithUntracked(
  trackedDiff: readonly ChangedFile[],
  statusEntries: readonly ChangedFile[]
): ChangedFile[] {
  const byPath = new Map<string, ChangedFile>();
  for (const item of trackedDiff) {
    byPath.set(item.path, item);
  }
  for (const item of statusEntries) {
    if (item.status === "untracked" && !byPath.has(item.path)) {
      byPath.set(item.path, item);
    }
  }
  return sortChanges([...byPath.values()]);
}

/**
 * Collects and normalizes repository changes for working-tree, staged, commit-range,
 * or non-Git snapshot scopes.
 */
export async function collectRepositoryChanges(
  options: CollectChangesOptions
): Promise<CollectedChangesResult> {
  const queryOpts = {
    cwd: options.canonicalRoot,
    ...(options.signal !== undefined ? { signal: options.signal } : {})
  };
  const detection = await detectGitRepository(queryOpts);

  if (!detection.gitAvailable) {
    if (options.requireGit === true) {
      throw new RepositoryError("Git executable was not found in PATH.");
    }
    return {
      gitRepository: false,
      gitTopLevel: null,
      scopeKind: "snapshot",
      base: null,
      target: null,
      changes: [],
      warnings: ["Git executable not found; running in non-Git snapshot mode."]
    };
  }

  if (!detection.isGitRepository || detection.topLevelPath === null) {
    if (options.requireGit === true) {
      throw new RepositoryError(
        `Target path "${path.basename(options.canonicalRoot)}" is not a Git repository.`
      );
    }
    return {
      gitRepository: false,
      gitTopLevel: null,
      scopeKind: "snapshot",
      base: null,
      target: null,
      changes: [],
      warnings: ["Not a Git repository; running in non-Git snapshot mode."]
    };
  }

  const topLevel = detection.topLevelPath;
  const repoQueryOpts = {
    cwd: topLevel,
    ...(options.signal !== undefined ? { signal: options.signal } : {})
  };

  if (options.mode === "commit-range") {
    const baseRef = options.baseRef;
    const targetRef = options.targetRef;
    if (baseRef === undefined || targetRef === undefined) {
      throw new RepositoryError("Both base and target references are required for commit-range comparison.");
    }
    await verifyGitCommitRef(repoQueryOpts, baseRef);
    await verifyGitCommitRef(repoQueryOpts, targetRef);

    const [nameBuf, numBuf] = await Promise.all([
      getDiffNameStatusZ({ ...repoQueryOpts, baseRef, targetRef }),
      getDiffNumStatZ({ ...repoQueryOpts, baseRef, targetRef })
    ]);
    const binaries = parseDiffNumStatBinaryPaths(numBuf);
    const changes = parseDiffNameStatusZ(nameBuf, "commit-range", binaries);

    return {
      gitRepository: true,
      gitTopLevel: topLevel,
      scopeKind: "commit-range",
      base: baseRef,
      target: targetRef,
      changes: rebaseToProjectRoot(changes, topLevel, options.canonicalRoot),
      warnings: []
    };
  }

  const headExists = await hasHeadCommit(repoQueryOpts);

  if (options.mode === "staged") {
    const baseRef = options.baseRef ?? "HEAD";
    if (!headExists) {
      if (options.baseRef !== undefined || options.requireGit === true) {
        throw new RepositoryError(
          `Git reference "${baseRef}" cannot be resolved in a repository without commits.`
        );
      }
      const statusBuf = await getStatusPorcelainZ(repoQueryOpts);
      const stagedOnly = parsePorcelainStatusZ(statusBuf).filter(
        (entry) => entry.changeSource === "staged"
      );
      return {
        gitRepository: true,
        gitTopLevel: topLevel,
        scopeKind: "staged",
        base: null,
        target: null,
        changes: rebaseToProjectRoot(stagedOnly, topLevel, options.canonicalRoot),
        warnings: ["Repository has no HEAD commit yet; listing newly staged files."]
      };
    }

    await verifyGitCommitRef(repoQueryOpts, baseRef);
    const [nameBuf, numBuf] = await Promise.all([
      getDiffNameStatusZ({ ...repoQueryOpts, baseRef, staged: true }),
      getDiffNumStatZ({ ...repoQueryOpts, baseRef, staged: true })
    ]);
    const binaries = parseDiffNumStatBinaryPaths(numBuf);
    const changes = parseDiffNameStatusZ(nameBuf, "staged", binaries);

    return {
      gitRepository: true,
      gitTopLevel: topLevel,
      scopeKind: "staged",
      base: baseRef,
      target: null,
      changes: rebaseToProjectRoot(changes, topLevel, options.canonicalRoot),
      warnings: []
    };
  }

  // Working-tree mode
  if (!headExists) {
    if (options.baseRef !== undefined || options.requireGit === true) {
      const requestedRef = options.baseRef ?? "HEAD";
      throw new RepositoryError(
        `Git reference "${requestedRef}" cannot be resolved in a repository without commits.`
      );
    }
    const statusBuf = await getStatusPorcelainZ(repoQueryOpts);
    const changes = parsePorcelainStatusZ(statusBuf);
    return {
      gitRepository: true,
      gitTopLevel: topLevel,
      scopeKind: "working-tree",
      base: null,
      target: null,
      changes: rebaseToProjectRoot(changes, topLevel, options.canonicalRoot),
      warnings: ["Repository has no HEAD commit yet; inspecting working-tree status."]
    };
  }

  const baseRef = options.baseRef ?? "HEAD";
  await verifyGitCommitRef(repoQueryOpts, baseRef);
  const [nameBuf, numBuf, statusBuf] = await Promise.all([
    getDiffNameStatusZ({ ...repoQueryOpts, baseRef }),
    getDiffNumStatZ({ ...repoQueryOpts, baseRef }),
    getStatusPorcelainZ(repoQueryOpts)
  ]);
  const binaries = parseDiffNumStatBinaryPaths(numBuf);
  const trackedDiff = parseDiffNameStatusZ(nameBuf, "working-tree", binaries);
  const statusEntries = parsePorcelainStatusZ(statusBuf, binaries);
  const merged = mergeWorkingTreeWithUntracked(trackedDiff, statusEntries);

  return {
    gitRepository: true,
    gitTopLevel: topLevel,
    scopeKind: "working-tree",
    base: baseRef,
    target: null,
    changes: rebaseToProjectRoot(merged, topLevel, options.canonicalRoot),
    warnings: []
  };
}
