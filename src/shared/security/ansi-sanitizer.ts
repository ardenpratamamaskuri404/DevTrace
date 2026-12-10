const ESC = 0x1b;
const BEL = 0x07;
const TAB = 0x09;
const LF = 0x0a;
const CR = 0x0d;
const DEL = 0x7f;

function isControlCode(code: number): boolean {
  return (code >= 0x00 && code <= 0x1f) || (code >= DEL && code <= 0x9f);
}

/**
 * Skips an ANSI CSI (`ESC [`), OSC (`ESC ]`), or 2-byte ESC sequence.
 * Returns the index of the last consumed character.
 */
function skipEscapeSequence(input: string, escIndex: number): number {
  const next = input.charCodeAt(escIndex + 1);
  if (Number.isNaN(next)) {
    return escIndex;
  }

  // CSI sequence: ESC [ <parameter/intermediate bytes> <final byte 0x40..0x7E>
  if (next === 0x5b) {
    let idx = escIndex + 2;
    while (idx < input.length) {
      const ch = input.charCodeAt(idx);
      if (ch >= 0x40 && ch <= 0x7e) {
        return idx;
      }
      idx += 1;
    }
    return input.length - 1;
  }

  // OSC sequence: ESC ] ... (BEL or ST `ESC \`)
  if (next === 0x5d) {
    let idx = escIndex + 2;
    while (idx < input.length) {
      const ch = input.charCodeAt(idx);
      if (ch === BEL) {
        return idx;
      }
      if (ch === ESC && input.charCodeAt(idx + 1) === 0x5c) {
        return idx + 1;
      }
      idx += 1;
    }
    return input.length - 1;
  }

  return escIndex + 1;
}

/**
 * Strips ANSI escape sequences and ASCII/C1 control characters in linear O(n) time.
 */
export function stripControlAndAnsi(input: string, preserveNewlines = false): string {
  const out: string[] = [];

  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);

    if (code === ESC) {
      i = skipEscapeSequence(input, i);
      continue;
    }

    if (code === CR) {
      if (input.charCodeAt(i + 1) !== LF) {
        out.push(preserveNewlines ? "\n" : " ");
      }
      continue;
    }

    if (code === LF || code === TAB) {
      out.push(preserveNewlines ? (code === LF ? "\n" : "\t") : " ");
      continue;
    }

    if (isControlCode(code)) {
      continue;
    }

    out.push(input.charAt(i));
  }

  return out.join("");
}

export function sanitizeTerminalText(input: string): string {
  return stripControlAndAnsi(input, true);
}

export function sanitizeSingleLineText(input: string): string {
  return stripControlAndAnsi(input, false).trim();
}
