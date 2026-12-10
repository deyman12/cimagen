/**
 * Barcode encoding: CODE128 and EAN-13, hand-rolled.
 *
 * CODE128 encodes in code set B (printable ASCII) with code set C
 * latched in for digit runs, where a run is at least four digits — or
 * the whole text when the text is all digits. A run of odd length
 * spends its first digit in B so the rest pairs up evenly. The
 * checksum is the weighted sum every CODE128 reader expects:
 * start value plus each symbol value times its 1-based position,
 * modulo 103.
 *
 * EAN-13 takes twelve digits and computes the thirteenth, or takes
 * thirteen and validates it. The first digit never prints as bars; it
 * selects the L/G parity pattern of the left group, exactly as the
 * standard lays out.
 *
 * Both encoders return the module string — one character per module,
 * `1` for a bar and `0` for a space, quiet zones excluded — and the
 * renderers (canvas and SVG) walk that string, so the two exports can
 * never disagree about the code itself.
 */

export type BarcodeSymbology = "code128" | "ean13";

export interface BarcodeSettings {
  symbology: BarcodeSymbology;
  /** Width of one module in pixels, 1..6. */
  moduleWidth: number;
  /** Bar height in pixels, 40..200. */
  barHeight: number;
  /** Draw the human-readable text under the bars. */
  showText: boolean;
}

export const DEFAULT_BARCODE_SETTINGS: BarcodeSettings = {
  symbology: "code128",
  moduleWidth: 3,
  barHeight: 100,
  showText: true,
};

export interface BarcodeSymbologyOption {
  id: BarcodeSymbology;
  label: string;
}

export const BARCODE_SYMBOLOGIES: BarcodeSymbologyOption[] = [
  { id: "code128", label: "CODE128" },
  { id: "ean13", label: "EAN-13" },
];

export interface EncodedBarcode {
  /** The text a reader returns (for EAN-13, all thirteen digits). */
  text: string;
  /** Modules, `1` = bar, `0` = space. Quiet zones excluded. */
  modules: string;
  /** Quiet zone widths in modules, [left, right]. */
  quietZone: [number, number];
}

// ---------------------------------------------------------------------------
// CODE128
// ---------------------------------------------------------------------------

/** Bar/space width patterns for symbol values 0..106 (106 is the stop). */
export const CODE128_PATTERNS: readonly string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213",
  "122312", "132212", "221213", "221312", "231212", "112232", "122132",
  "122231", "113222", "123122", "123221", "223211", "221132", "221231",
  "213212", "223112", "312131", "311222", "321122", "321221", "312212",
  "322112", "322211", "212123", "212321", "232121", "111323", "131123",
  "131321", "112313", "132113", "132311", "211313", "231113", "231311",
  "112133", "112331", "132131", "113123", "113321", "133121", "313121",
  "211331", "231131", "213113", "213311", "213131", "311123", "311321",
  "331121", "312113", "312311", "332111", "314111", "221411", "431111",
  "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114",
  "413111", "241112", "134111", "111242", "121142", "121241", "114212",
  "124112", "124211", "411212", "421112", "421211", "212141", "214121",
  "412121", "111143", "111341", "131141", "114113", "114311", "411113",
  "411311", "113141", "114131", "311141", "411131", "211412", "211214",
  "211232", "2331112",
];

const START_B = 104;
const START_C = 105;
const LATCH_TO_C = 99;
const LATCH_TO_B = 100;
const STOP = 106;

/** Expand one symbol's width pattern into modules, starting with a bar. */
export function code128ModulesForValue(value: number): string {
  const pattern = CODE128_PATTERNS[value] ?? "";
  let modules = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const width = Number(pattern[i]);
    modules += (i % 2 === 0 ? "1" : "0").repeat(width);
  }
  return modules;
}

/** The CODE128 checksum over [start, ...data] symbol values. */
export function code128Checksum(values: readonly number[]): number {
  let sum = values[0] ?? 0;
  for (let i = 1; i < values.length; i += 1) {
    sum += (values[i] ?? 0) * i;
  }
  return sum % 103;
}

