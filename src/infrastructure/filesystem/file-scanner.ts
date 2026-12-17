import type { Dirent } from "node:fs";
import { open, readdir } from "node:fs/promises";
import path from "node:path";
import {
  InterruptedError,
  compareCodeUnits,
  sortSkippedFiles,
  type SkippedFile
} from "../../domain/index.js";
import {
  DEFAULT_EXCLUDE_PATTERNS,
  DEFAULT_INCLUDE_PATTERNS,
  DEFAULT_MAX_FILE_SIZE_BYTES,
  HARD_MAX_FILE_SIZE_BYTES
} from "../../shared/config/index.js";
import {
  hasWindowsReservedDeviceName,
  isInsideGitDirectory,
  matchesAnyGlob,
  normalizePosixPath
} from "../../shared/paths/index.js";
import { isHardSecretDenylistedPath } from "../../shared/security/index.js";
import { verifyContainedPath } from "./path-containment.js";

export const DEFAULT_MAX_SCANNED_FILES = 5_000;
export const HARD_MAX_SCANNED_FILES = 20_000;

export const DEFAULT_MAX_TOTAL_BYTES = 64 * 1024 * 1024; // 64 MiB
export const HARD_MAX_TOTAL_BYTES = 128 * 1024 * 1024; // 128 MiB

export const DEFAULT_MAX_DIR_DEPTH = 20;
export const HARD_MAX_DIR_DEPTH = 40;

const BINARY_PROBE_BYTES = 8192;

export const SUPPORTED_SOURCE_EXTENSIONS: ReadonlySet<string> = new Set([
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".mts",
  ".cts"
]);

export interface ScannedFile {
  readonly path: string;
  readonly absolutePath: string;
  readonly sizeBytes: number;
  readonly content: string;
}

export interface ScanProjectOptions {
  readonly canonicalRoot: string;
  readonly include?: readonly string[];
  readonly exclude?: readonly string[];
  readonly maxFileSizeBytes?: number;
  readonly maxScannedFiles?: number;
  readonly maxTotalBytes?: number;
  readonly maxDirDepth?: number;
  readonly signal?: AbortSignal;
}

export interface ScanProjectResult {
  readonly files: readonly ScannedFile[];
  readonly skippedFiles: readonly SkippedFile[];
  readonly totalBytesRead: number;
  readonly warnings: readonly string[];
}

function clampBudget(value: number | undefined, fallback: number, hardCeiling: number): number {
  if (value === undefined) {
    return fallback;
  }
  return Math.max(1, Math.min(value, hardCeiling));
}

function isBinaryBuffer(buffer: Buffer, length: number): boolean {
  const limit = Math.min(length, BINARY_PROBE_BYTES);
  for (let i = 0; i < limit; i += 1) {
    if (buffer[i] === 0x00) {
      return true;
    }
  }
  return false;
}

async function readTextIfNonBinary(
  canonicalFilePath: string,
  expectedMaxBytes: number
): Promise<{ readonly binary: boolean; readonly content: string; readonly bytesRead: number }> {
  const handle = await open(canonicalFilePath, "r");
  try {
    const chunks: Buffer[] = [];
    let total = 0;
    const probeBuf = Buffer.allocUnsafe(Math.min(BINARY_PROBE_BYTES, expectedMaxBytes));
    const first = await handle.read(probeBuf, 0, probeBuf.length, 0);

    if (first.bytesRead === 0) {
      return { binary: false, content: "", bytesRead: 0 };
    }
    if (isBinaryBuffer(probeBuf, first.bytesRead)) {
      return { binary: true, content: "", bytesRead: first.bytesRead };
    }

    chunks.push(probeBuf.subarray(0, first.bytesRead));
    total += first.bytesRead;

    while (total < expectedMaxBytes) {
      const remaining = expectedMaxBytes - total;
      const buf = Buffer.allocUnsafe(Math.min(65536, remaining));
      const res = await handle.read(buf, 0, buf.length, total);
      if (res.bytesRead === 0) {
        break;
      }
      chunks.push(buf.subarray(0, res.bytesRead));
      total += res.bytesRead;
    }

    return {
      binary: false,
      content: Buffer.concat(chunks, total).toString("utf8"),
      bytesRead: total
    };
  } finally {
    await handle.close();
  }
}

function isDirectoryExcluded(posixDirPath: string, excludePatterns: readonly string[]): boolean {
  if (isInsideGitDirectory(posixDirPath)) {
    return true;
  }
  return (
    matchesAnyGlob(posixDirPath, excludePatterns) ||
    matchesAnyGlob(`${posixDirPath}/__probe__`, excludePatterns)
  );
}

function checkAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted === true) {
    throw new InterruptedError("File scan interrupted by user.");
  }
}

/**
 * Deterministically walks `canonicalRoot` enforcing:
 * - Hard secret-file denylist (never opened/read even if matched by `--include`)
 * - `lstat` + `realpath` containment and Windows reserved device-name guards
 * - Binary detection, per-file size cap, and aggregate scan budgets
 */
