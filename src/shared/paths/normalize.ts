import path from "node:path";

const WINDOWS_RESERVED_SEGMENT_RE = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/i;

/**
 * Normalizes a path string to POSIX `/` separators without leading `./` or duplicate slashes.
 */
export function normalizePosixPath(inputPath: string): string {
  const replaced = inputPath.replaceAll("\\", "/").replace(/\/+/g, "/");
  const stripped = replaced.replace(/^\.\//, "");
  if (stripped.length > 1 && stripped.endsWith("/")) {
    return stripped.slice(0, -1);
  }
  return stripped;
}

/**
 * Checks whether any segment of a path matches a Windows reserved OS device name
 * (`CON`, `PRN`, `AUX`, `NUL`, `COM1`-`COM9`, `LPT1`-`LPT9`, with or without extensions).
 */
export function hasWindowsReservedDeviceName(inputPath: string): boolean {
  const normalized = inputPath.replaceAll("\\", "/");
  for (const rawSegment of normalized.split("/")) {
    const trimmed = rawSegment.replace(/[. ]+$/, "");
    if (trimmed.length > 0 && WINDOWS_RESERVED_SEGMENT_RE.test(trimmed)) {
      return true;
    }
  }
  return false;
}

/**
 * Verifies whether `candidatePath` is equal to or strictly inside `rootPath`,
 * handling Windows case-insensitivity and root drive trailing separators.
 */
export function isPathWithinRoot(
  rootPath: string,
  candidatePath: string,
  options: { readonly allowEqual?: boolean; readonly platform?: NodeJS.Platform } = {}
): boolean {
  const platform = options.platform ?? process.platform;
  const allowEqual = options.allowEqual ?? false;
  const sep = platform === "win32" ? "\\" : "/";

  const normRoot = platform === "win32" ? rootPath.toLowerCase() : rootPath;
  const normCandidate = platform === "win32" ? candidatePath.toLowerCase() : candidatePath;

  if (normCandidate === normRoot) {
    return allowEqual;
  }

  const rootPrefix = normRoot.endsWith(sep) ? normRoot : `${normRoot}${sep}`;
  return normCandidate.startsWith(rootPrefix);
}

/**
 * Computes a repository-relative POSIX path and returns `null` if the target escapes root.
 */
export function toPosixRelativePath(
  canonicalRoot: string,
  targetAbsolutePath: string
): string | null {
  if (!isPathWithinRoot(canonicalRoot, targetAbsolutePath, { allowEqual: true })) {
    return null;
  }
  const rel = path.relative(canonicalRoot, targetAbsolutePath);
  if (rel.length === 0) {
    return ".";
  }
  const posix = normalizePosixPath(rel);
  if (posix === ".." || posix.startsWith("../") || path.isAbsolute(posix)) {
    return null;
  }
  return posix;
}

/**
 * Returns true if the repository-relative path points to `.git` or anything inside `.git/`.
 */
export function isInsideGitDirectory(posixRelativePath: string): boolean {
  const normalized = normalizePosixPath(posixRelativePath).toLowerCase();
  return (
    normalized === ".git" ||
    normalized.startsWith(".git/") ||
    normalized.includes("/.git/") ||
    normalized.endsWith("/.git")
  );
}
