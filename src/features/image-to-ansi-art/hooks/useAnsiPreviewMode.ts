import { useState } from "react";
import type { AnsiPreviewModeName } from "../lib/ansiConstants.js";

export default function useAnsiPreviewMode(
  initialMode: AnsiPreviewModeName = "ansi",
) {
  const [previewMode, setPreviewMode] =
    useState<AnsiPreviewModeName>(initialMode);

  return {
    previewMode,
    setPreviewMode,
  };
}
