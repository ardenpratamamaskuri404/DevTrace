import { randomBytes } from "node:crypto";
import { lstat, open, realpath, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { ReportIoError } from "../../domain/index.js";
import {
  hasWindowsReservedDeviceName,
  isInsideGitDirectory,
  normalizePosixPath
} from "../../shared/paths/index.js";
import { sanitizeSingleLineText } from "../../shared/security/index.js";

export interface SafeOutputWriteOptions {
  readonly outputPath: string;
  readonly content: string;
  readonly force?: boolean;
}

function isErrnoCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === code
  );
}

/**
 * Atomically writes report output while enforcing DevTrace's file-write protections:
 * - Refuses Windows OS-reserved device names (`CON`, `NUL`, etc.).
 * - Refuses writing into `.git` or `.git/*` (even with `--force`).
 * - Refuses writing through symbolic links or Windows junctions (even with `--force`).
 * - Refuses overwriting existing files unless `force === true`.
 */
export async function writeSafeOutputFile(options: SafeOutputWriteOptions): Promise<string> {
  const trimmed = options.outputPath.trim();
  if (trimmed.length === 0) {
    throw new ReportIoError("Output file path cannot be empty.");
  }

  const normalizedInput = normalizePosixPath(trimmed);
  if (hasWindowsReservedDeviceName(normalizedInput)) {
    throw new ReportIoError(
      `Refusing to write to OS-reserved device name "${sanitizeSingleLineText(trimmed)}".`
    );
  }
  if (isInsideGitDirectory(normalizedInput)) {
    throw new ReportIoError("Refusing to write output inside a .git directory.");
  }

  const resolved = path.resolve(trimmed);
  if (isInsideGitDirectory(normalizePosixPath(resolved))) {
    throw new ReportIoError("Refusing to write output inside a .git directory.");
  }

  const parentDir = path.dirname(resolved);
  let parentStat;
  try {
    parentStat = await lstat(parentDir);
  } catch {
    throw new ReportIoError(
      `Output directory does not exist or cannot be accessed: "${sanitizeSingleLineText(parentDir)}".`
    );
  }

  if (parentStat.isSymbolicLink()) {
    throw new ReportIoError("Refusing to write output through a symbolic link directory.");
  }
  if (!parentStat.isDirectory()) {
    throw new ReportIoError("Output parent path is not a directory.");
  }

  const realParent = await realpath(parentDir);
  if (isInsideGitDirectory(normalizePosixPath(realParent))) {
    throw new ReportIoError("Refusing to write output inside a .git directory.");
  }

  const finalPath = path.join(realParent, path.basename(resolved));
  let targetExists = false;
  try {
    const existingStat = await lstat(finalPath);
    if (existingStat.isSymbolicLink()) {
      throw new ReportIoError("Refusing to write output through a symbolic link.");
    }
    if (!existingStat.isFile()) {
      throw new ReportIoError("Output path refers to a directory or special file.");
    }
    targetExists = true;
  } catch (error: unknown) {
    if (error instanceof ReportIoError) {
      throw error;
    }
    if (!isErrnoCode(error, "ENOENT")) {
      throw new ReportIoError(
        `Unable to inspect output path "${sanitizeSingleLineText(trimmed)}".`
      );
    }
  }

  if (targetExists && options.force !== true) {
    throw new ReportIoError(
      `Output file "${sanitizeSingleLineText(trimmed)}" already exists. Pass --force to overwrite.`
    );
  }

  if (options.force !== true) {
    try {
      const handle = await open(finalPath, "wx", 0o600);
      try {
        await handle.writeFile(options.content, "utf8");
      } finally {
        await handle.close();
      }
      return finalPath;
    } catch (error: unknown) {
      if (isErrnoCode(error, "EEXIST")) {
        throw new ReportIoError(
          `Output file "${sanitizeSingleLineText(trimmed)}" already exists. Pass --force to overwrite.`
        );
      }
      throw new ReportIoError(
        `Failed to write output file "${sanitizeSingleLineText(trimmed)}".`
      );
    }
  }

  const tempName = `.devtrace-tmp-${String(process.pid)}-${randomBytes(8).toString("hex")}`;
  const tempPath = path.join(realParent, tempName);

  try {
    const handle = await open(tempPath, "wx", 0o600);
    try {
      await handle.writeFile(options.content, "utf8");
    } finally {
      await handle.close();
    }

    // Re-verify target has not been swapped for a symlink before atomic rename.
    try {
      const recheck = await lstat(finalPath);
      if (recheck.isSymbolicLink()) {
        throw new ReportIoError("Refusing to overwrite a symbolic link.");
      }
    } catch (error: unknown) {
      if (error instanceof ReportIoError) {
        throw error;
      }
      if (!isErrnoCode(error, "ENOENT")) {
        throw new ReportIoError("Unable to verify output target before atomic replace.");
      }
    }

    await rename(tempPath, finalPath);
    return finalPath;
  } catch (error: unknown) {
    await unlink(tempPath).catch(() => undefined);
    if (error instanceof ReportIoError) {
      throw error;
    }
    throw new ReportIoError(
      `Failed to atomically write output file "${sanitizeSingleLineText(trimmed)}".`
    );
  }
}
