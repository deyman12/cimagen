import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  BOUNDARY_BYTES,
  PROBE_COLORS,
  PROBE_HALF,
  PROBE_SIZE,
  buildBoundaryPng,
  buildOversizedPng,
  buildProbeAvif,
  buildProbeBmp,
  buildProbeGif,
  buildProbePng,
  buildProbeSvg,
  buildProbeTiff,
  compressorProbeAvif,
  crc32,
  probeColorIndex,
  probeFixture,
} from "../fixtures/imageFormatFixtures.js";

/**
 * IN-03 item 2b / IN-11 evidence foundation, node layer.
 *
 * The browser legs (`tests/tools/format-matrix.spec.ts`) are what prove a format
 * is *product-supported*. This file is what makes those legs trustworthy: a
 * hand-written encoder that produces a broken GIF would let a browser leg fail
 * for the wrong reason, and a builder that drifts between runs turns every
 * comparison into noise. So the checks here are byte-level, and independent of
 * the encoder's own helpers wherever an independent path exists.
 *
 * What is checked per format, and by what:
 *  - PNG   — chunks walked and the IDAT inflated with `node:zlib` (independent of
 *    this repo's code), scanlines compared to the logical picture; crc32 pinned
 *    against the standard "123456789" vector.
 *  - BMP   — header fields at their documented offsets, pixels decoded back from
 *    the stored bottom-up BGR rows, and the row padding asserted zero. 22 px wide
 *    makes the stride pad (66 -> 68), the case a 32-aligned size would hide.
 *  - GIF   — magic, the packed field (a wrong value silently declares a 2-entry
 *    colour table), a block walk ending in terminator + trailer, and a bit-unpack
 *    of the 9-bit stream back to `[CLEAR, literals…, EOI]`. Interoperability is
 *    Chrome's call, taken in the browser leg.
 *  - SVG   — exact text.
 *
 * Determinism is a recorded digest per encoding. Not a style preference: the
 * directive requires fixtures that are "deterministic and repository-safe", and a
 * pinned digest is the only way a later reader can tell a deliberate change from
 * drift.
 */

// The builders hand back plain Uint8Arrays, which have no `readUInt*` methods —
// those live on Buffer/DataView. A Buffer view over the same memory costs nothing.
const view = (bytes: Uint8Array): Buffer =>
  Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const digest = (bytes: Uint8Array): string =>
  createHash("sha256").update(bytes).digest("hex").slice(0, 16);

