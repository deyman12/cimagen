import { useEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { PaletteSwatchWithId } from "../lib/index.js";

export type UsePaletteSelectionResult = {
  copiedColorId: string | null;
  selectedColorId: string | null;
  setCopiedColorId: Dispatch<SetStateAction<string | null>>;
  setSelectedColorId: Dispatch<SetStateAction<string | null>>;
};

export default function usePaletteSelection(
  palette: PaletteSwatchWithId[],
): UsePaletteSelectionResult {
  const [selectedColorId, setSelectedColorId] = useState<string | null>(null);
  const [copiedColorId, setCopiedColorId] = useState<string | null>(null);

  useEffect(() => {
    if (!palette?.length) {
      setSelectedColorId(null);
      return;
    }

    if (
      !selectedColorId ||
      !palette.some((color) => color.id === selectedColorId)
    ) {
      // palette.length is > 0 here, so `[0]?.id ?? null` is equivalent to the
      // original `palette[0].id`; the optional chain feeds noUncheckedIndexedAccess.
      setSelectedColorId(palette[0]?.id ?? null);
    }
  }, [palette, selectedColorId]);

  useEffect(() => {
    if (!copiedColorId) {
      return undefined;
    }

    const timeout = setTimeout(() => setCopiedColorId(null), 1400);
    return () => clearTimeout(timeout);
  }, [copiedColorId]);

  return {
    copiedColorId,
    selectedColorId,
    setCopiedColorId,
    setSelectedColorId,
  };
}
