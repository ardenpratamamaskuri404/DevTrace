import { normalizePosixPath } from "./normalize.js";

const MAX_BRACE_ALTERNATIVES = 32;

/**
 * Expands a single non-nested `{a,b,c}` brace group into bounded concrete patterns.
 */
function expandBraces(pattern: string): string[] {
  const openIdx = pattern.indexOf("{");
  if (openIdx === -1) {
    return [pattern];
  }
  const closeIdx = pattern.indexOf("}", openIdx + 1);
  if (closeIdx === -1) {
    return [pattern];
  }

  const prefix = pattern.slice(0, openIdx);
  const body = pattern.slice(openIdx + 1, closeIdx);
  const suffix = pattern.slice(closeIdx + 1);
  const parts = body.split(",").slice(0, MAX_BRACE_ALTERNATIVES);

  const expanded: string[] = [];
  for (const part of parts) {
    expanded.push(`${prefix}${part}${suffix}`);
  }
  return expanded;
}

/**
 * Linear-time iterative single-segment wildcard matcher (`*` and `?`, no slash crossing).
 */
function matchSegment(segment: string, pattern: string): boolean {
  let sIdx = 0;
  let pIdx = 0;
  let starIdx = -1;
  let matchIdx = 0;

  while (sIdx < segment.length) {
    const pCh = pattern.charAt(pIdx);
    if (pIdx < pattern.length && (pCh === "?" || pCh === segment.charAt(sIdx))) {
      sIdx += 1;
      pIdx += 1;
    } else if (pIdx < pattern.length && pCh === "*") {
      starIdx = pIdx;
      matchIdx = sIdx;
      pIdx += 1;
    } else if (starIdx !== -1) {
      pIdx = starIdx + 1;
      matchIdx += 1;
      sIdx = matchIdx;
    } else {
      return false;
    }
  }

  while (pIdx < pattern.length && pattern.charAt(pIdx) === "*") {
    pIdx += 1;
  }

  return pIdx === pattern.length;
}

/**
 * Iterative segment-level glob matcher supporting `**`, `*`, and `?` in polynomial O(S*P) time
 * with zero regex backtracking (ReDoS-proof).
 */
function matchSegments(pathSegments: readonly string[], patSegments: readonly string[]): boolean {
  let pIdx = 0;
  let sIdx = 0;
  let globstarIdx = -1;
  let matchIdx = 0;

  while (sIdx < pathSegments.length) {
    const pat = patSegments[pIdx];
    const seg = pathSegments[sIdx];

    if (pat === "**") {
      globstarIdx = pIdx;
      matchIdx = sIdx;
      pIdx += 1;
    } else if (pat !== undefined && seg !== undefined && matchSegment(seg, pat)) {
      pIdx += 1;
      sIdx += 1;
    } else if (globstarIdx !== -1) {
      pIdx = globstarIdx + 1;
      matchIdx += 1;
      sIdx = matchIdx;
    } else {
      return false;
    }
  }

  while (pIdx < patSegments.length && patSegments[pIdx] === "**") {
    pIdx += 1;
  }

  return pIdx === patSegments.length;
}

/**
 * Matches a repository-relative POSIX path against a single glob pattern without ReDoS risk.
 */
export function matchGlobPattern(posixPath: string, pattern: string): boolean {
  const normPath = normalizePosixPath(posixPath);
  const normPattern = normalizePosixPath(pattern);
  if (normPattern.length === 0) {
    return false;
  }

  const pathSegments = normPath.split("/");
  for (const variant of expandBraces(normPattern)) {
    const patSegments = variant.split("/");
    if (matchSegments(pathSegments, patSegments)) {
      return true;
    }
  }

  return false;
}

export function matchesAnyGlob(posixPath: string, patterns: readonly string[]): boolean {
  for (const pattern of patterns) {
    if (matchGlobPattern(posixPath, pattern)) {
      return true;
    }
  }
  return false;
}
