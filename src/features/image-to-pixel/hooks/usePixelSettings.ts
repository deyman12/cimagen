import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import { DEFAULT_PIXEL_SETTINGS } from "../lib/index.js";

export default function usePixelSettings() {
  const { settings, setSettings, updateSetting, resetSettings, isDirty } =
    useResettableSettings(DEFAULT_PIXEL_SETTINGS);

  return {
    settings,
    setSettings,
    updateSetting,
    resetSettings,
    isDirty,
  };
}
