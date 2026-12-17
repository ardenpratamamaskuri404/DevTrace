import { normalizePosixPath } from "../paths/normalize.js";

const EXACT_SECRET_FILENAMES: ReadonlySet<string> = new Set([
  ".env",
  ".npmrc",
  ".pypirc",
  ".netrc"
]);

const SECRET_EXTENSIONS: ReadonlySet<string> = new Set([
  ".pem",
  ".key",
  ".p12",
  ".pfx",
  ".jks"
]);

const SSH_KEY_PREFIXES: readonly string[] = ["id_rsa", "id_ed25519", "id_ecdsa"];

function hasSecretExtension(lowerBaseName: string): boolean {
  const dotIdx = lowerBaseName.lastIndexOf(".");
  if (dotIdx <= 0) {
    return false;
  }
  return SECRET_EXTENSIONS.has(lowerBaseName.slice(dotIdx));
}

/**
 * Non-overridable hard content-read denylist enforced across all scanning and reading paths.
 * Matching files must NEVER have their contents read, even if `--include` or repo config matches them.
 */
export function isHardSecretDenylistedPath(posixRelativePath: string): boolean {
  const normalized = normalizePosixPath(posixRelativePath);
  const slashIdx = normalized.lastIndexOf("/");
  const baseName = slashIdx === -1 ? normalized : normalized.slice(slashIdx + 1);
  const lower = baseName.toLowerCase();

  if (lower.length === 0) {
    return false;
  }

  if (EXACT_SECRET_FILENAMES.has(lower) || lower.startsWith(".env.")) {
    return true;
  }

  if (hasSecretExtension(lower)) {
    return true;
  }

  for (const prefix of SSH_KEY_PREFIXES) {
    if (lower === prefix || lower.startsWith(`${prefix}.`) || lower.startsWith(`${prefix}_`) || lower.startsWith(`${prefix}-`)) {
      return true;
    }
  }

  if (lower.endsWith(".json")) {
    if (lower.startsWith("credentials") || lower.includes("secret")) {
      return true;
    }
  }

  return false;
}
