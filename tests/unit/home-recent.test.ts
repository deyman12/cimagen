/**
 * The homepage quick-access strip's ordering rules, without a DOM.
 *
 * `home-recent.test.ts` covers the pure merge functions: recency is a strict
 * order (open a tool twice and it is stored once, at the front), pinning is
 * independent of recency (unpinning does not mint a recent position), and input
 * that is not a catalogue id is refused rather than written to storage. Storage
 * itself is exercised at the surface by `tests/smoke/home-explore.spec.ts` /
 * `home-quick-access.spec.ts`; the platform read/write is a thin try/catch.
 */
import { describe, expect, it } from "vitest";

import {
  EMPTY_RECENT,
  MAX_PINNED,
  MAX_RECENT,
  QUICK_ACCESS_LIMIT,
  mergePinned,
  mergeRecent,
} from "../../src/app/homeRecent.js";

const ids = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `tool-${index}`);

describe("the strip's width", () => {
  it("is three chips, and the stored lists cannot outgrow it", () => {
    expect(QUICK_ACCESS_LIMIT).toBe(3);
    // A stored entry the strip cannot paint is a hidden eviction: a fourth
    // recent is never shown, and a fourth pin would push out a visible one.
    expect(MAX_RECENT).toBe(QUICK_ACCESS_LIMIT);
    expect(MAX_PINNED).toBe(QUICK_ACCESS_LIMIT);
  });
});

describe("recently used tools", () => {
  it("puts the most recently opened tool first and stores it once", () => {
    const once = mergeRecent(EMPTY_RECENT, "face-blur");
    const twice = mergeRecent(once, "face-blur");
    expect(twice.recent).toEqual(["face-blur"]);
    expect(once.pinned).toEqual([]);
  });

  it("keeps at most the declared number of entries, dropping the oldest", () => {
    const state = ids(MAX_RECENT + 2).reduce(mergeRecent, EMPTY_RECENT);
    expect(state.recent).toHaveLength(MAX_RECENT);
    expect(state.recent[0]).toBe(`tool-${MAX_RECENT + 1}`);
    expect(state.recent).not.toContain("tool-0");
  });

  it("refuses an id the catalogue could not own", () => {
    expect(mergeRecent(EMPTY_RECENT, "../etc/passwd")).toEqual(EMPTY_RECENT);
    expect(mergeRecent(EMPTY_RECENT, "")).toEqual(EMPTY_RECENT);
  });
});

describe("pinned tools", () => {
  it("pins to the front and unpins without touching recency", () => {
    const recent = mergeRecent(EMPTY_RECENT, "face-blur");
    const pinned = mergePinned(recent, "image-to-ascii");
    expect(pinned.pinned).toEqual(["image-to-ascii"]);
    expect(pinned.recent).toEqual(["face-blur"]);

    const unpinned = mergePinned(pinned, "image-to-ascii");
    expect(unpinned.pinned).toEqual([]);
    expect(
      unpinned.recent,
      "unpinning must not mint a recency position",
    ).toEqual(["face-blur"]);
  });

  it("keeps pins in the order they were pinned", () => {
    const state = mergePinned(mergePinned(EMPTY_RECENT, "a"), "b");
    expect(state.pinned).toEqual(["b", "a"]);
  });

  it("keeps at most the declared number of pins, dropping the oldest", () => {
    const state = ids(MAX_PINNED + 2).reduce(mergePinned, EMPTY_RECENT);
    expect(state.pinned).toHaveLength(MAX_PINNED);
    expect(state.pinned[0]).toBe(`tool-${MAX_PINNED + 1}`);
    expect(state.pinned).not.toContain("tool-0");
  });
});
