import { realpath } from "node:fs/promises";
import { RepositoryError, ValidationError } from "../../domain/index.js";
import { hasWindowsReservedDeviceName, normalizePosixPath } from "../../shared/paths/index.js";
import { isHardSecretDenylistedPath } from "../../shared/security/index.js";
import {
  execSafeGit,
  validateSafeGitRef,
  type SafeGitExecOptions
} from "./git-runner.js";

export interface GitRepositoryDetection {
  readonly gitAvailable: boolean;
  readonly isGitRepository: boolean;
  readonly topLevelPath: string | null;
}

export interface GitQueryOptions {
  readonly cwd: string;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

function toExecOptions(
  opts: GitQueryOptions,
  extra: Partial<SafeGitExecOptions> = {}
): SafeGitExecOptions {
  return {
    cwd: opts.cwd,
    ...(opts.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}),
    ...(opts.signal !== undefined ? { signal: opts.signal } : {}),
    ...extra
  };
}

/**
 * Checks whether `git` is installed and whether `cwd` belongs to a Git work tree.
 */
export async function detectGitRepository(
  options: GitQueryOptions
): Promise<GitRepositoryDetection> {
  try {
    const result = await execSafeGit(
      ["rev-parse", "--show-toplevel"],
      toExecOptions(options, { allowNonZeroExit: true })
    );
    if (result.exitCode !== 0) {
      return { gitAvailable: true, isGitRepository: false, topLevelPath: null };
    }
    const rawTop = result.stdout.toString("utf8").trim();
    if (rawTop.length === 0) {
      return { gitAvailable: true, isGitRepository: false, topLevelPath: null };
    }
    const canonicalTop = await realpath(rawTop);
    return { gitAvailable: true, isGitRepository: true, topLevelPath: canonicalTop };
  } catch (error) {
    if (error instanceof RepositoryError && error.message.includes("not found in PATH")) {
      return { gitAvailable: false, isGitRepository: false, topLevelPath: null };
    }
    throw error;
  }
}

export async function verifyGitCommitRef(
  options: GitQueryOptions,
  ref: string
): Promise<string> {
  const safeRef = validateSafeGitRef(ref);
  const res = await execSafeGit(
    ["rev-parse", "--verify", "--end-of-options", `${safeRef}^{commit}`],
    toExecOptions(options)
  );
  return res.stdout.toString("utf8").trim();
}

export async function hasHeadCommit(options: GitQueryOptions): Promise<boolean> {
  const res = await execSafeGit(
    ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"],
    toExecOptions(options, { allowNonZeroExit: true })
  );
  return res.exitCode === 0;
}

/**
 * Returns raw NUL-delimited `git status --porcelain=v1 -z --untracked-files=all` bytes.
 */
export async function getStatusPorcelainZ(options: GitQueryOptions): Promise<Buffer> {
  const res = await execSafeGit(
    ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--"],
    toExecOptions(options)
  );
  return res.stdout;
}

export interface GitDiffQueryOptions extends GitQueryOptions {
  readonly baseRef: string;
  readonly targetRef?: string;
  readonly staged?: boolean;
}

function buildDiffArgs(
  modeFlag: "--name-status" | "--numstat",
  options: GitDiffQueryOptions
): string[] {
  const safeBase = validateSafeGitRef(options.baseRef);
  const args = [
    "diff",
    "--no-ext-diff",
    "--no-textconv",
    "--find-renames",
    modeFlag,
    "-z"
  ];

  if (options.staged === true) {
    args.push("--cached", "--end-of-options", safeBase, "--");
    return args;
  }

  if (options.targetRef !== undefined) {
    const safeTarget = validateSafeGitRef(options.targetRef);
    args.push("--end-of-options", safeBase, safeTarget, "--");
    return args;
  }

  args.push("--end-of-options", safeBase, "--");
  return args;
}

export async function getDiffNameStatusZ(options: GitDiffQueryOptions): Promise<Buffer> {
  const args = buildDiffArgs("--name-status", options);
  const res = await execSafeGit(args, toExecOptions(options));
  return res.stdout;
}

export async function getDiffNumStatZ(options: GitDiffQueryOptions): Promise<Buffer> {
  const args = buildDiffArgs("--numstat", options);
  const res = await execSafeGit(args, toExecOptions(options));
  return res.stdout;
}

/**
 * Reads a file's content at a specific Git ref (`git show`), enforcing the hard secret denylist
 * and rejecting traversal or Windows reserved device names before spawning Git.
 */
export async function readFileAtGitRef(
  options: GitQueryOptions,
  ref: string,
  posixRelativePath: string,
  maxBytes = 1_048_576
): Promise<string | null> {
  const safeRef = validateSafeGitRef(ref);
  const normPath = normalizePosixPath(posixRelativePath);

  if (
    normPath.length === 0 ||
    normPath.startsWith("-") ||
    normPath === ".." ||
    normPath.startsWith("../") ||
    normPath.includes("/../") ||
    hasWindowsReservedDeviceName(normPath)
  ) {
    throw new ValidationError("Invalid repository-relative path for Git object read.");
  }

  if (isHardSecretDenylistedPath(normPath)) {
    return null;
  }

  const res = await execSafeGit(
    ["show", "--no-ext-diff", "--no-textconv", `${safeRef}:${normPath}`],
    toExecOptions(options, { allowNonZeroExit: true, maxBufferBytes: maxBytes })
  );

  if (res.exitCode !== 0) {
    return null;
  }

  return res.stdout.toString("utf8");
}
