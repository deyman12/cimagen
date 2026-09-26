import { useEffect, useMemo, useRef, useState } from "react";
import { extractMetadata } from "../lib/metadataExtractor.js";
import type {
  MetadataExtractionResult,
  MetadataMethodName,
} from "../lib/metadataExtractor.js";
import { getMetadataMethodOption, normalizeMetadataTree } from "../lib/index.js";
import type { MetadataTreeNode } from "../lib/index.js";

export interface UseMetadataExtractionParams {
  file: File | null;
  method: MetadataMethodName;
}

export interface MetadataExtractionState {
  error: string | null;
  hasMetadata: boolean;
  isExtracting: boolean;
  methodOption: ReturnType<typeof getMetadataMethodOption>;
  result: MetadataExtractionResult | null;
  rows: MetadataTreeNode[];
}

export default function useMetadataExtraction({
  file,
  method,
}: UseMetadataExtractionParams): MetadataExtractionState {
  const [error, setError] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [result, setResult] = useState<MetadataExtractionResult | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (!file) {
      setError(null);
      setIsExtracting(false);
      setResult(null);
      return;
    }

    // Flow-narrowed copy for the async closure (parameters lose narrowing in
    // deferred callbacks; the value is identical).
    const targetFile: File = file;
    let isActive = true;
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    setIsExtracting(true);
    setError(null);
    setResult(null);

    void (async () => {
      try {
        const nextResult = await extractMetadata(targetFile, method);

        if (!isActive || requestRef.current !== requestId) {
          return;
        }

        setResult(nextResult);
        setError(
          nextResult.success
            ? null
            : nextResult.error || "Failed to extract metadata.",
        );
      } catch (extractionError) {
        console.error(extractionError);

        if (!isActive || requestRef.current !== requestId) {
          return;
        }

        setResult(null);
        setError("Failed to extract metadata. Please try again.");
      } finally {
        if (isActive && requestRef.current === requestId) {
          setIsExtracting(false);
        }
      }
    })();

    return () => {
      isActive = false;
    };
  }, [file, method]);

  const rows = useMemo(
    () => normalizeMetadataTree(result?.data || null),
    [result?.data],
  );

  return {
    error,
    hasMetadata: rows.length > 0,
    isExtracting,
    methodOption: getMetadataMethodOption(method),
    result,
    rows,
  };
}
