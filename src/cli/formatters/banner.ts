import {
  applyBrandGradient,
  BRAND_PALETTE,
  styleHeading,
  styleMuted,
  styleRgb,
  type ColorLevel
} from "./theme.js";

export const DEVTRACE_TAGLINE = "Understand Changes. Predict Impact.";

/**
 * Renders the compact DevTrace terminal banner modeled after `assets/DevTrace-logo.png`:
 * speed-streak emblem + `<>` code trace mark + `Dev` (bright white) + `Trace` (blue->violet gradient).
 */
export function renderBrandBanner(version: string, level: ColorLevel): string {
  const divider = styleMuted("|", level);
  const streakTop = applyBrandGradient("  ===\\", level, true);
  const streakMid = applyBrandGradient("===", level, true);
  const bracket = styleHeading("<>", level);
  const arcRight = styleRgb(")", BRAND_PALETTE.violet, "\x1b[95m", level, true);
  const streakBot = applyBrandGradient("  ===/", level, true);

  const wordmark = `${styleHeading("Dev", level)}${applyBrandGradient("Trace", level, true)}`;
  const versionTag = styleMuted(`v${version}`, level);
  const tagline = styleMuted(DEVTRACE_TAGLINE, level);

  return [
    `${streakTop}   ${divider}  ${wordmark} ${versionTag}`,
    `${streakMid} ${bracket}${arcRight}  ${divider}  ${tagline}`,
    `${streakBot}   ${divider}`
  ].join("\n");
}
