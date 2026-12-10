import { PAYLINES, type Payline } from './paylines'
import type { Grid } from './reels'
import { SCATTER, WILD, payFor, type SymbolId } from './symbols'

export const FREE_SPINS_AWARD = 10
export const SCATTER_TRIGGER = 3

export interface LineWin {
  /** 0-based payline index */
  line: number
  symbol: SymbolId
  count: number
  /** credits won */
  amount: number
  /** [reel, row] of the winning symbols, left to right */
  cells: [number, number][]
}

export interface ScatterWin {
  count: number
  amount: number
  cells: [number, number][]
}

export interface Evaluation {
  lines: LineWin[]
  scatter: ScatterWin | null
  freeSpins: number
  total: number
}

/**
 * Best win on one line: counts from the leftmost reel. The wild substitutes
 * for anything except the scatter; a run of pure wilds pays as wilds if that
 * is worth more.
 */
export function evaluateLine(grid: Grid, line: Payline): { symbol: SymbolId, count: number, pay: number } | null {
  const syms = line.map((row, reel) => grid[reel]![row]!)

  let wilds = 0
  while (wilds < syms.length && syms[wilds] === WILD) wilds++
  const wildPay = payFor(WILD, wilds)

  const target = syms[wilds]
  let best = wildPay > 0 ? { symbol: WILD, count: wilds, pay: wildPay } : null

  if (target && target !== SCATTER) {
    let count = wilds
    while (count < syms.length && (syms[count] === target || syms[count] === WILD)) count++
    const pay = payFor(target, count)
    if (pay > (best?.pay ?? 0)) best = { symbol: target, count, pay }
  }
  return best
}

/** Number of reels showing the scatter (anywhere in the window). */
export function countScatters(grid: Grid): { count: number, cells: [number, number][] } {
  const cells: [number, number][] = []
  let count = 0
  grid.forEach((col, reel) => {
    let hit = false
    col.forEach((s, row) => {
      if (s === SCATTER) {
        cells.push([reel, row])
        hit = true
      }
    })
    if (hit) count++
  })
  return { count, cells }
}

/**
 * Evaluates a stopped grid. Line wins pay × line bet, scatters pay × total bet.
 * @param totalBet credits staked on all lines (line bet = totalBet / lines)
 */
export function evaluate(grid: Grid, totalBet: number, paylines: readonly Payline[] = PAYLINES): Evaluation {
  const lineBet = totalBet / paylines.length
  const lines: LineWin[] = []

  paylines.forEach((line, i) => {
    const w = evaluateLine(grid, line)
    if (!w) return
    lines.push({
      line: i,
      symbol: w.symbol,
      count: w.count,
      amount: w.pay * lineBet,
      cells: line.slice(0, w.count).map((row, reel) => [reel, row] as [number, number]),
    })
  })

  const sc = countScatters(grid)
  const scatterPay = payFor(SCATTER, Math.min(sc.count, 5))
  const scatter = sc.count >= SCATTER_TRIGGER ? { count: sc.count, amount: scatterPay * totalBet, cells: sc.cells } : null

  const total = lines.reduce((s, l) => s + l.amount, 0) + (scatter?.amount ?? 0)
  return { lines, scatter, freeSpins: scatter ? FREE_SPINS_AWARD : 0, total }
}
