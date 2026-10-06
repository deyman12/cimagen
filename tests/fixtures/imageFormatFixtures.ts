import { deflateSync } from "node:zlib";

/**
 * IN-03 item 2b / IN-11: per-format upload fixtures, generated from bytes
 * rather than committed as binaries.
 *
 * The format promise the product makes is a MIME list (`fileTypes.ts` accepts
 * seven types) while the copy the user reads is shorter. Nothing in the repo
 * proved which of those types a browser can actually decode and re-encode, so
 * the census could not say whether GIF/BMP/SVG support is real or only
 * validation-legal. These fixtures exist to answer that at the upload surface.
 *
 * **One picture, four encodings.** PNG, GIF, BMP and SVG are all built from the
 * same 22x22 four-quadrant image, so a tool's output can be compared *across*
 * formats: identical colours mean the decode was faithful, not merely that
 * something rendered. JPEG and WebP are deliberately not generated here —
 * JPEG is lossy, so exact hex equality would be a false claim, and both already
 * exist as committed assets. Those two legs assert the pipeline, not fidelity.
 *
 * Why these sizes/shapes are what they are:
 *  - 22x22: `22 * 3 = 66`, so the BMP row stride pads to 68. That exercises the
 *    row padding a hand-written encoder most often gets wrong.
 *  - GIF LZW: minimum code size 8 with a 256-entry global table and a CLEAR code
 *    every 200 symbols. The table therefore never reaches 512, so every code is
 *    exactly 9 bits and the code-size-growth off-by-one — the classic way a
 *    hand-written GIF breaks — cannot occur. Chrome's decoder is the verifier.
 *  - `BOUNDARY_BYTES`: `isValidSize` is `size <= 20 * 1024 * 1024`, so the exact
 *    limit is a real acceptance case, not a rounding artefact.
 *
 * Determinism is a pure function of constants — `tests/unit/format-fixtures.test.ts`
 * pins each encoding's sha256 prefix, so a later change is a decision rather
 * than drift. That test is the only owner of the digests; listing them here
 * too would just create a second copy to fall out of date.
 */

export const PROBE_SIZE = 22;
export const PROBE_HALF = PROBE_SIZE / 2;
/** Top-left, top-right, bottom-left, bottom-right. */
export const PROBE_COLORS = ["#e63946", "#457b9d", "#1d3557", "#f1faee"] as const;

/** The shared product size cap, in bytes: `fileValidation.ts:55`. */
export const BOUNDARY_BYTES = 20 * 1024 * 1024;

export type ProbeFormat = "png" | "gif" | "bmp" | "svg";

export type BufferFile = {
  name: string;
  mimeType: string;
  buffer: Uint8Array;
};

export function probeHex(index: number): string {
  const hex = PROBE_COLORS[index];
  if (!hex) throw new Error(`probe colour index out of range: ${index}`);
  return hex;
}

/** 0..3 for the quadrant containing (x, y) in top-left origin coordinates. */
export function probeColorIndex(x: number, y: number): number {
  return (y < PROBE_HALF ? 0 : 2) + (x < PROBE_HALF ? 0 : 1);
}

function hexToRgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

// ---------------------------------------------------------------- PNG

/** CRC-32 as PNG uses it: polynomial 0xEDB88320, inverted in and out. */
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = -1;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ (bytes[i] ?? 0)) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ -1) >>> 0;
}

