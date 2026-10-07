import { useEffect, useRef, useState } from "react";
import useBeforeAfterSlider from "../../../shared/hooks/useBeforeAfterSlider.js";
import {
  drawCanvasSurface,
  sourceToCanvas,
} from "../../../shared/lib/canvasUtils.js";
import {
  createLineArt,
  LINE_ART_PREVIEW_MAX_DIMENSION,
  renderLineArtCanvas,
  renderScaledSourceCanvas,
  type LineArtResult,
  type LineArtSettings,
} from "../lib/index.js";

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