export async function scanProjectFiles(options: ScanProjectOptions): Promise<ScanProjectResult> {
  const includePatterns = options.include ?? DEFAULT_INCLUDE_PATTERNS;
  const excludePatterns = options.exclude ?? DEFAULT_EXCLUDE_PATTERNS;
  const maxFileSizeBytes = clampBudget(
    options.maxFileSizeBytes,
    DEFAULT_MAX_FILE_SIZE_BYTES,
    HARD_MAX_FILE_SIZE_BYTES
  );
  const maxScannedFiles = clampBudget(
    options.maxScannedFiles,
    DEFAULT_MAX_SCANNED_FILES,
    HARD_MAX_SCANNED_FILES
  );
  const maxTotalBytes = clampBudget(
    options.maxTotalBytes,
    DEFAULT_MAX_TOTAL_BYTES,
    HARD_MAX_TOTAL_BYTES
  );
  const maxDirDepth = clampBudget(
    options.maxDirDepth,
    DEFAULT_MAX_DIR_DEPTH,
    HARD_MAX_DIR_DEPTH
  );

  const files: ScannedFile[] = [];
  const skippedFiles: SkippedFile[] = [];
  const warnings: string[] = [];
  let totalBytesRead = 0;

  async function walk(currentDir: string, relativePrefix: string, depth: number): Promise<void> {
    checkAborted(options.signal);
    if (depth > maxDirDepth) {
      skippedFiles.push({ path: relativePrefix || ".", reason: "budget-exceeded" });
      warnings.push(`Directory depth limit (${String(maxDirDepth)}) reached at "${relativePrefix}".`);
      return;
    }

    let entries: Dirent[];
    try {
      entries = await readdir(currentDir, { withFileTypes: true });
    } catch {
      skippedFiles.push({ path: relativePrefix || ".", reason: "permission-error" });
      return;
    }

    entries.sort((a, b) => compareCodeUnits(a.name, b.name));

    for (const entry of entries) {
      checkAborted(options.signal);

      const relPath = normalizePosixPath(
        relativePrefix.length > 0 ? `${relativePrefix}/${entry.name}` : entry.name
      );

      if (hasWindowsReservedDeviceName(relPath)) {
        skippedFiles.push({ path: relPath, reason: "reserved-name" });
        continue;
      }

      if (entry.isSymbolicLink()) {
        skippedFiles.push({ path: relPath, reason: "symlink-blocked" });
        continue;
      }

      if (entry.isDirectory()) {
        if (isDirectoryExcluded(relPath, excludePatterns)) {
          continue;
        }
        const dirCheck = await verifyContainedPath(options.canonicalRoot, relPath);
        if (!dirCheck.ok) {
          skippedFiles.push({ path: relPath, reason: dirCheck.reason });
          continue;
        }
        await walk(dirCheck.canonicalPath, dirCheck.posixRelativePath, depth + 1);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      // Security priority #1: Hard secret denylist BEFORE any include/exclude or file read!
      if (isHardSecretDenylistedPath(relPath)) {
        skippedFiles.push({ path: relPath, reason: "secret-denylist" });
        continue;
      }

      if (isInsideGitDirectory(relPath) || matchesAnyGlob(relPath, excludePatterns)) {
        skippedFiles.push({ path: relPath, reason: "excluded-glob" });
        continue;
      }

      if (!matchesAnyGlob(relPath, includePatterns)) {
        continue;
      }

      const ext = path.extname(entry.name).toLowerCase();
      if (!SUPPORTED_SOURCE_EXTENSIONS.has(ext)) {
        skippedFiles.push({ path: relPath, reason: "unsupported-extension" });
        continue;
      }

      const check = await verifyContainedPath(options.canonicalRoot, relPath);
      if (!check.ok) {
        skippedFiles.push({ path: relPath, reason: check.reason });
        continue;
      }

      if (check.stats.size > maxFileSizeBytes) {
        skippedFiles.push({ path: check.posixRelativePath, reason: "oversized" });
        continue;
      }

      if (files.length >= maxScannedFiles || totalBytesRead + check.stats.size > maxTotalBytes) {
        skippedFiles.push({ path: check.posixRelativePath, reason: "budget-exceeded" });
        continue;
      }

      try {
        const readResult = await readTextIfNonBinary(check.canonicalPath, maxFileSizeBytes);
        totalBytesRead += readResult.bytesRead;
        if (readResult.binary) {
          skippedFiles.push({ path: check.posixRelativePath, reason: "binary" });
          continue;
        }
        files.push({
          path: check.posixRelativePath,
          absolutePath: check.canonicalPath,
          sizeBytes: check.stats.size,
          content: readResult.content
        });
      } catch {
        skippedFiles.push({ path: check.posixRelativePath, reason: "permission-error" });
      }
    }
  }

  await walk(options.canonicalRoot, "", 0);

  return {
    files,
    skippedFiles: sortSkippedFiles(skippedFiles),
    totalBytesRead,
    warnings
  };
}
