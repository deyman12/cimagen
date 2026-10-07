import { useEffect, useRef, useState } from "react";
import useBeforeAfterSlider from "../../../shared/hooks/useBeforeAfterSlider.js";
import {
  drawCanvasSurface,
  sourceToCanvas,
} from "../../../shared/lib/canvasUtils.js";
import type { PixelArt, PixelSettings } from "../lib/index.js";
// NOTE (behavior freeze): the original imported PIXEL_PREVIEW_MAX_EDGE but never
// used it; dropped as a dead import (no runtime effect, satisfies noUnusedLocals).
import {
  createPixelArt,
  createPixelPreviewOriginalCanvas,
  renderPixelArtCanvas,
} from "../lib/index.js";

export interface PixelPreviewMeta {
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  previewScale: number;
}

interface UsePixelPreviewParams {
  backgroundValue: string;
  imageSrc: string | null;
  settings: PixelSettings;
}

export default function usePixelPreview({
  backgroundValue,
  imageSrc,
  settings,
}: UsePixelPreviewParams) {
  const [pixelArt, setPixelArt] = useState<PixelArt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewMeta, setPreviewMeta] =
    useState<PixelPreviewMeta | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const processedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comparisonSlider = useBeforeAfterSlider(50);

  useEffect(() => {
    if (!imageSrc) {
      setPixelArt(null);
      setPreviewMeta(null);
      setError(null);
      setIsProcessing(false);
      return undefined;
    }

    // Narrow once so the async closure below captures a non-null `string`.
    const source = imageSrc;

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    // PG-39: raised before the debounce — `pixelArt` still held the previous
    // frame through all 180 ms (measured 77-88 ms of open-but-stale).
    setIsProcessing(true);
    setError(null);

    let active = true;
    debounceRef.current = setTimeout(async () => {
      try {
        const result = await createPixelArt(source, {
          pixelSize: settings.pixelSize,
          colorCount: settings.colorCount,
          palette: settings.palette,
          customPalette: settings.customPaletteText.split(/[\n,]/),
          dithering: settings.dithering,
          sharpen: settings.sharpen,
          blur: settings.blur,
          contrast: settings.contrast,
          outline: settings.outline,
          background: backgroundValue,
        });

        // PG-40: the zoom is read off the artifact that just arrived, not off
        // `pixelArt` state. As a `useMemo` it was also a dependency of this
        // effect, so every new artifact re-scheduled the whole pipeline once at
        // the fallback 8 and once at the settled zoom — measured 6 ms of open
        // gate followed by 185 ms of *false* disable, the second pass costing a
        // full `createPixelArt` + decode. The exported PNG never read this
        // number (it is built from `pixelArt` and `settings.outputScale`), which
        // is why the duplicated pass could only ever be wasted work.
        const previewScale = Math.max(
          2,
          Math.min(18, Math.floor(520 / Math.max(result.width, result.height))),
        );

        const processedCanvas = renderPixelArtCanvas(result, {
          scale: previewScale,
          background: backgroundValue,
          showGrid: settings.showGrid,
          smoothing: false,
        });

        const sourceCanvas = await sourceToCanvas(source);
        const originalCanvas = createPixelPreviewOriginalCanvas(
          sourceCanvas,
          processedCanvas,
        );

        if (!active) return;

        drawCanvasSurface(originalCanvasRef.current, originalCanvas);
        drawCanvasSurface(processedCanvasRef.current, processedCanvas);
        setPixelArt(result);
        setPreviewMeta({
          width: processedCanvas.width,
          height: processedCanvas.height,
          sourceWidth: sourceCanvas.width,
          sourceHeight: sourceCanvas.height,
          previewScale,
        });
      } catch (processingError) {
        console.error(processingError);
        if (active) {
          setError(
            (processingError instanceof Error
              ? processingError.message
              : undefined) || "Failed to generate pixel preview.",
          );
          setPixelArt(null);
          setPreviewMeta(null);
        }
      } finally {
        if (active) {
          setIsProcessing(false);
        }
      }
    }, 180);

    return () => {
      active = false;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [backgroundValue, imageSrc, settings]);

  return {
    comparisonSlider,
    error,
    isProcessing,
    originalCanvasRef,
    pixelArt,
    previewMeta,
    processedCanvasRef,
    setError,
  };
}
