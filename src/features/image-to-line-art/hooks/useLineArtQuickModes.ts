import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { getLineArtQuickModeById, type LineArtSettings } from "../lib/index.js";

/**
 * The quick-mode chips are part of the panel, so the panel's reset has to clear
 * the active one: `DEFAULT_LINE_ART_SETTINGS` is reachable by a preset too, and a
 * reset that left a chip lit would show "custom" values under a preset's name.
 */
export default function useLineArtQuickModes(params: {
  setSettings: Dispatch<SetStateAction<LineArtSettings>>;
  resetSettings: () => void;
}) {
  const { setSettings, resetSettings } = params;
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
    onResetSettings: (): void => {
      setActiveQuickMode(null);
      resetSettings();
    },
  };
}
