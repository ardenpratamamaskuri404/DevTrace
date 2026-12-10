import { stripControlAndAnsi } from "./ansi-sanitizer.js";
import { redactSecrets } from "./secret-redactor.js";

const MARKDOWN_SPECIAL_RE = /[\\`*_{}[\]()#+\-.!<>|&]/g;
const DANGEROUS_SCHEME_RE = /^(javascript|data|vbscript):/i;

/**
 * Escapes untrusted text for safe Markdown rendering after stripping ANSI/control chars
 * and redacting secrets.
 */
export function escapeMarkdownText(input: string): string {
  const cleaned = stripControlAndAnsi(redactSecrets(input), false);
  return cleaned.replace(MARKDOWN_SPECIAL_RE, (ch) => `\\${ch}`);
}

/**
 * Wraps untrusted inline code (such as file paths or symbols) in a safe Markdown code span.
 */
export function escapeMarkdownCodeSpan(input: string): string {
  const cleaned = stripControlAndAnsi(redactSecrets(input), false);
  let maxBackticks = 0;
  let current = 0;

  for (let i = 0; i < cleaned.length; i += 1) {
    if (cleaned.charAt(i) === "`") {
      current += 1;
      if (current > maxBackticks) {
        maxBackticks = current;
      }
    } else {
      current = 0;
    }
  }

  const fence = "`".repeat(maxBackticks + 1);
  const needsPad = cleaned.startsWith("`") || cleaned.endsWith("`");
  return needsPad ? `${fence} ${cleaned} ${fence}` : `${fence}${cleaned}${fence}`;
}

/**
 * Sanitizes URLs before display: redacts embedded `user:pass@` credentials and blocks
 * executable URI schemes such as `javascript:` or `data:`.
 */
export function sanitizeUrlDisplay(rawUrl: string): string {
  const cleaned = stripControlAndAnsi(rawUrl, false).trim();
  const compactSchemeProbe = cleaned.replace(/\s+/g, "");
  if (DANGEROUS_SCHEME_RE.test(compactSchemeProbe)) {
    return "[BLOCKED_URI_SCHEME]";
  }
  return redactSecrets(cleaned);
}
