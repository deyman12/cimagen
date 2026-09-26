import { useCallback } from "react";
import type { Dispatch, SetStateAction } from "react";
import { clampZoom } from "../lib/cropMath.js";
import type { CropSettings } from "../lib/cropConstants.js";

export default function useCropZoom(
  setSettings: Dispatch<SetStateAction<CropSettings>>,
) {
  const setZoom = useCallback(
    (nextValue: number | ((currentZoom: number) => number)): void => {
      setSettings((current) => ({
        ...current,
        zoom: clampZoom(
          typeof nextValue === "function" ? nextValue(current.zoom) : nextValue,
        ),
      }));
    },
    [setSettings],
  );

  const adjustZoom = useCallback(
    (delta: number): void => {
      setZoom((currentZoom) => currentZoom + delta);
    },
    [setZoom],
  );

  return {
    setZoom,
    adjustZoom,
  };
}