/** `length | type+data | crc(type+data)` — the CRC sits after the body. */
function chunk(type: string, data: Uint8Array): number[] {
  const out: number[] = [];
  const len = data.length;
  out.push((len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff);
  const body: number[] = [];
  for (let i = 0; i < type.length; i += 1) body.push(type.charCodeAt(i));
  for (let i = 0; i < data.length; i += 1) body.push(data[i] ?? 0);
  for (const b of body) out.push(b);
  const crc = crc32(Uint8Array.from(body));
  out.push((crc >>> 24) & 0xff, (crc >>> 16) & 0xff, (crc >>> 8) & 0xff, crc & 0xff);
  return out;
}

/** 24-bit truecolour, filter 0 on every row, single deflate stream. */
export function buildProbePng(): Uint8Array {
  const ihdr = new Uint8Array(13);
  const put32 = (o: number, v: number) => {
    ihdr[o] = (v >>> 24) & 0xff;
    ihdr[o + 1] = (v >>> 16) & 0xff;
    ihdr[o + 2] = (v >>> 8) & 0xff;
    ihdr[o + 3] = v & 0xff;
  };
  put32(0, PROBE_SIZE);
  put32(4, PROBE_SIZE);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const raw: number[] = [];
  for (let y = 0; y < PROBE_SIZE; y += 1) {
    raw.push(0); // filter type: None
    for (let x = 0; x < PROBE_SIZE; x += 1) {
      const [r, g, b] = hexToRgb(probeHex(probeColorIndex(x, y)));
      raw.push(r, g, b);
    }
  }
  const idat = deflateSync(Uint8Array.from(raw), { level: 9 });

  const bytes: number[] = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (const b of chunk("IHDR", ihdr)) bytes.push(b);
  for (const b of chunk("IDAT", new Uint8Array(idat))) bytes.push(b);
  for (const b of chunk("IEND", new Uint8Array(0))) bytes.push(b);
  return Uint8Array.from(bytes);
}

/**
 * A PNG that is one byte over the product cap. Everything after `IEND` is
 * ignored by a conforming decoder, so the image is still fully valid — which is
 * the point: the *size* rule is what must reject it, not a broken file.
 */
export function buildOversizedPng(): Uint8Array {
  const base = buildProbePng();
  const out = new Uint8Array(BOUNDARY_BYTES + 1);
  out.set(base, 0);
  return out;
}

/** Exactly at the cap: `isValidSize` uses `<=`, so this must be accepted. */
export function buildBoundaryPng(): Uint8Array {
  const base = buildProbePng();
  const out = new Uint8Array(BOUNDARY_BYTES);
  out.set(base, 0);
  return out;
}

/** `oversizedFile()` / `boundaryFile()` — the same PNG at either side of the cap. */
export function oversizedFile(): BufferFile {
  return { name: "oversized.png", mimeType: "image/png", buffer: buildOversizedPng() };
}

export function boundaryFile(): BufferFile {
  return { name: "boundary.png", mimeType: "image/png", buffer: buildBoundaryPng() };
}

// ---------------------------------------------------------------- GIF

/** LSB-first bit packing, the order GIF code bytes use. */
function packCodes(codes: number[], bits: number): Uint8Array {
  const out: number[] = [];
  let acc = 0;
  let accBits = 0;
  const mask = (1 << bits) - 1;
  for (const code of codes) {
    acc |= (code & mask) << accBits;
    accBits += bits;
    while (accBits >= 8) {
      out.push(acc & 0xff);
      acc >>>= 8;
      accBits -= 8;
    }
  }
  if (accBits > 0) out.push(acc & 0xff);
  return Uint8Array.from(out);
}

export function buildProbeGif(): Uint8Array {
  const CLEAR = 256;
  const EOI = 257;
  const LITERAL_BUDGET = 200; // keeps next_code <= 457, so the width stays 9

  const bytes: number[] = [];
  const push = (...values: number[]) => {
    for (const v of values) bytes.push(v & 0xff);
  };
  const push16 = (v: number) => push(v & 0xff, (v >> 8) & 0xff);

  push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61); // "GIF89a"
  push16(PROBE_SIZE); // logical screen width
  push16(PROBE_SIZE); // height
  push(0x80 | 0x70 | 0x07); // packed: GCT follows, 8-bit colour resolution, 2^(7+1)=256 entries
  push(0x00); // background colour index
  push(0x00); // pixel aspect ratio
  for (let i = 0; i < 256; i += 1) {
    if (i < PROBE_COLORS.length) {
      const [r, g, b] = hexToRgb(probeHex(i));
      push(r, g, b);
    } else {
      const v = (i * 7) & 0xff; // deterministic filler, never referenced
      push(v, v, v);
    }
  }

  push(0x2c); // image separator
  push16(0); // left
  push16(0); // top
  push16(PROBE_SIZE);
  push16(PROBE_SIZE);
  push(0x00); // no local table, not interlaced

  push(0x08); // LZW minimum code size
  const codes: number[] = [];
  let seen = 0;
  for (let y = 0; y < PROBE_SIZE; y += 1) {
    for (let x = 0; x < PROBE_SIZE; x += 1) {
      if (seen % LITERAL_BUDGET === 0) codes.push(CLEAR);
      codes.push(probeColorIndex(x, y));
      seen += 1;
    }
  }
  codes.push(EOI);
  const packed = packCodes(codes, 9);
  for (let i = 0; i < packed.length; i += 255) {
    const block = packed.subarray(i, Math.min(i + 255, packed.length));
    push(block.length); // sub-block length
    for (const b of block) push(b);
  }
  push(0x00); // block terminator
  push(0x3b); // trailer
  return Uint8Array.from(bytes);
}

