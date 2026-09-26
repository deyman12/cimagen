import { useState } from "react";
import type { PixelSettings } from "../lib/index.js";
import { DEFAULT_PIXEL_SETTINGS } from "../lib/index.js";

export default function usePixelSettings() {
  const [settings, setSettings] =
    useState<PixelSettings>(DEFAULT_PIXEL_SETTINGS);

  const updateSetting = <K extends keyof PixelSettings>(
    key: K,
    value: PixelSettings[K],
  ): void => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  return {
    settings,
    setSettings,
    updateSetting,
  };
}
