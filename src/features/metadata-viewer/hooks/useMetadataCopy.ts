import { useEffect, useRef, useState } from "react";

export interface UseMetadataCopyOptions {
  onError?: (message: string) => void;
  timeout?: number;
}

export type MetadataCopyState = ReturnType<typeof useMetadataCopy>;

export default function useMetadataCopy({
  onError,
  timeout = 1800,
}: UseMetadataCopyOptions = {}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const copyText = async (key: string, value: unknown): Promise<boolean> => {
    if (value == null) {
      return false;
    }

    if (!navigator.clipboard?.writeText) {
      onError?.("Clipboard is not available in this browser.");
      return false;
    }

    try {
      await navigator.clipboard.writeText(String(value));

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      setCopiedKey(key);
      timeoutRef.current = setTimeout(() => {
        setCopiedKey(null);
      }, timeout);
      return true;
    } catch {
      onError?.("Failed to copy metadata. Please try again.");
      return false;
    }
  };

  return {
    copiedKey,
    copyText,
  };
}
