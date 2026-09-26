import { useMemo } from "react";
import { buildPaletteOverlayMap } from "../lib/index.js";
import type {
  OverlayRegion,
  PaletteSwatchWithId,
  SampledPixel,
} from "../lib/index.js";

export type UsePaletteImageOverlayArgs = {
  palette: PaletteSwatchWithId[];
  sampledPixels: SampledPixel[];
  selectedColorId: string | null;
};

export type UsePaletteImageOverlayResult = {
  selectedOverlay: OverlayRegion | null;
};

export default function usePaletteImageOverlay({
  palette,
  sampledPixels,
  selectedColorId,
}: UsePaletteImageOverlayArgs): UsePaletteImageOverlayResult {
  const overlayMap = useMemo<OverlayRegion[]>(() => {
    if (!palette?.length || !sampledPixels?.length) {
      return [];
    }

    return buildPaletteOverlayMap(sampledPixels, palette);
  }, [palette, sampledPixels]);

  const selectedOverlay = useMemo<OverlayRegion | null>(() => {
    if (!palette?.length || !selectedColorId) {
      return null;
    }

    const index = palette.findIndex((color) => color.id === selectedColorId);
    // index is a valid position when >= 0, so `|| null` only feeds the
    // noUncheckedIndexedAccess `| undefined` on the read.
    return index >= 0 ? overlayMap[index] || null : null;
  }, [overlayMap, palette, selectedColorId]);

  return {
    selectedOverlay,
  };
}