// ---------------------------------------------------------------- BMP

export function buildProbeBmp(): Uint8Array {
  const stride = Math.ceil((PROBE_SIZE * 3) / 4) * 4;
  const headerBytes = 54;
  const out = new Uint8Array(headerBytes + stride * PROBE_SIZE);
  const put16 = (o: number, v: number) => {
    out[o] = v & 0xff;
    out[o + 1] = (v >> 8) & 0xff;
  };
  const put32 = (o: number, v: number) => {
    out[o] = v & 0xff;
    out[o + 1] = (v >> 8) & 0xff;
    out[o + 2] = (v >> 16) & 0xff;
    out[o + 3] = (v >>> 24) & 0xff;
  };

  put16(0, 0x4d42); // "BM", written as a little-endian 16-bit value
  put32(2, out.length);
  put32(10, headerBytes); // pixel data offset
  put32(14, 40); // BITMAPINFOHEADER
  put32(18, PROBE_SIZE);
  put32(22, PROBE_SIZE); // positive height: rows are stored bottom-up
  put16(26, 1); // colour planes
  put16(28, 24); // bits per pixel
  put32(30, 0); // BI_RGB, uncompressed
  put32(34, stride * PROBE_SIZE);
  put32(38, 2835); // 72 dpi
  put32(42, 2835);
  put32(46, 0); // palette entries
  put32(50, 0); // important entries

  for (let row = 0; row < PROBE_SIZE; row += 1) {
    const y = PROBE_SIZE - 1 - row;
    for (let x = 0; x < PROBE_SIZE; x += 1) {
      const [r, g, b] = hexToRgb(probeHex(probeColorIndex(x, y)));
      const o = headerBytes + row * stride + x * 3;
      out[o] = b;
      out[o + 1] = g;
      out[o + 2] = r;
    }
    // stride padding stays zero
  }
  return out;
}

// ---------------------------------------------------------------- SVG

export function buildProbeSvg(): string {
  const rects: string[] = [];
  for (let i = 0; i < PROBE_COLORS.length; i += 1) {
    const x = i % 2 === 0 ? 0 : PROBE_HALF;
    const y = i < 2 ? 0 : PROBE_HALF;
    rects.push(
      `<rect x="${x}" y="${y}" width="${PROBE_HALF}" height="${PROBE_HALF}" fill="${probeHex(i)}"/>`,
    );
  }
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PROBE_SIZE}" height="${PROBE_SIZE}" viewBox="0 0 ${PROBE_SIZE} ${PROBE_SIZE}">`,
    ...rects,
    "</svg>",
  ].join("");
}

// ---------------------------------------------------------------- registry

/** The four generated encodings, in the order `fileTypes.ts` lists them. */
export function probeFixture(format: ProbeFormat): BufferFile {
  switch (format) {
    case "png":
      return { name: "probe.png", mimeType: "image/png", buffer: buildProbePng() };
    case "gif":
      return { name: "probe.gif", mimeType: "image/gif", buffer: buildProbeGif() };
    case "bmp":
      return { name: "probe.bmp", mimeType: "image/bmp", buffer: buildProbeBmp() };
    case "svg":
      return {
        name: "probe.svg",
        mimeType: "image/svg+xml",
        buffer: Uint8Array.from(new TextEncoder().encode(buildProbeSvg())),
      };
  }
}

/**
 * The `accept` attribute every image picker in the product publishes —
 * `getImageAcceptAttribute()` at `src/shared/lib/fileValidation.ts:95`. Written
 * out as a literal on purpose: a browser test that recomputed it from the source
 * function could only ever prove the DOM matched the DOM.
 */
