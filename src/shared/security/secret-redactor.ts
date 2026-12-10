const REDACTED = "[REDACTED]";
const REDACTED_KEY_BLOCK = "[REDACTED PRIVATE KEY]";

const PRIVATE_KEY_BLOCK_RE =
  /-----BEGIN [A-Z0-9 ]{1,40}PRIVATE KEY-----[\s\S]{0,16384}?-----END [A-Z0-9 ]{1,40}PRIVATE KEY-----/g;

const CREDENTIAL_URL_RE = /\b([a-zA-Z][a-zA-Z0-9+.-]{1,15}:\/\/)[^\s/@:]{1,128}:[^\s/@]{1,256}@/g;

const BEARER_TOKEN_RE = /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,512}/gi;

const JWT_RE = /\beyJ[A-Za-z0-9_-]{4,512}\.eyJ[A-Za-z0-9_-]{4,512}\.[A-Za-z0-9_-]{4,512}\b/g;

const PROVIDER_TOKEN_RE =
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,255}|github_pat_[A-Za-z0-9_]{20,255}|sk-[A-Za-z0-9_-]{16,255}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,255}|npm_[A-Za-z0-9]{20,255})\b/g;

const KEY_VALUE_SECRET_RE =
  /\b(password|passwd|secret|api_?key|access_?token|auth_?token|private_?key)(\s*[:=]\s*)(?:"([^"\r\n]{1,512})"|'([^'\r\n]{1,512})'|([^\s,;'"`]{4,512}))/gi;

const REDACT_MAX_CHUNK = 1_048_576;

/**
 * Redacts private keys, credentials in URLs, Bearer headers, JWTs, known provider tokens,
 * and secret key-value assignments using bounded, non-backtracking patterns.
 */
export function redactSecrets(input: string): string {
  if (input.length === 0) {
    return input;
  }

  const bounded = input.length > REDACT_MAX_CHUNK ? input.slice(0, REDACT_MAX_CHUNK) : input;

  let result = bounded.replace(PRIVATE_KEY_BLOCK_RE, REDACTED_KEY_BLOCK);
  result = result.replace(CREDENTIAL_URL_RE, `$1${REDACTED}@`);
  result = result.replace(BEARER_TOKEN_RE, `$1${REDACTED}`);
  result = result.replace(JWT_RE, REDACTED);
  result = result.replace(PROVIDER_TOKEN_RE, REDACTED);
  result = result.replace(
    KEY_VALUE_SECRET_RE,
    (
      _match,
      key: string,
      sep: string,
      dqVal: string | undefined,
      sqVal: string | undefined
    ) => {
      if (dqVal !== undefined) {
        return `${key}${sep}"${REDACTED}"`;
      }
      if (sqVal !== undefined) {
        return `${key}${sep}'${REDACTED}'`;
      }
      return `${key}${sep}${REDACTED}`;
    }
  );

  return input.length > REDACT_MAX_CHUNK
    ? `${result}\n[TRUNCATED_FOR_REDACTION]`
    : result;
}

export function containsSecretPattern(input: string): boolean {
  return redactSecrets(input) !== input;
}