const isDigit = (ch: string): boolean => ch >= "0" && ch <= "9";

/**
 * The symbol values for a text, start and checksum included, stop
 * excluded. Throws with a reader-facing message on unusable input:
 * set B covers printable ASCII (codes 32..126) and nothing else.
 */
export function encodeCode128Symbols(text: string): number[] {
  if (!text) throw new Error("Enter some text to encode.");
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 32 || code > 126) {
      throw new Error(
        `CODE128 set B encodes printable ASCII only; "${ch}" is not supported.`,
      );
    }
  }

  const allDigits = /^\d+$/.test(text);
  const symbols: number[] = [];

  if (allDigits && text.length >= 2) {
    symbols.push(START_C);
    const pairEnd = text.length % 2 === 0 ? text.length : text.length - 1;
    for (let i = 0; i < pairEnd; i += 2) {
      symbols.push(Number(text.slice(i, i + 2)));
    }
    if (pairEnd < text.length) {
      symbols.push(LATCH_TO_B);
      symbols.push((text.charCodeAt(text.length - 1) ?? 48) - 32);
    }
  } else {
    symbols.push(START_B);
    let inC = false;
    let i = 0;
    while (i < text.length) {
      let runEnd = i;
      while (runEnd < text.length && isDigit(text[runEnd] ?? "")) runEnd += 1;
      const runLength = runEnd - i;
      if (runLength >= 4) {
        let cursor = i;
        if (runLength % 2 === 1) {
          // Spend the run's first digit in B so the rest pairs evenly.
          if (inC) {
            symbols.push(LATCH_TO_B);
            inC = false;
          }
          symbols.push((text.charCodeAt(cursor) ?? 48) - 32);
          cursor += 1;
        }
        if (!inC) {
          symbols.push(LATCH_TO_C);
          inC = true;
        }
        for (; cursor < runEnd; cursor += 2) {
          symbols.push(Number(text.slice(cursor, cursor + 2)));
        }
        i = runEnd;
      } else {
        if (inC) {
          symbols.push(LATCH_TO_B);
          inC = false;
        }
        symbols.push((text.charCodeAt(i) ?? 32) - 32);
        i += 1;
      }
    }
    // No latch back at the end: the checksum and stop follow directly,
    // whatever set the last data symbol used.
  }

  symbols.push(code128Checksum(symbols));
  return symbols;
}

/** Encode CODE128 text into a module string. Throws on invalid input. */
export function encodeCode128(text: string): EncodedBarcode {
  const symbols = encodeCode128Symbols(text);
  const modules =
    symbols.map(code128ModulesForValue).join("") +
    code128ModulesForValue(STOP);
  return { text, modules, quietZone: [10, 10] };
}

// ---------------------------------------------------------------------------
// EAN-13
// ---------------------------------------------------------------------------

const EAN_L = [
  "0001101", "0011001", "0010011", "0111101", "0100011",
  "0110001", "0101111", "0111011", "0110111", "0001011",
];
const EAN_G = [
  "0100111", "0110011", "0011011", "0100001", "0011101",
  "0111001", "0000101", "0010001", "0001001", "0010111",
];
const EAN_R = [
  "1110010", "1100110", "1101100", "1000010", "1011100",
  "1001110", "1010000", "1000100", "1001000", "1110100",
];
/** Left-group parity per first digit, L = odd parity, G = even. */
const EAN_PARITY = [
  "LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG",
  "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL",
];

