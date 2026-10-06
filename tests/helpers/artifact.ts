import fs from "node:fs";
import { expect, type Download, type Locator, type Page } from "@playwright/test";
import { expectDownload } from "./downloads";

/**
 * PG-31: a per-tool spec has to answer "does this tool's *own parameter* change
 * the file it exports?", and the only honest way to answer it is to read the
 * exported pixels. `tests/helpers/downloads.ts` proves a download is a real file;
 * it deliberately stops there, so every spec that wanted a pixel claim wrote its
 * own decoder (`watermark.spec.ts`'s `diffPixels`, `image-adjust.spec.ts`'s
 * `readFilePixels`, `image-resizer.spec.ts`, `background-remover.spec.ts`,
 * `html-to-image.spec.ts`). Twelve more specs need the same thing, so this is the
 * owner rather than a thirteenth copy.
 *
 * The decode happens in the browser with `createImageBitmap`, the same decoder the
 * app's own canvases go through, on an `OffscreenCanvas` that never touches the
 * page. Two consequences worth stating: the reference and the preview are decoded
 * identically, so a difference belongs to the tool and not to the decoder; and the
 * RGBA bytes never cross the Playwright boundary — only this small summary does.
 *
 * `checksum` is FNV-1a over the raw RGBA data, which is why it is a one-directional
 * proof: different checksums prove different pixels, equal checksums do not prove
 * equal files. Specs assert the direction they mean.
 */

export type ArtifactFingerprint = {
  width: number;
  height: number;
  /** Encoded byte length as downloaded. */
  byteLength: number;
  /** FNV-1a over RGBA, hex. Pixels-in, file-out. */
  checksum: string;
  /** Pixels with `r === g === b` — a genuine greyscale count, not a hue filter. */
  greyPixels: number;
  /** Pixels a viewer would call red: bright, and clearly ahead of green and blue. */
  redPixels: number;
  /** Pixels with alpha other than 255 — the evidence a transparent export left. */
  transparentPixels: number;
};

/** Click something that must download, verify the file, and hand back its bytes. */
export async function downloadBytes(
  page: Page,
  click: () => Promise<void>,
  expectations: { extension?: string } = {},
): Promise<{ download: Download; bytes: Buffer; name: string }> {
  const download = await expectDownload(page, click, expectations);
  const filePath = await download.path();
  expect(filePath, `${download.suggestedFilename()} persisted`).not.toBeNull();
  return {
    download,
    name: download.suggestedFilename(),
    bytes: fs.readFileSync(filePath!),
  };
}

export function fingerprintImage(
  page: Page,
  bytes: Uint8Array,
  mimeType = "image/png",
): Promise<ArtifactFingerprint> {
  return page.evaluate(
    async ({ base64, mime }) => {
      const binary = atob(base64);
      const raw = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) raw[i] = binary.charCodeAt(i);
      const bitmap = await createImageBitmap(new Blob([raw], { type: mime }));
      // Read the size before anything closes the bitmap: a closed ImageBitmap
      // reports `width`/`height` as 0 while the pixels already copied into the
      // canvas stay correct — which is how the first run of this helper produced
      // real checksums and 0×0 dimensions.
      const width = bitmap.width;
      const height = bitmap.height;
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("no 2d context for the artifact decode");
      context.drawImage(bitmap, 0, 0);
      const data = context.getImageData(
        0,
        0,
        bitmap.width,
        bitmap.height,
      ).data;

      let hash = 0x811c9dc5;
      let grey = 0;
      let red = 0;
      let transparent = 0;
      for (let i = 0; i < data.length; i += 1) {
        hash ^= data[i]!;
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]!;
        const g = data[i + 1]!;
        const b = data[i + 2]!;
        const a = data[i + 3]!;
        if (r === g && g === b) grey += 1;
        if (r > 120 && r > g + 40 && r > b + 40) red += 1;
        if (a !== 255) transparent += 1;
      }
      bitmap.close?.();
      return {
        width,
        height,
        byteLength: raw.length,
        checksum: hash.toString(16).padStart(8, "0"),
        greyPixels: grey,
        redPixels: red,
        transparentPixels: transparent,
      };
    },
    { base64: Buffer.from(bytes).toString("base64"), mime: mimeType },
  );
}

