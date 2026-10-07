import { useEffect, useRef, useState } from "react";
import { sourceToCanvas } from "../../../shared/lib/canvasUtils.js";
import { degradeImage } from "../lib/imageDegradation.js";
import type { LowResSettings } from "./useLowResGenerator.js";
import useBeforeAfterSlider from "../../../shared/hooks/useBeforeAfterSlider.js";

/** Public shape of the low-res preview view-model. */
export type LowResPreviewViewModel = ReturnType<typeof useLowResPreview>;

type PreviewDimensions = { width: number; height: number };

function clearCanvasSurface(surface: HTMLCanvasElement | null): void {
  if (!surface) {
    return;
  }

  const context = surface.getContext("2d");
  context?.clearRect(0, 0, surface.width, surface.height);
  surface.width = 0;
  surface.height = 0;
}

/**
 * Not the shared `drawCanvasSurface`: this one returns quietly when the browser
 * gives no 2D context — and it resizes the surface before it discovers there is
 * no context to paint with (IN-03 item 3 census).
 */
function drawCanvasSurfaceIfContext(
  surface: HTMLCanvasElement | null,
  source: HTMLCanvasElement | null,
): void {
  if (!surface || !source) {
    return;
  }

  surface.width = source.width;
  surface.height = source.height;
  const context = surface.getContext("2d");

  if (!context) {
    return;
  }

  context.clearRect(0, 0, surface.width, surface.height);
  context.drawImage(source, 0, 0);
}

export default function useLowResPreview({
  imageSrc,
  settings,
}: {
  imageSrc: string | null;
  settings: LowResSettings;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewDimensions, setPreviewDimensions] =
    useState<PreviewDimensions | null>(null);
  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(
    null,
  );
  const [processedCanvas, setProcessedCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const processedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comparisonSlider = useBeforeAfterSlider(50);

  useEffect(() => {
    if (!sourceCanvas || !processedCanvas) {
      clearCanvasSurface(originalCanvasRef.current);
      clearCanvasSurface(processedCanvasRef.current);
      return;
    }

    drawCanvasSurfaceIfContext(originalCanvasRef.current, sourceCanvas);
    drawCanvasSurfaceIfContext(processedCanvasRef.current, processedCanvas);
  }, [processedCanvas, sourceCanvas]);

  useEffect(() => {
    if (!imageSrc) {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }

      clearCanvasSurface(originalCanvasRef.current);
      clearCanvasSurface(processedCanvasRef.current);
      setError(null);
      setIsProcessing(false);
      setPreviewDimensions(null);
      setSourceCanvas(null);
      setProcessedCanvas(null);
      return undefined;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    // Alias for reliable narrowing across the setTimeout closure.
    const src: string = imageSrc;

    // PG-39: the flag was already in the gate (`useLowResGenerator.ts:175`), but
    // raising it *inside* the timeout left a 180 ms window where the gate was
    // open over the previous canvas — measured 76-87 ms, and the route shipped
    // `lowres-face-photo.png` carrying `lowres-text-image.png`'s sha.
    setIsProcessing(true);
    setError(null);

    let active = true;

    debounceRef.current = setTimeout(async () => {
      try {
        const source = await sourceToCanvas(src);
        const degradedCanvas = await degradeImage(source, settings);

        if (!active) {
          return;
        }

        setSourceCanvas(source);
        setPreviewDimensions({
          width: degradedCanvas.width,
          height: degradedCanvas.height,
        });
        setProcessedCanvas(degradedCanvas);
      } catch (processingError) {
        console.error(processingError);

        if (!active) {
          return;
        }

        // Behavior freeze: original read `processingError.message` unguarded;
        // coerce to the same fallback for non-Error throws.
        const message =
          processingError instanceof Error ? processingError.message : "";
        clearCanvasSurface(originalCanvasRef.current);
        clearCanvasSurface(processedCanvasRef.current);
        setPreviewDimensions(null);
        setSourceCanvas(null);
        setProcessedCanvas(null);
        setError(
          message || "Failed to generate low-resolution preview.",
        );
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
  }, [imageSrc, settings]);

  return {
    comparisonSlider,
    error,
    isProcessing,
    originalCanvasRef,
    previewDimensions,
    processedCanvas,
    processedCanvasRef,
    setError,
  };
}
