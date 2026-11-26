const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

/** Only `#rrggbb` colors are accepted for stored appearance settings. */
export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_COLOR_PATTERN.test(value);
}

function channelToLinear(channel: number) {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance (0 = black, 1 = white) of a `#rrggbb` color. */
export function relativeLuminance(hex: string) {
  const r = channelToLinear(parseInt(hex.slice(1, 3), 16));
  const g = channelToLinear(parseInt(hex.slice(3, 5), 16));
  const b = channelToLinear(parseInt(hex.slice(5, 7), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** True when white text is more readable than black text on this color. */
export function isDarkColor(hex: string) {
  return relativeLuminance(hex) < 0.179;
}
