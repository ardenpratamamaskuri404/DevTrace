import {
  sortChanges,
  type ChangedFile,
  type ChangeSource,
  type ChangeStatus
} from "../../domain/index.js";
import { normalizePosixPath } from "../../shared/paths/index.js";

function splitNulTokens(buffer: Buffer): string[] {
  if (buffer.length === 0) {
    return [];
  }
  const text = buffer.toString("utf8");
  const rawTokens = text.split("\0");
  // Drop single trailing empty element produced by NUL-terminated output
  if (rawTokens.length > 0 && rawTokens[rawTokens.length - 1] === "") {
    rawTokens.pop();
  }
  return rawTokens;
}

function mapSingleStatusCode(code: string): ChangeStatus {
  const lead = code.charAt(0).toUpperCase();
  switch (lead) {
    case "A":
      return "added";
    case "M":
    case "T":
      return "modified";
    case "D":
      return "deleted";
    case "R":
      return "renamed";
    case "C":
      return "copied";
    default:
      return "unknown";
  }
}

function classifyPorcelainXY(x: string, y: string): {
  readonly status: ChangeStatus;
  readonly source: ChangeSource;
} {
  if (x === "?" && y === "?") {
    return { status: "untracked", source: "working-tree" };
  }
  if (x === "!" && y === "!") {
    return { status: "unknown", source: "working-tree" };
  }

  const indexChanged = x !== " " && x !== "?";
  const worktreeChanged = y !== " " && y !== "?";
  const source: ChangeSource = indexChanged && !worktreeChanged ? "staged" : "working-tree";

  if (x === "R" || y === "R") {
    return { status: "renamed", source };
  }
  if (x === "C" || y === "C") {
    return { status: "copied", source };
  }
  if (x === "A" || y === "A") {
    return { status: "added", source };
  }
  if (x === "D" || y === "D") {
    return { status: "deleted", source };
  }
  if (x === "M" || y === "M" || x === "T" || y === "T") {
    return { status: "modified", source };
  }
  return { status: "unknown", source };
}

/**
 * Parses NUL-delimited `git status --porcelain=v1 -z` bytes into sorted `ChangedFile` entries.
 */
export function parsePorcelainStatusZ(
  buffer: Buffer,
  binaryPaths: ReadonlySet<string> = new Set()
): ChangedFile[] {
  const tokens = splitNulTokens(buffer);
  const results: ChangedFile[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const entry = tokens[i];
    if (entry === undefined || entry.length < 4) {
      continue;
    }

    const x = entry.charAt(0);
    const y = entry.charAt(1);
    const rawPath = entry.slice(3);
    const normalizedPath = normalizePosixPath(rawPath);
    const { status, source } = classifyPorcelainXY(x, y);

    let oldPath: string | undefined;
    if (x === "R" || x === "C" || y === "R" || y === "C") {
      const nextToken = tokens[i + 1];
      if (nextToken !== undefined) {
        oldPath = normalizePosixPath(nextToken);
        i += 1;
      }
    }

    results.push({
      path: normalizedPath,
      status,
      ...(oldPath !== undefined ? { oldPath } : {}),
      changeSource: source,
      binary: binaryPaths.has(normalizedPath)
    });
  }

  return sortChanges(results);
}

/**
 * Parses NUL-delimited `git diff --name-status -z` bytes into sorted `ChangedFile` entries.
 */
export function parseDiffNameStatusZ(
  buffer: Buffer,
  source: ChangeSource,
  binaryPaths: ReadonlySet<string> = new Set()
): ChangedFile[] {
  const tokens = splitNulTokens(buffer);
  const results: ChangedFile[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const statusCode = tokens[i];
    if (statusCode === undefined || statusCode.length === 0) {
      continue;
    }

    const status = mapSingleStatusCode(statusCode);
    if (status === "renamed" || status === "copied") {
      const rawOld = tokens[i + 1];
      const rawNew = tokens[i + 2];
      if (rawOld !== undefined && rawNew !== undefined) {
        const normNew = normalizePosixPath(rawNew);
        results.push({
          path: normNew,
          status,
          oldPath: normalizePosixPath(rawOld),
          changeSource: source,
          binary: binaryPaths.has(normNew)
        });
      }
      i += 2;
      continue;
    }

    const rawPath = tokens[i + 1];
    if (rawPath !== undefined) {
      const normPath = normalizePosixPath(rawPath);
      results.push({
        path: normPath,
        status,
        changeSource: source,
        binary: binaryPaths.has(normPath)
      });
    }
    i += 1;
  }

  return sortChanges(results);
}

/**
 * Parses NUL-delimited `git diff --numstat -z` bytes and returns POSIX paths flagged binary (`- -`).
 */
export function parseDiffNumStatBinaryPaths(buffer: Buffer): Set<string> {
  const tokens = splitNulTokens(buffer);
  const binaryPaths = new Set<string>();

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === undefined) {
      continue;
    }

    const parts = token.split("\t");
    if (parts.length < 3) {
      continue;
    }

    const added = parts[0] ?? "";
    const deleted = parts[1] ?? "";
    const inlinePath = parts.slice(2).join("\t");
    const isBinary = added === "-" && deleted === "-";

    if (inlinePath.length === 0) {
      // Rename/copy format in `--numstat -z`: `added\tdeleted\t\0oldPath\0newPath\0`
      const newPath = tokens[i + 2];
      if (isBinary && newPath !== undefined) {
        binaryPaths.add(normalizePosixPath(newPath));
      }
      i += 2;
    } else if (isBinary) {
      binaryPaths.add(normalizePosixPath(inlinePath));
    }
  }

  return binaryPaths;
}
