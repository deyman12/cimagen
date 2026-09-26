import {
  LINE_ART_QUICK_MODES,
  type LineArtQuickMode,
} from "./lineArtConstants.js";

export function getLineArtQuickModes(): LineArtQuickMode[] {
  return LINE_ART_QUICK_MODES;
}

export function getLineArtQuickModeById(
  modeId: string,
): LineArtQuickMode | null {
  return LINE_ART_QUICK_MODES.find((mode) => mode.id === modeId) || null;
}
