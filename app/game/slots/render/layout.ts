// Design-space layout of the cabinet. The stage is scaled to fit the canvas,
// so every position here is in "design pixels" (1000 × 620).
import { REELS, ROWS } from '../reels'

export const DESIGN_W = 1000
export const DESIGN_H = 620

export const COLORS = {
  cabinet: 0x7a0f12,
  gold: 0xd9a62e,
  marqueeText: 0xf6c445,
  bulbA: 0xff8a00,
  bulbB: 0xffe08a,
  cell: 0xfafaf5,
  frame: 0x0b0b0b,
  payline: 0xe01e26,
} as const

/** One colour per payline (win highlight and the paytable diagrams). */
export const LINE_COLORS = [0xe01e26, 0x2ea8ff, 0x3ccf4e, 0xffb000, 0xd04cff, 0xff6a3d, 0x00d1c1, 0xff4f9a, 0x9be22d, 0xffffff] as const

export const MARQUEE = { x: 60, y: 12, w: 880, h: 118, r: 22 }

export const REEL_FRAME = { x: 40, y: 148, w: 920, h: 458, r: 18 }
const PAD = 16
const GAP = 10

export const REEL_W = (REEL_FRAME.w - PAD * 2 - GAP * (REELS - 1)) / REELS
export const CELL_H = (REEL_FRAME.h - PAD * 2) / ROWS
export const SYMBOL_SIZE = Math.min(REEL_W, CELL_H) * 0.84

export const reelX = (reel: number) => REEL_FRAME.x + PAD + reel * (REEL_W + GAP)
export const REEL_Y = REEL_FRAME.y + PAD

/** Centre of a cell in design space. */
export const cellCenter = (reel: number, row: number) => ({
  x: reelX(reel) + REEL_W / 2,
  y: REEL_Y + row * CELL_H + CELL_H / 2,
})