/** The EAN-13 check digit for the first twelve digits. */
export function ean13CheckDigit(firstTwelve: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(firstTwelve[i] ?? 0);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Encode EAN-13: twelve digits get their check digit computed, a
 * thirteenth is validated against it. Throws on anything else.
 */
export function encodeEan13(input: string): EncodedBarcode {
  const text = input.trim();
  if (!/^\d{12,13}$/.test(text)) {
    throw new Error("EAN-13 needs 12 digits (the 13th is computed) or 13.");
  }
  const check = ean13CheckDigit(text.slice(0, 12));
  if (text.length === 13 && Number(text[12]) !== check) {
    throw new Error(
      `Check digit mismatch: those twelve digits take ${check}, not ${text[12]}.`,
    );
  }
  const digits = text.slice(0, 12) + String(check);
  const parity = EAN_PARITY[Number(digits[0])] ?? "LLLLLL";
  let modules = "101";
  for (let i = 0; i < 6; i += 1) {
    const digit = Number(digits[1 + i]);
    modules += (parity[i] === "L" ? EAN_L[digit] : EAN_G[digit]) ?? "";
  }
  modules += "01010";
  for (let i = 0; i < 6; i += 1) {
    modules += EAN_R[Number(digits[7 + i])] ?? "";
  }
  modules += "101";
  return { text: digits, modules, quietZone: [11, 7] };
}

// ---------------------------------------------------------------------------
// Shared encoding + rendering
// ---------------------------------------------------------------------------

/** Encode under a symbology. Throws with a reader-facing message. */
export function encodeBarcode(
  text: string,
  symbology: BarcodeSymbology,
): EncodedBarcode {
  return symbology === "ean13" ? encodeEan13(text) : encodeCode128(text);
}

/** Total canvas/SVG size for an encoded barcode under the settings. */
export function barcodeSize(
  encoded: EncodedBarcode,
  settings: BarcodeSettings,
): { width: number; height: number } {
  const moduleCount =
    encoded.quietZone[0] + encoded.modules.length + encoded.quietZone[1];
  return {
    width: moduleCount * settings.moduleWidth,
    height: settings.barHeight + (settings.showText ? TEXT_BAND : 0),
  };
}

/** Vertical room the human-readable line takes under the bars. */
export const TEXT_BAND = 28;

/** Draw the barcode onto a canvas: white ground, black bars, text band. */
export function renderBarcodeCanvas(
  canvas: HTMLCanvasElement,
  encoded: EncodedBarcode,
  settings: BarcodeSettings,
): void {
  const { width, height } = barcodeSize(encoded, settings);
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to acquire 2D canvas context.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#000000";
  let x = encoded.quietZone[0] * settings.moduleWidth;
  for (const module of encoded.modules) {
    if (module === "1") {
      context.fillRect(x, 0, settings.moduleWidth, settings.barHeight);
    }
    x += settings.moduleWidth;
  }
  if (settings.showText) {
    context.font = "600 16px ui-monospace, SFMono-Regular, Menlo, monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(encoded.text, width / 2, settings.barHeight + TEXT_BAND / 2);
  }
}

/** The same barcode as a standalone SVG document string. */
export function barcodeSvg(
  encoded: EncodedBarcode,
  settings: BarcodeSettings,
): string {
  const { width, height } = barcodeSize(encoded, settings);
  const rects: string[] = [];
  let x = encoded.quietZone[0] * settings.moduleWidth;
  let runStart: number | null = null;
  const flush = (end: number): void => {
    if (runStart === null) return;
    rects.push(
      `<rect x="${runStart}" y="0" width="${end - runStart}" height="${settings.barHeight}"/>`,
    );
    runStart = null;
  };
  for (const module of encoded.modules) {
    if (module === "1" && runStart === null) runStart = x;
    if (module === "0") flush(x);
    x += settings.moduleWidth;
  }
  flush(x);
  const text = settings.showText
    ? `<text x="${width / 2}" y="${settings.barHeight + TEXT_BAND / 2}" font-family="monospace" font-size="16" font-weight="600" text-anchor="middle" dominant-baseline="middle">${escapeXml(encoded.text)}</text>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#ffffff"/><g fill="#000000">${rects.join("")}</g>${text}</svg>`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** A download name for the encoded text, e.g. `barcode-code128-hello`. */
export function barcodeFilename(encoded: EncodedBarcode, symbology: BarcodeSymbology): string {
  const slug = encoded.text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return `barcode-${symbology}${slug ? `-${slug}` : ""}`;
}
