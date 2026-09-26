import { useEffect, useMemo, useRef, useState } from "react";
import { sourceToCanvas } from "../../../shared/lib/canvasUtils.js";
import type { PixelArt, PixelSettings } from "../lib/index.js";
// NOTE (behavior freeze): the original imported PIXEL_PREVIEW_MAX_EDGE but never
// used it; dropped as a dead import (no runtime effect, satisfies noUnusedLocals).
import {
  createPixelArt,
  createPixelPreviewOriginalCanvas,
  drawCanvasSurface,
  renderPixelArtCanvas,
} from "../lib/index.js";

export interface PixelPreviewMeta {
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  previewScale: number;
}

function useBeforeAfterSlider(initialPosition = 50) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [position, setPosition] = useState(initialPosition);

  const updateFromClientX = (clientX: number): void => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return;

    const nextPosition = Math.min(
      100,
      Math.max(0, ((clientX - rect.left) / rect.width) * 100),
    );
    setPosition(nextPosition);
  };

  return {
    containerRef,
    position,
    sliderHandlers: {
      onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
        draggingRef.current = true;
        updateFromClientX(event.clientX);
        event.currentTarget.setPointerCapture?.(event.pointerId);
      },
      onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
        if (!draggingRef.current) return;
        updateFromClientX(event.clientX);
      },
      onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => {
        draggingRef.current = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      },
      onPointerCancel: (event: React.PointerEvent<HTMLDivElement>) => {
        draggingRef.current = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      },
    },
  };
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

  const previewScale = useMemo(() => {
    if (!pixelArt) {
      return 8;
    }

    return Math.max(
      2,
      Math.min(18, Math.floor(520 / Math.max(pixelArt.width, pixelArt.height))),
    );
  }, [pixelArt]);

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

    let active = true;
    debounceRef.current = setTimeout(async () => {
      setIsProcessing(true);
      setError(null);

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
  }, [backgroundValue, imageSrc, previewScale, settings]);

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