export const ACCEPT_MIME_LIST =
  "image/jpeg,image/jpg,image/png,image/webp,image/gif,image/bmp,image/svg+xml";

/** A file of the given MIME that is not an image at all — the negative control. */
export function nonImageFile(mimeType: string, name: string): BufferFile {
  return {
    name,
    mimeType,
    buffer: Uint8Array.from(new TextEncoder().encode("not an image\n")),
  };
}

// ---------------------------------------------------------------- TIFF

/**
 * A real, decodable TIFF that carries EXIF tags — `metadata-viewer`'s seven-name
 * sentence names TIFF and nothing in this repo had ever been read by it.
 *
 * Unlike the four `ProbeFormat` encodings this file is not here to prove pixel
 * fidelity: Chromium has no TIFF image decoder, so whether the *preview* renders
 * is itself a measurement, not an assumption to bake into the fixture. What the
 * file must guarantee is that the container and its tags are valid, because
 * "the tool read no metadata from it" is only interesting when the file really
 * has some.
 *
 * Little-endian, one IFD, uncompressed RGB, same 22x22 quadrant picture, plus
 * the two tags every camera writes (`Make`, `Model`) as the thing to look for.
 * Offsets are computed, not hand-counted, so adding a tag cannot silently
 * invalidate the file.
 *
 * The tag numbers are the trap this fixture nearly shipped with: `Make` is
 * 0x010F (271) and `Model` 0x0110 (272). 270 is `ImageDescription`, so writing
 * "CimaGen" at 270 and "probe-tiff" at 271 produces a *structurally perfect*
 * TIFF that exifr happily reads — and reports the camera maker as `probe-tiff`.
 * A field count cannot see that; only reading the tag names back can, which is
 * why the browser leg asserts `Make`/`Model` by name.
 */
const TIFF_TAG_VALUES: Array<{ tag: number; type: number; count: number; value: number }> = [
  { tag: 256, type: 3, count: 1, value: PROBE_SIZE }, // ImageWidth
  { tag: 257, type: 3, count: 1, value: PROBE_SIZE }, // ImageLength
  { tag: 259, type: 3, count: 1, value: 1 }, // Compression: none
  { tag: 262, type: 3, count: 1, value: 2 }, // PhotometricInterpretation: RGB
  { tag: 277, type: 3, count: 1, value: 3 }, // SamplesPerPixel
  { tag: 278, type: 3, count: 1, value: PROBE_SIZE }, // RowsPerStrip: one strip
];

const TIFF_MAKE = "CimaGen\0";
const TIFF_MODEL = "probe-tiff\0";
export function buildProbeTiff(): Uint8Array {
  const pixelBytes = PROBE_SIZE * PROBE_SIZE * 3;
  const bitsPerSample = new Uint8Array([8, 0, 8, 0, 8, 0]); // three SHORTs

  // Header(8) | strip | BitsPerSample(6) | Make | Model | IFD
  const stripOffset = 8;
  const bitsOffset = stripOffset + pixelBytes;
  const makeOffset = bitsOffset + bitsPerSample.length;
  const modelOffset = makeOffset + TIFF_MAKE.length;
  const ifdOffset = modelOffset + TIFF_MODEL.length;

  // 12-byte entries: the six inline tags, three string/short values by offset,
  // and the two LONGs that describe the strip.
  const entries = [
    ...TIFF_TAG_VALUES,
    { tag: 258, type: 3, count: 3, value: bitsOffset }, // BitsPerSample
    { tag: 271, type: 2, count: TIFF_MAKE.length, value: makeOffset }, // Make
    { tag: 272, type: 2, count: TIFF_MODEL.length, value: modelOffset }, // Model
    { tag: 273, type: 4, count: 1, value: stripOffset }, // StripOffsets
    { tag: 279, type: 4, count: 1, value: pixelBytes }, // StripByteCounts
  ].sort((a, b) => a.tag - b.tag);

  const out = new Uint8Array(ifdOffset + 2 + entries.length * 12 + 4);
  const view = new DataView(out.buffer);
  const putU16 = (o: number, v: number) => view.setUint16(o, v, true);
  const putU32 = (o: number, v: number) => view.setUint32(o, v, true);

  putU16(0, 0x4949); // "II": little-endian
  putU16(2, 42); // classic TIFF magic
  putU32(4, ifdOffset);

  for (let row = 0; row < PROBE_SIZE; row += 1) {
    for (let x = 0; x < PROBE_SIZE; x += 1) {
      const [r, g, b] = hexToRgb(probeHex(probeColorIndex(x, row)));
      const o = stripOffset + (row * PROBE_SIZE + x) * 3;
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
    }
  }
  out.set(bitsPerSample, bitsOffset);
  out.set(new TextEncoder().encode(TIFF_MAKE), makeOffset);
  out.set(new TextEncoder().encode(TIFF_MODEL), modelOffset);

  putU16(ifdOffset, entries.length);
  entries.forEach((entry, i) => {
    const o = ifdOffset + 2 + i * 12;
    putU16(o, entry.tag);
    putU16(o + 2, entry.type);
    putU32(o + 4, entry.count);
    // Type 3 with count 1 is a SHORT written in the low two bytes of the field;
    // an offset (types 2/4, or type 3 with count > 1) is the field itself.
    if (entry.type === 3 && entry.count === 1) {
      putU16(o + 8, entry.value);
      putU16(o + 10, 0);
    } else {
      putU32(o + 8, entry.value);
    }
  });
  putU32(ifdOffset + 2 + entries.length * 12, 0); // no further IFD

  return out;
}

