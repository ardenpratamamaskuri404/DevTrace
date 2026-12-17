import { spawn } from "node:child_process";
import {
  InterruptedError,
  RepositoryError,
  ValidationError
} from "../../domain/index.js";
import { redactSecrets, sanitizeSingleLineText } from "../../shared/security/index.js";

export const DEFAULT_GIT_TIMEOUT_MS = 15_000;
export const DEFAULT_GIT_MAX_BUFFER = 16 * 1024 * 1024; // 16 MiB

/**
 * Mandatory Git `-c` overrides prepended to every invocation to neutralize untrusted
 * `.git/config` / `.gitattributes` command-execution vectors.
 */
export const SAFE_GIT_CONFIG_PREFIX: readonly string[] = [
  "-c",
  "core.fsmonitor=false",
  "-c",
  "diff.external=",
  "-c",
  "protocol.ext.allow=never",
  "-c",
  "core.quotepath=false"
];

const SAFE_GIT_REF_RE = /^[A-Za-z0-9._/@-]+$/;

/**
 * Strictly validates a Git reference string using an allowlist to block option/argument injection.
 */
export function validateSafeGitRef(ref: string): string {
  const trimmed = ref.trim();
  if (trimmed.length === 0) {
    throw new ValidationError("Git reference must not be empty.");
  }
  if (trimmed.startsWith("-")) {
    throw new ValidationError(
      'Git reference cannot start with "-" (blocked to prevent option injection).'
    );
  }
  if (
    !SAFE_GIT_REF_RE.test(trimmed) ||
    trimmed.includes("..") ||
    trimmed.includes("@{") ||
    trimmed.endsWith("/") ||
    trimmed.endsWith(".lock")
  ) {
    throw new ValidationError("Git reference contains disallowed characters.");
  }
  return trimmed;
}

export interface SafeGitExecOptions {
  readonly cwd: string;
  readonly timeoutMs?: number;
  readonly maxBufferBytes?: number;
  readonly signal?: AbortSignal;
  readonly allowNonZeroExit?: boolean;
}

export interface SafeGitExecResult {
  readonly stdout: Buffer;
  readonly stderr: string;
  readonly exitCode: number;
}

function buildSafeGitError(detail: string): RepositoryError {
  const cleaned = sanitizeSingleLineText(redactSecrets(detail));
  return new RepositoryError(cleaned || "Git command failed.");
}

/**
 * Executes `git` with `shell: false`, explicit argument arrays, hook/driver neutralization,
 * strict timeout, bounded output buffer, read-only lock suppression, and AbortSignal cleanup.
 */
export async function execSafeGit(
  args: readonly string[],
  options: SafeGitExecOptions
): Promise<SafeGitExecResult> {
  if (options.signal?.aborted === true) {
    throw new InterruptedError("Git command cancelled before start.");
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_GIT_TIMEOUT_MS;
  const maxBufferBytes = options.maxBufferBytes ?? DEFAULT_GIT_MAX_BUFFER;
  const finalArgs = [...SAFE_GIT_CONFIG_PREFIX, ...args];

  return new Promise<SafeGitExecResult>((resolve, reject) => {
    const child = spawn("git", finalArgs, {
      cwd: options.cwd,
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: "0",
        GIT_OPTIONAL_LOCKS: "0"
      }
    });

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let settled = false;

    const cleanup = (): void => {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
    };

    const fail = (err: Error): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (!child.killed) {
        child.kill("SIGTERM");
      }
      reject(err);
    };

    const onAbort = (): void => {
      fail(new InterruptedError("Git command interrupted by user."));
    };

    const timer = setTimeout(() => {
      fail(new RepositoryError(`Git command timed out after ${String(timeoutMs)}ms.`));
    }, timeoutMs);

    options.signal?.addEventListener("abort", onAbort, { once: true });

    child.stdout.on("data", (chunk: Buffer) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes > maxBufferBytes) {
        fail(
          new RepositoryError(
            `Git output exceeded maximum allowed buffer (${String(maxBufferBytes)} bytes).`
          )
        );
        return;
      }
      stdoutChunks.push(chunk);
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderrBytes += chunk.length;
      if (stderrBytes <= 65_536) {
        stderrChunks.push(chunk);
      }
    });

    child.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "ENOENT") {
        fail(new RepositoryError("Git executable was not found in PATH."));
        return;
      }
      fail(buildSafeGitError(err.message));
    });

    child.on("close", (code: number | null) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();

      const exitCode = code ?? 1;
      const stderrText = sanitizeSingleLineText(
        redactSecrets(Buffer.concat(stderrChunks).toString("utf8"))
      );

      if (exitCode !== 0 && options.allowNonZeroExit !== true) {
        reject(buildSafeGitError(stderrText || `Git exited with status ${String(exitCode)}.`));
        return;
      }

      resolve({
        stdout: Buffer.concat(stdoutChunks, stdoutBytes),
        stderr: stderrText,
        exitCode
      });
    });
  });
}
