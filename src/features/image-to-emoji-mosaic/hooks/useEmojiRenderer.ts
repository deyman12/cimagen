import { useEffect, useMemo, useRef, useState } from "react";
import { createEmojiMosaic, renderEmojiMosaicCanvas } from "../lib/index.js";
import type { EmojiMosaicResult, EmojiSettings } from "../lib/index.js";

export default function useEmojiRenderer({
  imageSrc,
  settings,
  backgroundValue,
}: {
  imageSrc: string | null;
  settings: EmojiSettings;
  backgroundValue: string;
}) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [mosaic, setMosaic] = useState<EmojiMosaicResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const renderSettings = useMemo(
    () => ({
      ...settings,
      background: backgroundValue,
    }),
    [backgroundValue, settings],
  );

  useEffect(() => {
    if (!imageSrc) {
      setMosaic(null);
      setError(null);
      setIsProcessing(false);
      return undefined;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    // PG-39: raised before the debounce — `mosaic` still held the previous frame
    // through all 180 ms (measured 77-82 ms of open-but-stale).
    setIsProcessing(true);
    setError(null);

    let active = true;
    debounceRef.current = setTimeout(async () => {
      try {
        const nextMosaic = await createEmojiMosaic(imageSrc, renderSettings);
        if (!active) return;
        setMosaic(nextMosaic);
      } catch (processingError) {
        console.error(processingError);
        if (active) {
          setError(
            (processingError instanceof Error
              ? processingError.message
              : undefined) || "Failed to generate emoji mosaic.",
          );
          setMosaic(null);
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

  const previewCanvas = useMemo(() => {
    if (!mosaic) {
      return null;
    }

    return renderEmojiMosaicCanvas(mosaic, {
      fontSize: settings.tileSize,
      lineHeight: settings.lineHeight,
      background: backgroundValue,
      padding: 24,
    });
  }, [backgroundValue, mosaic, settings.lineHeight, settings.tileSize]);

  return {
    error,
    isProcessing,
    mosaic,
    previewCanvas,
    setError,
  };
}
