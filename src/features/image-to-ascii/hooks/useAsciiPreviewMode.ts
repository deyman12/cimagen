import { useState } from "react";

/** Preview toggle between the ASCII render and the source image. */
export default function useAsciiPreviewMode(
  initialMode: string = "ascii",
): {
  previewMode: string;
  setPreviewMode: (mode: string) => void;
} {
  const [previewMode, setPreviewMode] = useState<string>(initialMode);

  return {
    previewMode,
    setPreviewMode,
  };
}
