/**
 * Deterministic home-page shuffle (D3a). The grid order used to come from a
 * `Math.random` Fisher-Yates re-run on every mount: reloading reshuffled the
 * catalogue and the user's opt-out died with the unmount. Storage keeps the
 * order a function of state instead — value is "off" or a non-negative
 * integer seed; absent means first visit (default ON with a fresh seed).
 * Only `makeSeed` touches the platform RNG; `shuffleWithSeed` replays.
 */

const STORAGE_KEY = "home-shuffle";

export type ShufflePreference = "off" | number;

export function makeSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

/** mulberry32 — tiny seeded PRNG (deterministic, not cryptographic). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithSeed<T>(list: readonly T[], seed: number): T[] {
  const next = [...list];
  const random = mulberry32(seed);

  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    // NOTE: `!` — index/swapIndex are always in [0, next.length) here, same
    // as the legacy Fisher-Yates loop (noUncheckedIndexedAccess only).
    [next[index], next[swapIndex]] = [next[swapIndex]!, next[index]!];
  }

  return next;
}

export function readShufflePreference(): ShufflePreference | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === "off") return "off";
    // Strict read: only the exact format writeShufflePreference produces.
    // Anything else (empty, floats, exponents, negatives) is a foreign value
    // and falls back to the first-visit default rather than being guessed at.
    if (raw !== null && /^\d+$/.test(raw)) {
      const seed = Number(raw);
      if (Number.isSafeInteger(seed)) return seed;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeShufflePreference(value: ShufflePreference): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // ignore
  }
}
