// ZERO HOUR math engine: seeded random numbers. Same seed, same problem, in every browser and under node.

/** FNV-1a hash of a string to an unsigned 32-bit integer. */
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * Seeded generator (mulberry32) with the helpers problem generators need.
 * @param {number} seed unsigned 32-bit integer
 * @returns {{ next(): number, int(a: number, b: number): number, pick<T>(arr: T[]): T, bool(p?: number): boolean, shuffle<T>(arr: T[]): T[], other(a: number, b: number, not: number): number }}
 */
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => (hi <= lo ? lo : lo + Math.floor(next() * (hi - lo + 1)));
  return {
    next,
    /** Integer in [lo, hi], both inclusive. */
    int,
    /** One element of the array. */
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    /** true with probability p. */
    bool: (p = 0.5) => next() < p,
    /** Shuffled copy. */
    shuffle(arr) { const out = arr.slice(); for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; },
    /** Integer in [lo, hi] that is not `not` (falls back to lo or hi when the range has one value). */
    other(lo, hi, not) { if (hi <= lo) return lo; let v = int(lo, hi - 1); if (v >= not) v++; return v > hi ? lo : v; },
  };
}

/** A fresh non-deterministic 31-bit seed (used when the caller does not supply one). */
export const randomSeed = (random = Math.random) => Math.floor(random() * 0x7fffffff) + 1;
