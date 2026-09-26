import { useEffect, useRef, useState } from "react";
import { createAnsiArt, type AnsiArtResult } from "../lib/index.js";
import type { AnsiRenderSettings } from "../lib/ansiConstants.js";

export default function useAnsiRenderer({
  imageSrc,
  renderSettings,
}: {
  imageSrc: string | null;
  renderSettings: AnsiRenderSettings;
}) {
  const [ansiResult, setAnsiResult] = useState<AnsiArtResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!imageSrc) {
      setAnsiResult(null);
      setError(null);
      setIsProcessing(false);
      return undefined;
    }

    // Local const keeps the non-null narrowing usable inside the callback.
    const source = imageSrc;

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    let active = true;
    debounceRef.current = setTimeout(async () => {
      setIsProcessing(true);
      setError(null);

      try {
        const nextResult = await createAnsiArt(source, renderSettings);
        if (!active) return;
        setAnsiResult(nextResult);
      } catch (processingError) {
        console.error(processingError);
        if (active) {
          setError(
            (processingError as Error).message ||
              "Failed to generate ANSI art.",
          );
          setAnsiResult(null);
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
  }, [imageSrc, renderSettings]);

  return {
    ansiResult,
    error,
    isProcessing,
    setError,
  };
}
