import type { Severity } from "../../domain/models/finding.js";

export type ColorLevel = "none" | "16" | "truecolor";

export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/**
 * Brand palette derived directly from `assets/DevTrace-logo.png`:
 * Electric Blue -> Indigo -> Violet with Muted Slate secondary text.
 */
export const BRAND_PALETTE = {
  electricBlue: { r: 45, g: 140, b: 255 },
  skyCyan: { r: 56, g: 189, b: 248 },
  indigo: { r: 94, g: 96, b: 206 },
  violet: { r: 139, g: 92, b: 246 },
  slate: { r: 148, g: 163, b: 184 },
  brightWhite: { r: 248, g: 250, b: 252 },
  coralRed: { r: 244, g: 63, b: 94 },
  amber: { r: 245, g: 158, b: 11 }
} as const satisfies Record<string, RgbColor>;

const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";

export interface ColorDetectionOptions {
  readonly noColorFlag?: boolean;
  readonly isTty?: boolean;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export function detectColorLevel(options: ColorDetectionOptions = {}): ColorLevel {
  const env = options.env ?? process.env;
  const isTty = options.isTty ?? process.stdout.isTTY;
  const noColorEnv = env.NO_COLOR;

  if (
    options.noColorFlag === true ||
    (noColorEnv !== undefined && noColorEnv.length > 0) ||
    !isTty ||
    env.TERM === "dumb"
  ) {
    return "none";
  }

  const colorTerm = (env.COLORTERM ?? "").toLowerCase();
  if (
    colorTerm.includes("truecolor") ||
    colorTerm.includes("24bit") ||
    env.WT_SESSION !== undefined
  ) {
    return "truecolor";
  }

  return "16";
}

function rgbEscape(color: RgbColor, bold = false): string {
  const prefix = bold ? "1;" : "";
  return `\x1b[${prefix}38;2;${String(color.r)};${String(color.g)};${String(color.b)}m`;
}

export function styleRgb(
  text: string,
  color: RgbColor,
  fallbackAnsi16: string,
  level: ColorLevel,
  bold = false
): string {
  if (level === "none" || text.length === 0) {
    return text;
  }
  if (level === "truecolor") {
    return `${rgbEscape(color, bold)}${text}${RESET}`;
  }
  const prefix = bold ? BOLD : "";
  return `${prefix}${fallbackAnsi16}${text}${RESET}`;
}

function interpolateRgb(a: RgbColor, b: RgbColor, ratio: number): RgbColor {
  return {
    r: Math.round(a.r + (b.r - a.r) * ratio),
    g: Math.round(a.g + (b.g - a.g) * ratio),
    b: Math.round(a.b + (b.b - a.b) * ratio)
  };
}

/**
 * Applies the DevTrace logo gradient (Electric Blue -> Indigo -> Violet) across text.
 */
export function applyBrandGradient(
  text: string,
  level: ColorLevel,
  bold = true
): string {
  if (level === "none" || text.length === 0) {
    return text;
  }
  if (level === "16") {
    return styleRgb(text, BRAND_PALETTE.electricBlue, "\x1b[94m", level, bold);
  }

  const lastIdx = Math.max(text.length - 1, 1);
  let out = "";

  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charAt(i);
    if (ch === " ") {
      out += ch;
      continue;
    }
    const t = i / lastIdx;
    const rgb =
      t <= 0.5
        ? interpolateRgb(BRAND_PALETTE.electricBlue, BRAND_PALETTE.indigo, t * 2)
        : interpolateRgb(BRAND_PALETTE.indigo, BRAND_PALETTE.violet, (t - 0.5) * 2);
    out += `${rgbEscape(rgb, bold)}${ch}`;
  }

  return `${out}${RESET}`;
}

export function styleMuted(text: string, level: ColorLevel): string {
  return styleRgb(text, BRAND_PALETTE.slate, "\x1b[90m", level, false);
}

export function styleHeading(text: string, level: ColorLevel): string {
  return styleRgb(text, BRAND_PALETTE.brightWhite, "\x1b[97m", level, true);
}

export function formatSeverityBadge(severity: Severity, level: ColorLevel): string {
  switch (severity) {
    case "high":
      return styleRgb("[HIGH]", BRAND_PALETTE.coralRed, "\x1b[91m", level, true);
    case "medium":
      return styleRgb("[MEDIUM]", BRAND_PALETTE.amber, "\x1b[93m", level, true);
    case "low":
      return styleRgb("[LOW]", BRAND_PALETTE.skyCyan, "\x1b[96m", level, true);
    case "info":
      return styleRgb("[INFO]", BRAND_PALETTE.violet, "\x1b[95m", level, true);
  }
}
