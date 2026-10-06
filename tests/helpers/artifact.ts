import fs from "node:fs";
import { expect, type Download, type Page } from "@playwright/test";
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
 * This exists because `PNG` enables on the *input* state, not the rendered one:
 * the creator hooks gate export with something like `disabled: !imageSrc` and then
 * draw behind a 150 ms debounce plus an async image decode
 * (`useDuotoneCreator.ts:104`, `:184`). So a spec that clicks the instant
 * `toBeEnabled()` lands gets the previous frame — which is what 15 of the 25 PG-31
 * tests did on their first run, and what PG-35 records as a product defect. A real
 * user watches the preview and clicks when it has stopped changing; this is that
 * wait, made of the preview's own pixels rather than a guessed timeout.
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
 * The weaker half of `waitForNewRender`: the canvas has been still for four
 * samples, whether or not it ever moved. Used before an *at-rest* export, where
 * the page rendered on mount and there is no earlier frame to be different from.
 */
export async function waitForRenderQuiet(
  page: Page,
  what: string,
): Promise<string> {
  let last = "";
  let quiet = 0;
  await expect
    .poll(
      async () => {
        const current = await canvasSignature(page);
        quiet = current === last ? quiet + 1 : 0;
        last = current;
        return quiet >= 3 ? "quiet" : "moving";
      },
      {
        message: `${what}: the page's canvas would not stop changing`,
        timeout: 25_000,
        intervals: [80, 80, 120],
      },
    )
    .toBe("quiet");
  return last;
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
