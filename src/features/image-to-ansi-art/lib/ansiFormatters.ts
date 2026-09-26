import type {
  AnsiColorMode,
  AnsiOutputFormat,
} from "./ansiConstants.js";
import { colorsEqual, escapeSequence, type AnsiColor } from "./ansiPalette.js";

/** One rendered terminal cell; the grid rows produced by the renderer. */
export type AnsiCell = {
  char: string;
  foreground: AnsiColor | null;
  background: AnsiColor | null;
  colorMode: AnsiColorMode;
};

export function buildAnsiText(
  rows: AnsiCell[][],
  optimizeEscapeCodes: boolean,
  addResetAtEnd: boolean,
): string {
  let activeForeground: AnsiColor | null = null;
  let activeBackground: AnsiColor | null = null;

  const output = rows.map((row) => {
    let line = "";

    row.forEach((cell) => {
      if (
        !optimizeEscapeCodes ||
        !colorsEqual(activeForeground, cell.foreground)
      ) {
        line += escapeSequence(cell.foreground, false);
        activeForeground = cell.foreground;
      }

      if (
        !optimizeEscapeCodes ||
        !colorsEqual(activeBackground, cell.background)
      ) {
        line += escapeSequence(cell.background, true);
        activeBackground = cell.background;
      }

      line += cell.char;
    });

    line += "\u001b[0m";
    activeForeground = null;
    activeBackground = null;
    return line;
  });

  let text = output.join("\n");
  if (addResetAtEnd && !text.endsWith("\u001b[0m")) {
    text += "\u001b[0m";
  }

  return text;
}

export function formatAnsiOutput(
  text: string,
  format: AnsiOutputFormat,
): string {
  if (format === "javascript") {
    return JSON.stringify(text);
  }

  if (format === "json") {
    return JSON.stringify({ ansi: text }, null, 2);
  }

  return text;
}
