import { useState } from "react";
import { getLineArtQuickModeById, type LineArtSettings } from "../lib/index.js";

export default function useLineArtQuickModes(
  setSettings: React.Dispatch<React.SetStateAction<LineArtSettings>>,
) {
  const [activeQuickMode, setActiveQuickMode] = useState<string | null>(null);

  const updateSetting = <K extends keyof LineArtSettings>(
    key: K,
    value: LineArtSettings[K],
  ): void => {
    setActiveQuickMode(null);
    setSettings(
      (current) =>
        // Cast needed: computed generic key widens the inferred object literal.
        ({ ...current, [key]: value }) as LineArtSettings,
    );
  };

  const applyQuickMode = (modeId: string): void => {
    const mode = getLineArtQuickModeById(modeId);
    if (!mode) {
      return;
    }

    setActiveQuickMode(modeId);
    setSettings((current) => ({ ...current, ...mode.values }));
  };

  return {
    activeQuickMode,
    applyQuickMode,
    updateSetting,
  };
}
