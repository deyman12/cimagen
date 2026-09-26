import type { AsciiResult } from "./asciiRenderer.js";

/** Terminal HUD numbers; `null` while there is no result to describe. */
export type AsciiMeta = {
  lines: number;
  columns: number;
  characters: number;
};

export function buildAsciiMetadata(result: AsciiResult | null): AsciiMeta | null {
  if (!result) {
    return null;
  }

  return {
    lines: result.height,
    columns: result.width,
    characters: result.text.replace(/\n/g, "").length,
  };
}
