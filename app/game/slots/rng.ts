/**
 * Seeded PRNG (mulberry32). Tiny, fast and good enough for a game: every spin
 * is generated from a single 32-bit seed, so any result can be replayed exactly.
 */
export type Rng = () => number

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Integer in [0, max). */
export function randInt(rng: Rng, max: number): number {
  return Math.floor(rng() * max)
}

/** A fresh 32-bit seed: crypto when available, Math.random otherwise. */
export function randomSeed(): number {
  const c = globalThis.crypto
  if (c?.getRandomValues) return c.getRandomValues(new Uint32Array(1))[0]!
  return Math.floor(Math.random() * 4294967296) >>> 0
}
