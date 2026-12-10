import { evaluate, type Evaluation } from './evaluate'
import { gridFromStops, pickStops, type Grid } from './reels'
import { mulberry32 } from './rng'

export const START_CREDITS = 1000
export const MIN_BET = 10
export const MAX_BET = 100
export const BET_STEP = 10
export const AUTO_SPINS = 10
/** A win of at least this many times the total bet is a "big win". */
export const BIG_WIN_X = 10

export interface SlotsState {
  credits: number
  /** total bet across all 10 lines */
  bet: number
  freeSpins: number
  lastWin: number
}

export interface SpinResult {
  seed: number
  stops: number[]
  grid: Grid
  evaluation: Evaluation
  /** credits charged for this spin (0 during free spins) */
  cost: number
  wasFreeSpin: boolean
  bigWin: boolean
}

export const initialState = (): SlotsState => ({ credits: START_CREDITS, bet: MIN_BET, freeSpins: 0, lastWin: 0 })

const clampBet = (bet: number) => Math.min(MAX_BET, Math.max(MIN_BET, Math.round(bet / BET_STEP) * BET_STEP))

export const betUp = (s: SlotsState): SlotsState => ({ ...s, bet: clampBet(s.bet + BET_STEP) })
export const betDown = (s: SlotsState): SlotsState => ({ ...s, bet: clampBet(s.bet - BET_STEP) })
/** Highest bet the player can afford (at least MIN_BET). */
export const maxBet = (s: SlotsState): SlotsState => ({ ...s, bet: clampBet(Math.max(MIN_BET, Math.min(MAX_BET, Math.floor(s.credits / BET_STEP) * BET_STEP))) })

export const canSpin = (s: SlotsState): boolean => s.freeSpins > 0 || s.credits >= s.bet
/** Out of credits: no free spins left and not even the minimum bet. */
export const isBroke = (s: SlotsState): boolean => s.freeSpins === 0 && s.credits < MIN_BET
export const refill = (s: SlotsState): SlotsState => ({ ...s, credits: START_CREDITS, bet: Math.min(s.bet, START_CREDITS), lastWin: 0 })

/** Generates a spin from a seed without touching state. Same seed → same result. */
export function spinFromSeed(seed: number, bet: number): Omit<SpinResult, 'cost' | 'wasFreeSpin'> {
  const stops = pickStops(mulberry32(seed))
  const grid = gridFromStops(stops)
  const evaluation = evaluate(grid, bet)
  return { seed, stops, grid, evaluation, bigWin: evaluation.total >= bet * BIG_WIN_X }
}

/**
 * Plays one spin. Pure: returns the next state and the result.
 * Throws if the player can't afford it (check canSpin first).
 */
export function spin(s: SlotsState, seed: number): { state: SlotsState, result: SpinResult } {
  if (!canSpin(s)) throw new Error('Not enough credits')
  const wasFreeSpin = s.freeSpins > 0
  const cost = wasFreeSpin ? 0 : s.bet
  const r = spinFromSeed(seed, s.bet)
  const state: SlotsState = {
    ...s,
    credits: s.credits - cost + r.evaluation.total,
    freeSpins: s.freeSpins - (wasFreeSpin ? 1 : 0) + r.evaluation.freeSpins,
    lastWin: r.evaluation.total,
  }
  return { state, result: { ...r, cost, wasFreeSpin } }
}

/** Should auto-spin stop after this result? */
export const shouldStopAuto = (s: SlotsState, r: SpinResult): boolean => r.bigWin || !canSpin(s)

// ---- persistence (localStorage-shaped, but storage is injected for tests) ----

export const STORAGE_KEY = 'jurgoxp:slots'

export function serialize(s: SlotsState): string {
  return JSON.stringify({ v: 1, credits: s.credits, bet: s.bet, freeSpins: s.freeSpins })
}

export function deserialize(raw: string | null | undefined): SlotsState {
  const base = initialState()
  if (!raw) return base
  try {
    const d = JSON.parse(raw)
    const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback)
    return { ...base, credits: num(d.credits, base.credits), bet: clampBet(num(d.bet, base.bet)), freeSpins: num(d.freeSpins, 0) }
  } catch {
    return base
  }
}
