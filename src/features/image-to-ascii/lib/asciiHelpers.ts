/** Small numeric/color helpers shared by the ASCII renderer and export path. */

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getTimestamp(): number {
  return Math.floor(Date.now() / 1000);
}

/** Normalizes the loose `scale` option into a `[x, y]` pair. */
export function normalizeScale(
  scale: number | readonly number[] | null | undefined,
): [number, number] {
  if (Array.isArray(scale)) {
    return [Number(scale[0]) || 1, Number(scale[1]) || 1];
  }

  if (typeof scale === "number") {
    return [scale, scale];
  }

  return [1, 1];
}

export function resolveBackgroundValue(
  background: string,
  customBackground: string,
): string {
  return background === "custom" ? customBackground : background;
}

/** Picks a readable text color for a `#rrggbb` (or `transparent`) background. */
export function getTextColorForBackground(background: string): string {
  if (background === "transparent") {
    return "#0f172a";
  }

  const hex = background.replace("#", "");
  const red = Number.parseInt(hex.slice(0, 2), 16);
  const green = Number.parseInt(hex.slice(2, 4), 16);
  const blue = Number.parseInt(hex.slice(4, 6), 16);
  const luminance = red * 0.299 + green * 0.587 + blue * 0.114;
  return luminance > 150 ? "#0f172a" : "#f8fafc";
}

export function getCharsetString(
  charset: string | readonly string[] | null | undefined,
  fallback: string,
): string {
  if (!charset) {
    return fallback;
  }

  if (Array.isArray(charset)) {
    return charset.join("");
  }

  return `${charset}`;
}
