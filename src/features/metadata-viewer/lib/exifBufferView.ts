/**
 * The subset of Node's `Buffer` API that `exif-reader` calls — `length`,
 * indexing, `toString(encoding, start, end)`, `readUInt16BE/LE`,
 * `readUInt32BE/LE`, `readInt8`, `readInt16BE/LE`, `readInt32BE/LE` and
 * `slice` — over a browser ArrayBuffer (B18).
 *
 * `slice` keeps returning this class through `Symbol.species` (TypedArray
 * methods use SpeciesConstructor and a subclass inherits the default species
 * getter that yields the subclass), so the raw type-7 tag value the parser
 * hands back is still an ArrayBuffer view for `sanitizeForJson` to flatten.
 */
export class ExifBufferView extends Uint8Array {
  #dataView: DataView | undefined;

  toString(...args: unknown[]): string {
    const encoding = args[0];
    if (
      encoding !== undefined &&
      encoding !== "ascii" &&
      encoding !== "latin1" &&
      encoding !== "binary"
    ) {
      throw new RangeError(
        `ExifBufferView only decodes ascii: ${String(encoding)}`,
      );
    }

    // Buffer semantics: truncate, wrap negatives, clamp to [0, length].
    const rawStart = typeof args[1] === "number" ? Math.trunc(args[1]) : 0;
    const rawEnd =
      typeof args[2] === "number" ? Math.trunc(args[2]) : this.length;
    const start = clamp(rawStart < 0 ? rawStart + this.length : rawStart, this.length);
    const end = clamp(rawEnd < 0 ? rawEnd + this.length : rawEnd, this.length);

    let out = "";
    for (let i = start; i < end; i += 1) {
      // Indices inside the clamped range always hold a byte; `?? 0` only
      // satisfies noUncheckedIndexedAccess.
      out += String.fromCharCode((this[i] ?? 0) & 0x7f);
    }
    return out;
  }

  readUInt16BE(offset: number): number {
    return this.#view().getUint16(offset, false);
  }

  readUInt16LE(offset: number): number {
    return this.#view().getUint16(offset, true);
  }

  readUInt32BE(offset: number): number {
    return this.#view().getUint32(offset, false);
  }

  readUInt32LE(offset: number): number {
    return this.#view().getUint32(offset, true);
  }

  readInt8(offset: number): number {
    return this.#view().getInt8(offset);
  }

  readInt16BE(offset: number): number {
    return this.#view().getInt16(offset, false);
  }

  readInt16LE(offset: number): number {
    return this.#view().getInt16(offset, true);
  }

  readInt32BE(offset: number): number {
    return this.#view().getInt32(offset, false);
  }

  readInt32LE(offset: number): number {
    return this.#view().getInt32(offset, true);
  }

  #view(): DataView {
    if (this.#dataView === undefined) {
      this.#dataView = new DataView(
        this.buffer,
        this.byteOffset,
        this.byteLength,
      );
    }
    return this.#dataView;
  }
}

function clamp(value: number, length: number): number {
  return Math.min(Math.max(value, 0), length);
}
