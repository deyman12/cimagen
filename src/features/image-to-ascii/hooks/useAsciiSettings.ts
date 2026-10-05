import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import {
  DEFAULT_ASCII_SETTINGS,
  DEFAULT_SORTED_CHARSET,
  getCharsetFromPreset,
  type AsciiCharsetPreset,
  type AsciiSettings,
} from "../lib/index.js";

/** Loose settings updater kept generic so each key carries its own value type. */
export type AsciiSettingUpdater = <K extends keyof AsciiSettings>(
  key: K,
  value: AsciiSettings[K],
) => void;

export type AsciiSettingsViewModel = ReturnType<typeof useAsciiSettings>;

export default function useAsciiSettings() {
  const {
    settings,
    setSettings,
    updateSetting,
    resetSettings,
    isDirty,
  } = useResettableSettings(DEFAULT_ASCII_SETTINGS);

  const updateCharsetPreset = (preset: AsciiCharsetPreset): void => {
    setSettings((current) => ({
      ...current,
      charsetPreset: preset,
      charset:
        preset === "custom"
          ? current.charset || DEFAULT_SORTED_CHARSET
          : getCharsetFromPreset(preset),
    }));
  };

  const updateCharset = (value: string): void => {
    setSettings((current) => ({
      ...current,
      charsetPreset: "custom",
      charset: value || DEFAULT_SORTED_CHARSET,
    }));
  };

  return {
    settings,
    updateCharset,
    updateCharsetPreset,
    updateSetting,
    resetSettings,
    isDirty,
  };
}
