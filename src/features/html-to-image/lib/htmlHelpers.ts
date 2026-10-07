import type {
  HtmlHeightPreset,
  HtmlWidthPreset,
  HtmlWidthPresetNonCustom,
} from "./htmlConstants.js";

/**
 * html-to-image helpers. Behavior frozen from the former
 * src/utils/html-to-image/htmlHelpers.js; only types added.
 */

export function wait(milliseconds: number): Promise<void> {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}

export function getTimestamp(): number {
  return Math.floor(Date.now() / 1000);
}

export function getPublicAssetPath(path: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base}${path}`.replace(/([^:]\/)\/+/, "$1");
}

export function resolveViewportWidth(
  widthPreset: HtmlWidthPreset,
  customWidth: number,
  widthMap: Record<HtmlWidthPresetNonCustom, number>,
): number {
  return widthPreset === "custom"
    ? Math.max(320, Number(customWidth) || 1280)
    : widthMap[widthPreset] || widthMap.desktop1440;
}

export function resolveViewportHeight(
  heightPreset: HtmlHeightPreset,
  customHeight: number,
): number {
  return heightPreset === "custom"
    ? Math.max(320, Number(customHeight) || 900)
    : Math.max(320, Number(heightPreset) || 900);
}

export function normalizeUrlInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export async function loadSampleMarkup(assetPath: string): Promise<string> {
  const response = await fetch(getPublicAssetPath(assetPath));
  if (!response.ok) {
    throw new Error("Failed to load sample HTML.");
  }

  return response.text();
}
