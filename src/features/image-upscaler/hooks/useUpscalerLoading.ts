import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDuration } from "../lib/index.js";

/**
 * The upscaler's stage/elapsed tracker, fed by the pipeline's `onStatus`
 * channel. Used by the preview overlay and, since A8-C5, by the export path —
 * both are the same long-running operation observed at a different moment, and
 * both must show the same honesty rule: a stage without a measured number
 * renders as indeterminate, never as the number the last stage reported.
 */
export default function useUpscalerLoading() {
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [percent, setPercent] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startedAtRef = useRef(0);

  useEffect(() => {
    if (!isLoading) {
      return undefined;
    }

    const interval = setInterval(() => {
      setElapsedMs(performance.now() - startedAtRef.current);
    }, 120);

    return () => clearInterval(interval);
  }, [isLoading]);

  const loadingLabel = useMemo(() => formatDuration(elapsedMs), [elapsedMs]);

  const startLoading = useCallback((nextStatus?: string): void => {
    startedAtRef.current = performance.now();
    setElapsedMs(0);
    setStatus(nextStatus || "Preparing upscaler");
    setPercent(null);
    setIsLoading(true);
  }, []);

  const updateLoadingStatus = useCallback(
    (nextStatus: string, nextPercent?: number): void => {
      setStatus(nextStatus);
      setPercent(nextPercent ?? null);
    },
    [],
  );

  const stopLoading = useCallback((): void => {
    setIsLoading(false);
    setStatus("");
    setPercent(null);
    setElapsedMs(0);
  }, []);

  return {
    elapsedMs,
    isLoading,
    loadingLabel,
    percent,
    startLoading,
    status,
    stopLoading,
    updateLoadingStatus,
  };
}
