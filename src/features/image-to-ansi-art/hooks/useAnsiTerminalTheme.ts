import { useMemo } from "react";
import { getTerminalThemeConfig } from "../lib/index.js";
import type { AnsiTerminalThemeName } from "../lib/ansiConstants.js";

export default function useAnsiTerminalTheme(theme: AnsiTerminalThemeName) {
  const terminalTheme = useMemo(() => getTerminalThemeConfig(theme), [theme]);

  return {
    terminalTheme,
  };
}
