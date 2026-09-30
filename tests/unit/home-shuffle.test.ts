// D3a: the home-page grid order. `shuffleWithSeed` must be a deterministic
// replay of a stored seed (so reloads and remounts keep the order), and the
// preference helpers must round-trip "off" / seed values through storage and
// degrade to the default on foreign or unreadable values.
import { beforeEach, describe, expect, it } from "vitest";

import {
  makeSeed,
  readShufflePreference,
  shuffleWithSeed,
  writeShufflePreference,
} from "../../src/app/homeShuffle.js";

const LIST = ["a", "b", "c", "d", "e", "f", "g", "h"];
const GOLDEN = ["d", "a", "b", "f", "e", "g", "c", "h"];

describe("shuffleWithSeed", () => {
  it("replays the same order for the same seed", () => {
    expect(shuffleWithSeed(LIST, 12345)).toEqual(shuffleWithSeed(LIST, 12345));
  });

  it("gives different seeds different orders", () => {
    expect(shuffleWithSeed(LIST, 1)).not.toEqual(shuffleWithSeed(LIST, 2));
  });

  it("matches the pinned golden order", () => {
    // Harvested from the implementation once (Phase 39). Pins the PRNG,
    // the swap bounds and the seed handling together: a stored seed must
    // keep replaying the same order across app versions.
    expect(shuffleWithSeed(LIST, 12345)).toEqual(GOLDEN);
  });

  it("is a permutation and leaves the input untouched", () => {
    const input = [...LIST];

    const output = shuffleWithSeed(input, 7);

    expect([...output].sort()).toEqual([...LIST].sort());
    expect(input).toEqual(LIST);
  });

  it("handles lists of length 0 and 1", () => {
    expect(shuffleWithSeed([], 5)).toEqual([]);
    expect(shuffleWithSeed(["solo"], 5)).toEqual(["solo"]);
  });

  it("makeSeed returns a non-negative safe integer", () => {
    const seed = makeSeed();

    expect(Number.isSafeInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(0);
  });
});

class MemoryStorage {
  private entries = new Map<string, string>();

  getItem(key: string): string | null {
    return this.entries.has(key) ? this.entries.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    this.entries.set(key, value);
  }
}

function stubStorage(value: unknown): void {
  Object.defineProperty(globalThis, "localStorage", {
    value,
    configurable: true,
  });
}

describe("shuffle preference storage", () => {
  beforeEach(() => {
    stubStorage(new MemoryStorage());
  });

  it("reads absent storage as first visit", () => {
    expect(readShufflePreference()).toBe(null);
  });

  it("round-trips a seed and the off state", () => {
    writeShufflePreference(42);
    expect(readShufflePreference()).toBe(42);

    writeShufflePreference("off");
    expect(readShufflePreference()).toBe("off");

    // Seed 0 is falsy — it must still read back as a seed, not as absent.
    writeShufflePreference(0);
    expect(readShufflePreference()).toBe(0);
  });

  it("treats foreign values as first visit", () => {
    for (const foreign of ["", "abc", "1.5", "-3", " 42", "1e3", "9".repeat(20)]) {
      const storage = new MemoryStorage();
      storage.setItem("home-shuffle", foreign);
      stubStorage(storage);
      expect(
        readShufflePreference(),
        `foreign value ${JSON.stringify(foreign)}`,
      ).toBe(null);
    }
  });

  it("degrades safely when storage throws", () => {
    const denied = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    stubStorage(denied);

    expect(readShufflePreference()).toBe(null);
    expect(() => writeShufflePreference(7)).not.toThrow();
    expect(() => writeShufflePreference("off")).not.toThrow();
  });
});