/** The TIFF as the file input sees it: the MIME `accept` offers but `isValidImage` rejects. */
export function metadataProbeTiff(): BufferFile {
  return { name: "probe.tiff", mimeType: "image/tiff", buffer: buildProbeTiff() };
}

// ---------------------------------------------------------------- AVIF

/**
 * A real AVIF of the same 22x22 quadrant picture — EX-01's compressor claims
 * AVIF *input*, and, following the TIFF lesson above, a name with no fixture
 * cannot be proved.
 *
 * This one is not hand-encoded: AVIF wraps an AV1 bitstream, and a hand-written
 * AV1 encoder would be the fixture's own untested bug. The bytes come from one
 * deterministic ffmpeg invocation over `buildProbePng()` output
 * (`ffmpeg -i probe-22.png -c:v libaom-av1 -cpu-used 8 -crf 20 -pix_fmt yuv420p
 * -f avif probe-22.avif`, ffmpeg 7.1.1), embedded as base64 so the repository
 * still carries text, not a binary — 344 bytes either way. Re-running the
 * command is how the digest is regenerated, not silently re-frozen.
 *
 * Like JPEG and WebP, this leg asserts the pipeline, not pixel fidelity:
 * lossy yuv420p cannot round-trip `#e63946` to the exact hex. What the fixture
 * must guarantee is that Chromium can decode it — the fact the compressor's
 * wider claim rests on ("browsers decode AVIF"), measured, not assumed.
 */
const PROBE_AVIF_B64 =
  "AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAAD5bWV0YQAAAAAAAAAvaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAFBpY3R1cmVIYW5kbGVyAAAAAA5waXRtAAAAAAABAAAAHmlsb2MAAAAARAAAAQABAAAAAQAAASEAAAA3AAAAKGlpbmYAAAAAAAEAAAAaaW5mZQIAAAAAAQAAYXYwMUNvbG9yAAAAAGppcHJwAAAAS2lwY28AAAAUaXNwZQAAAAAAAAAWAAAAFgAAABBwaXhpAAAAAAMICAgAAAAMYXYxQ4EADAAAAAATY29scm5jbHgAAgACAAIAAAAAF2lwbWEAAAAAAAAAAQABBAECgwQAAAA/bWRhdAoKAAAAAiVqbXyAIDIpFAAqAAAAkACAFTiSL9n5rZh4LW6DkmtN0aGGBR9wsdKZUwEeqqxouMA=";

export function buildProbeAvif(): Uint8Array {
  return Uint8Array.from(Buffer.from(PROBE_AVIF_B64, "base64"));
}

/** The AVIF as the compressor's file input sees it. */
export function compressorProbeAvif(): BufferFile {
  return { name: "probe.avif", mimeType: "image/avif", buffer: buildProbeAvif() };
}
