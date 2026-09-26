import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildAsciiMetadata,
  imageToAscii,
  type AsciiRenderOptions,
  type AsciiResult,
  type AsciiSettings,
} from "../lib/index.js";

export type AsciiRendererViewModel = ReturnType<typeof useAsciiRenderer>;

export default function useAsciiRenderer({
  imageSrc,
  settings,
}: {
  imageSrc: string | null;
  settings: AsciiSettings;
}) {
  const [asciiResult, setAsciiResult] = useState<AsciiResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const renderOptions = useMemo<AsciiRenderOptions>(
    () => ({
      size: [settings.width, settings.height],
      scale: [settings.scaleX, settings.scaleY],
      brightness: settings.brightness,
      contrast: settings.contrast,
      sharpness: settings.sharpness,
      fixScaling: settings.fixScaling,
      invert: settings.invert,
      sortChars: settings.sortChars,
      colorful: settings.colorful,
      charset: settings.charset,
    }),
    [settings],
  );

  useEffect(() => {
    if (!imageSrc) {
      setAsciiResult(null);
      setError(null);
      setIsProcessing(false);
      return undefined;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    let active = true;
    debounceRef.current = setTimeout(async () => {
      setIsProcessing(true);
      setError(null);

      try {
        const result = await imageToAscii(imageSrc, renderOptions);
        if (!active) return;
        setAsciiResult(result);
      } catch (processingError) {
        console.error(processingError);
        if (active) {
          // NOTE (behavior freeze): the original read `.message` off the untyped throw
          // value, so a non-Error rejection still surfaced a message or fell back here.
          setError(
            (processingError as { message?: string }).message ||
              "Failed to generate ASCII output.",
          );
          setAsciiResult(null);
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
  }, [imageSrc, renderOptions]);

  return {
    asciiMeta: buildAsciiMetadata(asciiResult),
    asciiResult,
    error,
    isProcessing,
    setError,
  };
}
