import { ROWS } from './reels'

/** Row index (0 = top, 1 = middle, 2 = bottom) on each of the 5 reels. */
export type Payline = readonly [number, number, number, number, number]

export const PAYLINES: readonly Payline[] = [
  [1, 1, 1, 1, 1], // 1 middle
  [0, 0, 0, 0, 0], // 2 top
  [2, 2, 2, 2, 2], // 3 bottom
  [0, 1, 2, 1, 0], // 4 V
  [2, 1, 0, 1, 2], // 5 Λ
  [0, 0, 1, 2, 2], // 6 step down
  [2, 2, 1, 0, 0], // 7 step up
  [1, 0, 0, 0, 1], // 8 cup up
  [1, 2, 2, 2, 1], // 9 cup down
  [1, 0, 1, 2, 1], // 10 zig-zag
]

export const LINE_COUNT = PAYLINES.length

if (PAYLINES.some(l => l.some(r => r < 0 || r >= ROWS))) throw new Error('payline out of range')
