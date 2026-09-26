import {
  ANSI_TERMINAL_THEME_OPTIONS,
  type AnsiSettings,
  type AnsiTerminalTheme,
  type AnsiTerminalThemeName,
} from "./ansiConstants.js";

/** An [r, g, b] triple with channels in the 0–255 range. */
export type AnsiRgb = [number, number, number];

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getTimestamp(): number {
  return Math.floor(Date.now() / 1000);
}

export function parseHexColor(hex: string): AnsiRgb {
  const value = hex.replace("#", "").trim();
  const normalized =
    value.length === 3
      ? value
          .split("")
          .map((character) => character + character)
          .join("")
      : value;

  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

export function rgbToHex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue]
    .map((value) =>
      clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0"),
    )
    .join("")}`;
}

export function resolveBackgroundValue(settings: AnsiSettings): string {
  if (settings.background === "custom") {
    return settings.customBackground;
  }

  return settings.background;
}

export function getBackgroundRgb(
  background: string,
  customBackground: string,
): AnsiRgb | null {
  if (background === "transparent") {
    return null;
  }

  return parseHexColor(background === "custom" ? customBackground : background);
}

export function getTerminalThemeConfig(
  theme: AnsiTerminalThemeName,
): AnsiTerminalTheme {
  return ANSI_TERMINAL_THEME_OPTIONS[theme] || ANSI_TERMINAL_THEME_OPTIONS.dark;
}
