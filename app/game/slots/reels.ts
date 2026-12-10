import { mulberry32, randInt, type Rng } from './rng'
import type { SymbolId } from './symbols'

export const REELS = 5
export const ROWS = 3

/** grid[reel][row] */
export type Grid = SymbolId[][]

type Weights = Partial<Record<SymbolId, number>>

/**
 * How many times each symbol appears on each reel strip. Tuned with the RTP
 * simulation in tests/slots/rtp.test.ts (target ~94 %).
 */
export const REEL_WEIGHTS: readonly Weights[] = [
  { cherry: 7, lemon: 7, bell: 4, bar: 3, seven: 2, star: 3, diamond: 1 },
  { cherry: 7, lemon: 7, bell: 4, bar: 3, seven: 2, star: 3, diamond: 1 },
  { cherry: 7, lemon: 6, bell: 4, bar: 3, seven: 2, star: 3, diamond: 1 },
  { cherry: 7, lemon: 6, bell: 4, bar: 3, seven: 2, star: 3, diamond: 1 },
  { cherry: 7, lemon: 6, bell: 4, bar: 3, seven: 2, star: 3, diamond: 1 },
]

/**
 * Expands weights into a strip and shuffles it with a fixed seed, so the strips
 * are the same on every machine (and in tests) but symbols are spread out.
 */
export function buildStrip(weights: Weights, seed: number): SymbolId[] {
  const strip: SymbolId[] = []
  for (const [sym, n] of Object.entries(weights) as [SymbolId, number][]) {
    for (let i = 0; i < n; i++) strip.push(sym)
  }
  const rng = mulberry32(seed)
  for (let i = strip.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1)
    ;[strip[i], strip[j]] = [strip[j]!, strip[i]!]
  }
  return strip
}

export const STRIPS: readonly SymbolId[][] = REEL_WEIGHTS.map((w, i) => buildStrip(w, 0x5107 + i))

/** Visible symbol at `row` when the reel stops at `stop` (top row = stop). */
export function symbolAt(strip: readonly SymbolId[], stop: number, row: number): SymbolId {
  return strip[(stop + row) % strip.length]!
}

/** Picks a stop position for each reel. */
export function pickStops(rng: Rng, strips: readonly SymbolId[][] = STRIPS): number[] {
  return strips.map(s => randInt(rng, s.length))
}

export function gridFromStops(stops: readonly number[], strips: readonly SymbolId[][] = STRIPS): Grid {
  return stops.map((stop, r) => {
    const col: SymbolId[] = []
    for (let row = 0; row < ROWS; row++) col.push(symbolAt(strips[r]!, stop, row))
    return col
  })
}
