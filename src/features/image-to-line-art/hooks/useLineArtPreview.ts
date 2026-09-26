import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { sourceToCanvas } from "../../../shared/lib/canvasUtils.js";
import {
  createLineArt,
  drawCanvasSurface,
  LINE_ART_PREVIEW_MAX_DIMENSION,
  renderLineArtCanvas,
  renderScaledSourceCanvas,
  type LineArtResult,
  type LineArtSettings,
} from "../lib/index.js";

/**
 * Before/after reveal slider. Extracted from the original useLineArtPreview.js as a
 * module-local helper (behavior unchanged).
 */
function useBeforeAfterSlider(initialPosition = 50) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [position, setPosition] = useState<number>(initialPosition);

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
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
        draggingRef.current = true;
        updateFromClientX(event.clientX);
        event.currentTarget.setPointerCapture?.(event.pointerId);
      },
      onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
        if (!draggingRef.current) return;
        updateFromClientX(event.clientX);
      },
      onPointerUp: (event: ReactPointerEvent<HTMLElement>) => {
        draggingRef.current = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      },
      onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => {
        draggingRef.current = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      },
    },
  };
}

export default function useLineArtPreview({
  backgroundValue,
  imageSrc,
  settings,
}: {
  backgroundValue: string;
  imageSrc: string | null;
  settings: LineArtSettings;
}) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [lineArtResult, setLineArtResult] = useState<LineArtResult | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const processedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comparisonSlider = useBeforeAfterSlider(50);

  useEffect(() => {
    if (!imageSrc) {
      setLineArtResult(null);
      setError(null);
      setIsProcessing(false);
      return undefined;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    // Alias for reliable narrowing across the setTimeout closure.
    const src: string = imageSrc;
    let active = true;
    debounceRef.current = setTimeout(async () => {
      setIsProcessing(true);
      setError(null);

      try {
        const result = await createLineArt(src, {
          ...settings,
          background: backgroundValue,
          maxDimension: LINE_ART_PREVIEW_MAX_DIMENSION,
        });
        const processedCanvas = renderLineArtCanvas(result, {
          background: backgroundValue,
          customBackground: settings.customBackground,
          invert: settings.invert,
        });
        const sourceCanvas = await sourceToCanvas(src);
        const originalCanvas = renderScaledSourceCanvas(
          sourceCanvas,
          processedCanvas.width,
          processedCanvas.height,
        );

        if (!active) return;

        drawCanvasSurface(originalCanvasRef.current, originalCanvas);
        drawCanvasSurface(processedCanvasRef.current, processedCanvas);
        setLineArtResult(result);
      } catch (processingError) {
        console.error(processingError);
        if (active) {
          // Behavior freeze: original read `processingError.message` unguarded;
          // coerce non-Error throws to the same fallback string.
          const message =
            processingError instanceof Error ? processingError.message : "";
          setError(message || "Failed to generate line art.");
          setLineArtResult(null);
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
    lineArtResult,
    originalCanvasRef,
    processedCanvasRef,
    setError,
  };
}