/** Where every pixel brighter than the threshold sits, and how many there are. */
export type PaintedBounds = {
  width: number;
  height: number;
  count: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

/**
 * The bounds of the paint in an export, which is the question PG-34 turns on: a
 * renderer that writes past the edge of the canvas produces a clean file with part
 * of the drawing simply gone, and only the pixel bounds can tell that apart from a
 * correct one.
 *
 * `threshold` compares on all three channels, so it isolates *light laid on a dark
 * image* — on `small-image.png` (no channel-min above 128) the frame's translucent
 * white panel and its opaque white glyphs both register and nothing else does. On a
 * fixture that is itself white (`text-image.png`) nothing meaningful would, so specs
 * pick the instrument that matches the picture they uploaded.
 */
export function paintedBounds(
  page: Page,
  bytes: Uint8Array,
  options: { mimeType?: string; threshold?: number } = {},
): Promise<PaintedBounds | null> {
  const threshold = options.threshold ?? 150;
  return page.evaluate(
    async ({ base64, mime, cut }) => {
      const raw = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([raw], { type: mime }));
      const width = bitmap.width;
      const height = bitmap.height;
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("no 2d context for the painted-bounds decode");
      context.drawImage(bitmap, 0, 0);
      const data = context.getImageData(0, 0, width, height).data;
      let count = 0;
      let minX = width;
      let maxX = -1;
      let minY = height;
      let maxY = -1;
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = (y * width + x) * 4;
          if (
            data[i]! > cut &&
            data[i + 1]! > cut &&
            data[i + 2]! > cut
          ) {
            count += 1;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      bitmap.close?.();
      return count === 0 ? null : { count, height, maxX, maxY, minX, minY, width };
    },
    {
      base64: Buffer.from(bytes).toString("base64"),
      cut: threshold,
      mime: options.mimeType ?? "image/png",
    },
  );
}

/**
 * The two lines every pixel spec needs: click the thing that downloads, then read
 * what came back. Kept as one call because specs that separate them tend to forget
 * the decode half and assert on a filename alone.
 */
export async function exportFingerprint(
  page: Page,
  click: () => Promise<void>,
  expectations: { extension?: string; mimeType?: string } = {},
): Promise<{ name: string; bytes: Buffer; fingerprint: ArtifactFingerprint }> {
  const file = await downloadBytes(page, click, {
    extension: expectations.extension,
  });
  return {
    name: file.name,
    bytes: file.bytes,
    fingerprint: await fingerprintImage(page, file.bytes, expectations.mimeType),
  };
}

/**
 * What the page's canvases hold right now, as a cheap comparable string: per
 * canvas its size plus an FNV over a regular sample of its RGBA data.
 *
 * Sampled rather than hashed whole because a 958×1280 page is 4.9 MB of RGBA and
 * this runs on a poll. Stepping ~20,000 pixels is far coarser than the checksum
 * below and that is deliberate — this is a "did anything at all move" signal, not
 * an identity claim, and every repaint these tools make covers a glyph-sized
 * block of pixels.
 */
export function canvasSignature(page: Page): Promise<string> {
  return page.evaluate(() => {
    const parts: string[] = [];
    const canvases = Array.from(document.querySelectorAll("canvas"));
    canvases.forEach((canvas, index) => {
      const label = `${index}:${canvas.width}x${canvas.height}`;
      const context = canvas.getContext("2d");
      if (!context) {
        parts.push(`${label}:unreadable`);
        return;
      }
      let data: Uint8ClampedArray;
      try {
        data = context.getImageData(0, 0, canvas.width, canvas.height).data;
      } catch {
        // A tainted canvas (a cross-origin image was drawn into it) throws here.
        // Dimensions still tell a resize apart, which is the weaker claim.
        parts.push(`${label}:tainted`);
        return;
      }
      let hash = 0x811c9dc5;
      const step = Math.max(4, Math.floor(data.length / 80_000) & ~3);
      for (let i = 0; i < data.length; i += step) {
        hash ^= data[i]!;
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
      parts.push(`${label}:${hash.toString(16).padStart(8, "0")}`);
    });
    return parts.join("|");
  });
}

/**
 * Wait until the app has actually repainted after a parameter changed, and say
 * which repaint was owed if it never comes.
 *
 * This is the wait a spec needs on a route whose export gate does *not* cover the
 * paint — `advanced-cropper`, which scales at export time and never repaints its
 * preview when Output Width changes, and `image-to-line-art`, which re-traces at
 * export and whose preview is a debounced render nobody gates. Both were measured
 * honest from the first click in `reports/109` §3, so their artifacts need the
 * preview's own pixels as the settle signal.
 *
 * The nine creator routes PG-35 fixed no longer come here: their export button now
 * closes for the repaint, so `expectRepaintGate` and a `toBeEnabled()` are the
 * stronger claim — a gate regression fails an artifact assertion instead of hiding
 * inside a wait. The mechanism this helper was written around (an export gated on
 * `!imageSrc` over a canvas drawn 150 ms later) is what
 * `tests/unit/render-debounce-gate.test.ts` now refuses.
 *
 * Settling is defined as *changed from `previous`, then quiet for four
 * consecutive samples*. Quietness alone would be satisfied by the debounce window
 * itself — the canvas is perfectly still while the timer has not fired.
 */
export async function waitForNewRender(
  page: Page,
  previous: string,
  what: string,
): Promise<string> {
  let last = previous;
  let quiet = 0;
  await expect
    .poll(
      async () => {
        const current = await canvasSignature(page);
        if (current === last) {
          quiet += 1;
        } else {
          last = current;
          quiet = 0;
        }
        return quiet >= 4 && last !== previous ? "settled" : "waiting";
      },
      {
        message: `${what}: the page never repainted its canvas`,
        timeout: 25_000,
        intervals: [80, 80, 120],
      },
    )
    .toBe("settled");
  return last;
}

/**
 * PG-35, asserted where a user sits: change a parameter and the export control
 * closes for the repaint, then reopens on the finished frame.
 *
 * The disabled half starts polling *before* the mutation, because a 150 ms debounce
 * is shorter than a Playwright round-trip and an assertion that begins afterwards
 * can watch the window open and shut from the wrong side. The enabled half is the
 * settle signal every pixel assertion below then relies on: the button's own
 * honesty replaced the canvas-signature polling this file used to need.
 */
export async function expectRepaintGate(
  button: Locator,
  mutate: () => Promise<void>,
  what: string,
): Promise<void> {
  const closed = expect(
    button,
    `${what}: the export gate closes for the repaint`,
  ).toBeDisabled();
  await mutate();
  await closed;
  await expect(
    button,
    `${what}: the gate reopens only once the new frame is painted`,
  ).toBeEnabled({ timeout: 30_000 });
}

/**
 * The same image twice, with the claim the specs keep needing: the pixels moved,
 * and the failure message says which axis moved so a regression is diagnosable
 * without re-running the probe.
 */
export function expectPixelsChanged(
  before: ArtifactFingerprint,
  after: ArtifactFingerprint,
  what: string,
): void {
  expect(
    after.checksum,
    `${what}: the exported pixels are byte-for-byte the same picture ` +
      `(${before.width}x${before.height} → ${after.width}x${after.height}, ` +
      `checksum ${before.checksum})`,
  ).not.toBe(before.checksum);
}
