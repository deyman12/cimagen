import { useState } from "react";

export default function useEmojiPreviewMode(initialMode: string = "mosaic") {
  const [previewMode, setPreviewMode] = useState<string>(initialMode);

  return {
    previewMode,
    setPreviewMode,
  };
}