function expectedPixel(x: number, y: number): [number, number, number] {
  const hex = PROBE_COLORS[probeColorIndex(x, y)]!;
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

describe("format fixtures: the crc and the logical picture", () => {
  it("crc32 matches the standard CRC-32/ISO-HDLC check vector", () => {
    // 0xCBF43926 is the published check value for "123456789". If the table is
    // wrong, every PNG chunk CRC is wrong and Chrome rejects the file.
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  it("the quadrant map covers all four corners and no index escapes the palette", () => {
    expect(PROBE_SIZE % 2).toBe(0);
    expect(probeColorIndex(0, 0)).toBe(0);
    expect(probeColorIndex(PROBE_HALF, 0)).toBe(1);
    expect(probeColorIndex(0, PROBE_HALF)).toBe(2);
    expect(probeColorIndex(PROBE_HALF, PROBE_HALF)).toBe(3);
    expect(probeColorIndex(PROBE_SIZE - 1, PROBE_SIZE - 1)).toBe(3);
  });
});

describe("format fixtures: PNG", () => {
  const png = view(buildProbePng());

  it("has the signature and three chunks in spec order", () => {
    expect(Array.from(png.subarray(0, 8))).toEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    const walked: { type: string; length: number }[] = [];
    let off = 8;
    while (off < png.length) {
      const len = png.readUInt32BE(off);
      const type = String.fromCharCode(...Array.from(png.subarray(off + 4, off + 8)));
      walked.push({ type, length: len });
      off += 12 + len; // 4 length + 4 type + data + 4 crc
    }
    expect(walked.map((c) => c.type)).toEqual(["IHDR", "IDAT", "IEND"]);
    expect(walked[0]!.length).toBe(13);
    expect(walked[2]!.length).toBe(0);
    expect(off, "the chunk walk must land exactly on the end of the file").toBe(
      png.length,
    );
  });

  it("declares 24-bit truecolour at the probe size, non-interlaced", () => {
    const ihdr = png.subarray(8 + 4 + 4, 8 + 4 + 4 + 13); // past length + type
    expect(ihdr.readUInt32BE(0)).toBe(PROBE_SIZE);
    expect(ihdr.readUInt32BE(4)).toBe(PROBE_SIZE);
    expect(ihdr[8]).toBe(8); // bit depth
    expect(ihdr[9]).toBe(2); // colour type: truecolour
    expect(ihdr[12]).toBe(0); // interlace off, so the picture is exact
  });

  it("inflates to scanlines that equal the logical picture", () => {
    // Independent of the builder: zlib decodes, this test reads.
    const idat = 8 + (12 + 13); // signature + whole IHDR chunk
    const len = png.readUInt32BE(idat);
    expect(String.fromCharCode(...Array.from(png.subarray(idat + 4, idat + 8)))).toBe(
      "IDAT",
    );
    const raw = inflateSync(png.subarray(idat + 8, idat + 8 + len));
    const stride = 1 + PROBE_SIZE * 3; // filter byte + RGB
    expect(raw.length).toBe(stride * PROBE_SIZE);
    for (let y = 0; y < PROBE_SIZE; y += 1) {
      expect(raw[y * stride], `row ${y} filter byte`).toBe(0);
      for (let x = 0; x < PROBE_SIZE; x += 1) {
        const o = y * stride + 1 + x * 3;
        expect([raw[o], raw[o + 1], raw[o + 2]], `pixel ${x},${y}`).toEqual(
          expectedPixel(x, y),
        );
      }
    }
  });

  it("ends with IEND, which is what makes trailing filler spec-ignored", () => {
    const iend = png.subarray(png.length - 12);
    expect(String.fromCharCode(...Array.from(iend.subarray(4, 8)))).toBe("IEND");
    // The oversized probe is only a *valid* big PNG because IEND terminates the
    // stream; its CRC is a fixed constant of the format.
    expect(Array.from(iend.subarray(8))).toEqual([0xae, 0x42, 0x60, 0x82]);
  });
});

describe("format fixtures: the size-boundary probes", () => {
  it("is one byte over the cap, and exactly at it", () => {
    const over = buildOversizedPng();
    const at = buildBoundaryPng();
    expect(BOUNDARY_BYTES).toBe(20 * 1024 * 1024);
    expect(over.length).toBe(BOUNDARY_BYTES + 1);
    expect(at.length).toBe(BOUNDARY_BYTES);
    const base = buildProbePng();
    for (const bytes of [over, at]) {
      expect(Array.from(bytes.subarray(0, 8)), "still a PNG signature").toEqual([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]);
      expect(String.fromCharCode(...Array.from(bytes.subarray(12, 16)))).toBe("IHDR");
      const filler = bytes.subarray(base.length);
      expect(filler.length, "filler must be the only thing after IEND").toBeGreaterThan(0);
      expect(filler.every((b) => b === 0), "filler must be inert").toBe(true);
    }
  });
});

describe("format fixtures: GIF", () => {
  const gif = view(buildProbeGif());
  const GCT_END = 13 + 256 * 3; // 6 magic + 7 logical screen descriptor + table

  it("has the header, a 256-entry global table and the trailer", () => {
    expect(String.fromCharCode(...Array.from(gif.subarray(0, 6)))).toBe("GIF89a");
    expect(gif.readUInt16LE(6)).toBe(PROBE_SIZE);
    expect(gif.readUInt16LE(8)).toBe(PROBE_SIZE);
    // bit7 GCT present, bits0-2 = 7 -> 2^(7+1) entries. 0xf0 would read as a
    // two-entry table, and every byte after it would then be misaligned.
    expect(gif[10]).toBe(0x80 | 0x70 | 0x07);
    expect(gif[11]).toBe(0); // background index
    expect(gif[12]).toBe(0); // aspect ratio
    expect(gif[GCT_END]).toBe(0x2c); // image separator
    expect(gif[gif.length - 1]).toBe(0x3b); // trailer
  });

  it("uses a 9-bit code stream that never needs table growth between clears", () => {
    const separator = GCT_END;
    expect(gif[separator]).toBe(0x2c);
    expect(gif.readUInt16LE(separator + 1)).toBe(0); // left
    expect(gif.readUInt16LE(separator + 3)).toBe(0); // top
    expect(gif.readUInt16LE(separator + 5)).toBe(PROBE_SIZE);
    expect(gif.readUInt16LE(separator + 7)).toBe(PROBE_SIZE);
    expect(gif[separator + 9]).toBe(0); // no local table, not interlaced
    const minCodeSize = gif[separator + 10]!;
    expect(minCodeSize).toBe(8);
    expect((1 << minCodeSize) + 1).toBe(257); // so EOI is 257 and literals are 0..255

    let off = separator + 11;
    const blocks: number[] = [];
    const payload: number[] = [];
    while (gif[off] !== 0x00) {
      const len = gif[off]!;
      expect(len, "sub-block length fits the spec").toBeLessThanOrEqual(255);
      expect(len, "an empty sub-block would end the data early").toBeGreaterThan(0);
      blocks.push(len);
      for (let i = 0; i < len; i += 1) payload.push(gif[off + 1 + i]!);
      off += 1 + len;
    }
    expect(off, "the zero terminator sits one byte before the trailer").toBe(
      gif.length - 2,
    );
    const data = Uint8Array.from(payload);
    expect(data.length, "every byte between the length prefixes is code data").toBe(
      blocks.reduce((a, b) => a + b, 0),
    );
    expect(blocks.length).toBe(Math.ceil(data.length / 255));

    // Unpack LSB-first at a fixed 9 bits and confirm the stream really is
    // [CLEAR, literals…, EOI] with a literal budget that keeps next_code < 512.
    const codes: number[] = [];
    const totalBits = data.length * 8;
    for (let bit = 0; bit + 9 <= totalBits; bit += 9) {
      let value = 0;
      for (let i = 0; i < 9; i += 1) {
        value |= ((data[(bit + i) >> 3]! >> ((bit + i) & 7)) & 1) << i;
      }
      codes.push(value);
    }
    expect(codes[0]).toBe(256);
    expect(codes[codes.length - 1]).toBe(257);
    expect(codes.filter((c) => c === 256).length).toBe(3); // 484 px in 3 groups
    expect(codes.every((c) => c === 256 || c === 257 || c < PROBE_COLORS.length)).toBe(
      true,
    );
    let sinceClear = 0;
    let maxNextCode = 0;
    for (const c of codes) {
      if (c === 256) {
        sinceClear = 0;
        maxNextCode = Math.max(maxNextCode, 258);
        continue;
      }
      sinceClear += 1;
      // The first code after a clear adds no table entry.
      maxNextCode = Math.max(maxNextCode, 258 + Math.max(0, sinceClear - 1));
    }
    expect(maxNextCode, "the table must never reach the 9-bit limit").toBeLessThan(512);
  });
});

describe("format fixtures: BMP", () => {
  const bmp = view(buildProbeBmp());
  const stride = Math.ceil((PROBE_SIZE * 3) / 4) * 4;

  it("has the header fields a decoder reads, including a padded stride", () => {
    expect(bmp[0]).toBe(0x42); // 'B'
    expect(bmp[1]).toBe(0x4d); // 'M'
    expect(bmp.readUInt32LE(2)).toBe(bmp.length);
    expect(bmp.readUInt32LE(10)).toBe(54); // pixel data offset
    expect(bmp.readUInt32LE(14)).toBe(40); // BITMAPINFOHEADER
    expect(bmp.readUInt32LE(18)).toBe(PROBE_SIZE);
    expect(bmp.readUInt32LE(22)).toBe(PROBE_SIZE); // positive => bottom-up
    expect(bmp.readUInt16LE(26)).toBe(1);
    expect(bmp.readUInt16LE(28)).toBe(24);
    expect(bmp.readUInt32LE(30)).toBe(0); // BI_RGB
    expect(stride).toBe(68);
    expect(bmp.length).toBe(54 + stride * PROBE_SIZE);
  });

  it("stores bottom-up BGR rows whose pixels match the logical picture", () => {
    for (let row = 0; row < PROBE_SIZE; row += 1) {
      const y = PROBE_SIZE - 1 - row;
      for (let x = 0; x < PROBE_SIZE; x += 1) {
        const o = 54 + row * stride + x * 3;
        expect([bmp[o + 2], bmp[o + 1], bmp[o]], `pixel ${x},${y} as rgb`).toEqual(
          expectedPixel(x, y),
        );
      }
      for (let p = PROBE_SIZE * 3; p < stride; p += 1) {
        expect(bmp[54 + row * stride + p], `row ${row} padding byte`).toBe(0);
      }
    }
  });
});

describe("format fixtures: SVG and the registry", () => {
  it("is the exact four-rect picture with an intrinsic size", () => {
    const svg = buildProbeSvg();
    expect(svg).toBe(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${PROBE_SIZE}" height="${PROBE_SIZE}" viewBox="0 0 ${PROBE_SIZE} ${PROBE_SIZE}">` +
        `<rect x="0" y="0" width="${PROBE_HALF}" height="${PROBE_HALF}" fill="${PROBE_COLORS[0]}"/>` +
        `<rect x="${PROBE_HALF}" y="0" width="${PROBE_HALF}" height="${PROBE_HALF}" fill="${PROBE_COLORS[1]}"/>` +
        `<rect x="0" y="${PROBE_HALF}" width="${PROBE_HALF}" height="${PROBE_HALF}" fill="${PROBE_COLORS[2]}"/>` +
        `<rect x="${PROBE_HALF}" y="${PROBE_HALF}" width="${PROBE_HALF}" height="${PROBE_HALF}" fill="${PROBE_COLORS[3]}"/>` +
        `</svg>`,
    );
    // `new Image()` only gives an SVG an intrinsic size when it declares one.
    expect(svg).toContain(`width="${PROBE_SIZE}"`);
  });

  it("names each generated format the way fileTypes.ts names it", () => {
    expect(probeFixture("png")).toMatchObject({ name: "probe.png", mimeType: "image/png" });
    expect(probeFixture("gif")).toMatchObject({ name: "probe.gif", mimeType: "image/gif" });
    expect(probeFixture("bmp")).toMatchObject({ name: "probe.bmp", mimeType: "image/bmp" });
    // The registry's svg type is `image/svg+xml`, not `image/svg`.
    expect(probeFixture("svg")).toMatchObject({
      name: "probe.svg",
      mimeType: "image/svg+xml",
    });
    for (const format of ["png", "gif", "bmp", "svg"] as const) {
      expect(probeFixture(format).buffer).toBeInstanceOf(Uint8Array);
    }
  });

  it("is deterministic: identical bytes on a second call", () => {
    expect(Array.from(buildProbePng())).toEqual(Array.from(buildProbePng()));
    expect(Array.from(buildProbeGif())).toEqual(Array.from(buildProbeGif()));
    expect(Array.from(buildProbeBmp())).toEqual(Array.from(buildProbeBmp()));
    expect(buildProbeSvg()).toBe(buildProbeSvg());
  });

  it("records the digests so a later change is a decision, not drift", () => {
    expect({
      png: digest(buildProbePng()),
      gif: digest(buildProbeGif()),
      bmp: digest(buildProbeBmp()),
      svg: digest(new TextEncoder().encode(buildProbeSvg())),
    }).toEqual({
      png: "039ac6395089522d",
      gif: "f76a880601f5d7a0",
      bmp: "4dcd02728c02c23f",
      svg: "c0344952d9749cc8",
    });
  });
});

/**
 * The TIFF is a different kind of fixture: `metadata-viewer` promises TIFF in
 * its dropzone sentence and the repo had no TIFF to hold it to that. What makes
 * that promise testable is a container whose tags are really there, so this
 * walks the IFD independently of the builder — offsets, entry order, the two
 * strings the tool is supposed to find.
 *
 * Interoperability is proved where it belongs: `format-matrix.spec.ts` hands the
 * same bytes to `exifr` through the running app. A node-side parse of one's own
 * encoding proves the arithmetic, not the product.
 */
describe("probe TIFF", () => {
  const tiff = () => buildProbeTiff();

  it("is a classic little-endian TIFF whose IFD walks clean", () => {
    const bytes = tiff();
    const dv = view(bytes);
    expect([dv[0], dv[1]]).toEqual([0x49, 0x49]); // "II"
    expect(dv.readUInt16LE(2)).toBe(42);

    const ifd = dv.readUInt32LE(4);
    const count = dv.readUInt16LE(ifd);
    expect(count).toBe(11);

    const tags: number[] = [];
    for (let i = 0; i < count; i += 1) {
      tags.push(dv.readUInt16LE(ifd + 2 + i * 12));
    }
    expect(tags, "IFD entries are in ascending tag order").toEqual(
      [...tags].sort((a, b) => a - b)
    );
    expect(dv.readUInt32LE(ifd + 2 + count * 12), "no further IFD").toBe(0);
    expect(ifd + 2 + count * 12 + 4, "the file ends at the IFD link").toBe(bytes.length);
  });

  it("carries Make and Model as real NUL-terminated strings", () => {
    const dv = view(tiff());
    const bytes = tiff();
    const ifd = dv.readUInt32LE(4);
    const entry = (tag: number) => {
      for (let i = 0; i < dv.readUInt16LE(ifd); i += 1) {
        const o = ifd + 2 + i * 12;
        if (dv.readUInt16LE(o) === tag) {
          return {
            type: dv.readUInt16LE(o + 2),
            count: dv.readUInt32LE(o + 4),
            offset: dv.readUInt32LE(o + 8),
          };
        }
      }
      throw new Error(`tag ${tag} not written`);
    };

    for (const [tag, text] of [
      [271, "CimaGen"],
      [272, "probe-tiff"],
    ] as const) {
      const e = entry(tag);
      expect(e.type, `tag ${tag} is ASCII`).toBe(2);
      expect(e.count, `tag ${tag} counts its NUL`).toBe(text.length + 1);
      expect(
        Buffer.from(bytes.subarray(e.offset, e.offset + e.count)).toString("latin1"),
        `tag ${tag} payload`
      ).toBe(`${text}\0`);
    }

    // The trap, pinned. 270 is ImageDescription: a fixture that writes the maker
    // there is still a valid TIFF, and the app still reads a field count off it —
    // it just reports the wrong tag name. Nothing but an explicit absence check
    // keeps that from coming back as "Make: probe-tiff".
    expect(
      () => entry(270),
      "ImageDescription is not written, so Make really is the 271 entry"
    ).toThrow(/tag 270 not written/);
  });

  it("describes exactly the 22x22 strip the other encodings draw", () => {
    const dv = view(tiff());
    const ifd = dv.readUInt32LE(4);
    const count = dv.readUInt16LE(ifd);
    const value = (tag: number) => {
      for (let i = 0; i < count; i += 1) {
        const o = ifd + 2 + i * 12;
        if (dv.readUInt16LE(o) === tag) {
          const type = dv.readUInt16LE(o + 2);
          const n = dv.readUInt32LE(o + 4);
          return type === 3 && n === 1
            ? dv.readUInt16LE(o + 8)
            : dv.readUInt32LE(o + 8);
        }
      }
      throw new Error(`tag ${tag} not written`);
    };

    expect(value(256)).toBe(PROBE_SIZE);
    expect(value(257)).toBe(PROBE_SIZE);
    expect(value(259), "uncompressed").toBe(1);
    expect(value(262), "RGB").toBe(2);
    expect(value(277)).toBe(3);
    expect(value(278), "one strip").toBe(PROBE_SIZE);
    expect(value(279)).toBe(PROBE_SIZE * PROBE_SIZE * 3);

    // Top-left quadrant pixel, read straight out of the strip.
    const strip = value(273);
    expect([dv[strip], dv[strip + 1], dv[strip + 2]]).toEqual([
      0xe6, 0x39, 0x46,
    ]);
  });

  it("is deterministic and digest-pinned", () => {
    expect(Array.from(tiff())).toEqual(Array.from(buildProbeTiff()));
    expect(digest(tiff())).toBe("0babafbac9423368");
    expect(tiff().length).toBe(1623);
  });
});

/**
 * The AVIF is EX-01's evidence that "browsers decode AVIF" is a fact, not a
 * hope — the compressor's dropzone names it and nothing else in the repo had
 * ever carried AVIF bytes. Unlike the four hand-built encodings these bytes are
 * an ffmpeg artefact, so the node layer checks the *container* (what the base64
 * really decodes to) and the browser leg checks the decode. A hand-verified
 * `ftyp`/`avif` header walk is the honest amount of trust a wrapped AV1
 * bitstream can get from a unit test.
 */
describe("probe AVIF", () => {
  it("is a 344-byte ISO-BMFF file whose brand says avif", () => {
    const avif = buildProbeAvif();
    const dv = view(avif);
    expect(avif.length).toBe(344);
    // Box 1: size | "ftyp" | major brand "avif".
    expect(dv.readUInt32BE(0)).toBe(32);
    expect(String.fromCharCode(...Array.from(avif.subarray(4, 8)))).toBe("ftyp");
    expect(String.fromCharCode(...Array.from(avif.subarray(8, 12)))).toBe("avif");
    // The last box is `mdat` — the AV1 payload the browser has to decode.
    const walk: string[] = [];
    let off = 0;
    while (off + 8 <= avif.length) {
      const size = dv.readUInt32BE(off);
      expect(size, "every box must fit the file").toBeGreaterThan(8);
      expect(off + size, "and boxes must tile it exactly").toBeLessThanOrEqual(
        avif.length,
      );
      walk.push(String.fromCharCode(...Array.from(avif.subarray(off + 4, off + 8))));
      off += size;
    }
    expect(off, "the walk lands on the end of the file").toBe(avif.length);
    expect(walk[0]).toBe("ftyp");
    expect(walk[walk.length - 1]).toBe("mdat");
  });

  it("reaches the file input as the compressor names it", () => {
    expect(compressorProbeAvif()).toMatchObject({
      name: "probe.avif",
      mimeType: "image/avif",
    });
  });

  it("is deterministic and digest-pinned", () => {
    // The digest of an embedded artefact pins the base64, so swapping the bytes
    // for some other AVIF is a decision, not drift — same role the four PNG/GIF/
    // BMP/SVG digests play above.
    expect(Array.from(buildProbeAvif())).toEqual(Array.from(buildProbeAvif()));
    expect(digest(buildProbeAvif())).toBe("185de94b29d41663");
  });
});
