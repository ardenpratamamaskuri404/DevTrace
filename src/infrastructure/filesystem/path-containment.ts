import type { Stats } from "node:fs";
import { lstat, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { RepositoryError, type SkippedReason } from "../../domain/index.js";
import {
  hasWindowsReservedDeviceName,
  isPathWithinRoot,
  normalizePosixPath,
  toPosixRelativePath
} from "../../shared/paths/index.js";
import {
  isPlainObject,
  parseSafeJson,
  redactSecrets,
  sanitizeSingleLineText
} from "../../shared/security/index.js";

const MAX_PACKAGE_JSON_BYTES = 256 * 1024;

export interface ResolvedProjectRoot {
  readonly canonicalRoot: string;
  readonly projectName: string;
  readonly inputWasFile: boolean;
  readonly initialRelativeFile?: string;
}

export type ContainedPathResult =
  | {
      readonly ok: true;
      readonly canonicalPath: string;
      readonly posixRelativePath: string;
      readonly stats: Stats;
    }
  | {
      readonly ok: false;
      readonly reason: SkippedReason;
      readonly posixRelativePath: string;
    };

async function readSanitizedProjectName(canonicalRoot: string): Promise<string> {
  const fallback = sanitizeSingleLineText(path.basename(canonicalRoot)) || "project";
  const pkgPath = path.join(canonicalRoot, "package.json");

  try {
    const stats = await lstat(pkgPath);
    if (stats.isSymbolicLink() || !stats.isFile() || stats.size > MAX_PACKAGE_JSON_BYTES) {
      return fallback;
    }
    const pkgReal = await realpath(pkgPath);
    if (!isPathWithinRoot(canonicalRoot, pkgReal)) {
      return fallback;
    }
    const raw = await readFile(pkgReal, "utf8");
    const parsed = parseSafeJson(raw, {
      maxBytes: MAX_PACKAGE_JSON_BYTES,
      maxDepth: 16,
      sourceLabel: "package.json"
    });
    if (isPlainObject(parsed) && typeof parsed.name === "string") {
      const cleaned = sanitizeSingleLineText(redactSecrets(parsed.name));
      if (cleaned.length > 0) {
        return cleaned;
      }
    }
  } catch {
    return fallback;
  }

  return fallback;
}

/**
 * Resolves and canonicalizes (`realpath`) the supplied project directory or file path.
 * Throws `RepositoryError` (exit code 3) if inaccessible or invalid.
 */
export async function resolveProjectRoot(inputPath: string): Promise<ResolvedProjectRoot> {
  const safeDisplay = sanitizeSingleLineText(inputPath);
  if (inputPath.trim().length === 0) {
    throw new RepositoryError("Project path must not be empty.");
  }
  if (hasWindowsReservedDeviceName(inputPath)) {
    throw new RepositoryError(
      `Refusing Windows reserved device name in project path "${safeDisplay}".`
    );
  }

  const absoluteInput = path.resolve(inputPath);
  let stats: Stats;
  try {
    stats = await lstat(absoluteInput);
  } catch {
    throw new RepositoryError(`Project path does not exist or is not accessible: "${safeDisplay}".`);
  }

  let canonicalInput: string;
  try {
    canonicalInput = await realpath(absoluteInput);
  } catch {
    throw new RepositoryError(`Unable to canonicalize project path "${safeDisplay}".`);
  }

  if (stats.isSymbolicLink()) {
    // Re-check resolved target type after canonicalizing user-supplied root path
    try {
      stats = await lstat(canonicalInput);
    } catch {
      throw new RepositoryError(`Unable to inspect canonical project path "${safeDisplay}".`);
    }
  }

  if (stats.isDirectory()) {
    const projectName = await readSanitizedProjectName(canonicalInput);
    return {
      canonicalRoot: canonicalInput,
      projectName,
      inputWasFile: false
    };
  }

  if (stats.isFile()) {
    const parentRoot = await realpath(path.dirname(canonicalInput));
    const rel = toPosixRelativePath(parentRoot, canonicalInput);
    if (rel === null) {
      throw new RepositoryError(`Unable to contain file "${safeDisplay}" within parent directory.`);
    }
    const projectName = await readSanitizedProjectName(parentRoot);
    return {
      canonicalRoot: parentRoot,
      projectName,
      inputWasFile: true,
      initialRelativeFile: rel
    };
  }

  throw new RepositoryError(`Project path must be a directory or regular file: "${safeDisplay}".`);
}

/**
 * Verifies that `candidatePath` stays strictly within `canonicalRoot` without
 * following symlinks, Windows directory junctions, or reserved device names.
 */
export async function verifyContainedPath(
  canonicalRoot: string,
  candidatePath: string
): Promise<ContainedPathResult> {
  const absoluteCandidate = path.resolve(canonicalRoot, candidatePath);
  const tentativeRel =
    toPosixRelativePath(canonicalRoot, absoluteCandidate) ??
    normalizePosixPath(path.relative(canonicalRoot, absoluteCandidate));

  if (hasWindowsReservedDeviceName(candidatePath) || hasWindowsReservedDeviceName(tentativeRel)) {
    return { ok: false, reason: "reserved-name", posixRelativePath: tentativeRel };
  }

  if (!isPathWithinRoot(canonicalRoot, absoluteCandidate)) {
    return { ok: false, reason: "symlink-blocked", posixRelativePath: tentativeRel };
  }

  let stats: Stats;
  try {
    stats = await lstat(absoluteCandidate);
  } catch {
    return { ok: false, reason: "permission-error", posixRelativePath: tentativeRel };
  }

  if (stats.isSymbolicLink()) {
    return { ok: false, reason: "symlink-blocked", posixRelativePath: tentativeRel };
  }

  let canonicalTarget: string;
  try {
    canonicalTarget = await realpath(absoluteCandidate);
  } catch {
    return { ok: false, reason: "permission-error", posixRelativePath: tentativeRel };
  }

  const posixRelativePath = toPosixRelativePath(canonicalRoot, canonicalTarget);
  if (posixRelativePath === null || posixRelativePath === ".") {
    return { ok: false, reason: "symlink-blocked", posixRelativePath: tentativeRel };
  }

  return {
    ok: true,
    canonicalPath: canonicalTarget,
    posixRelativePath,
    stats
  };
}
