import { describe, expect, it } from 'vitest'
import {
  MAX_BET, MIN_BET, START_CREDITS, betDown, betUp, canSpin, deserialize, initialState,
  isBroke, maxBet, mulberry32, refill, serialize, shouldStopAuto, spin, spinFromSeed,
} from '../../app/game/slots'

/** Finds a seed whose spin satisfies `pred` (deterministic search). */
function findSeed(pred: (r: ReturnType<typeof spinFromSeed>) => boolean, bet = 100): number {
  const rng = mulberry32(1)
  for (let i = 0; i < 200_000; i++) {
    const seed = Math.floor(rng() * 2 ** 32)
    if (pred(spinFromSeed(seed, bet))) return seed
  }
  throw new Error('no seed found')
}

describe('bet', () => {
  it('starts at 1000 credits and the minimum bet', () => {
    expect(initialState()).toEqual({ credits: START_CREDITS, bet: MIN_BET, freeSpins: 0, lastWin: 0 })
  })

  it('moves in steps of 10 and clamps to 10–100', () => {
    let s = initialState()
    s = betDown(s)
    expect(s.bet).toBe(MIN_BET)
    for (let i = 0; i < 20; i++) s = betUp(s)
    expect(s.bet).toBe(MAX_BET)
    expect(betDown(s).bet).toBe(90)
  })

  it('max bet is 100, or the most the player can afford', () => {
    expect(maxBet(initialState()).bet).toBe(100)
    expect(maxBet({ ...initialState(), credits: 47 }).bet).toBe(40)
    expect(maxBet({ ...initialState(), credits: 3 }).bet).toBe(MIN_BET)
  })
})

describe('spin', () => {
  it('charges the bet and adds the win', () => {
    const seed = findSeed(r => r.evaluation.total > 0 && r.evaluation.freeSpins === 0)
    const s = { ...initialState(), bet: 100 }
    const { state, result } = spin(s, seed)
    expect(result.cost).toBe(100)
    expect(state.credits).toBe(1000 - 100 + result.evaluation.total)
    expect(state.lastWin).toBe(result.evaluation.total)
  })

  it('refuses to spin without enough credits', () => {
    const s = { ...initialState(), credits: 50, bet: 100 }
    expect(canSpin(s)).toBe(false)
    expect(() => spin(s, 1)).toThrow()
  })

  it('allows a spin with exactly the bet left', () => {
    const s = { ...initialState(), credits: 100, bet: 100 }
    expect(canSpin(s)).toBe(true)
    const losing = findSeed(r => r.evaluation.total === 0)
    expect(spin(s, losing).state.credits).toBe(0)
  })

  it('3+ diamonds award 10 free spins that cost nothing', () => {
    const trigger = findSeed(r => r.evaluation.freeSpins > 0, 100)
    const s0 = { ...initialState(), bet: 100 }
    const s1 = spin(s0, trigger).state
    expect(s1.freeSpins).toBe(10)

    const losing = findSeed(r => r.evaluation.total === 0)
    const { state: s2, result } = spin(s1, losing)
    expect(result.wasFreeSpin).toBe(true)
    expect(result.cost).toBe(0)
    expect(s2.credits).toBe(s1.credits)
    expect(s2.freeSpins).toBe(9)
  })

  it('free spins work even with no credits', () => {
    const s = { ...initialState(), credits: 0, freeSpins: 2 }
    expect(canSpin(s)).toBe(true)
    expect(isBroke(s)).toBe(false)
  })

  it('a free spin that retriggers adds 10 more', () => {
    const trigger = findSeed(r => r.evaluation.freeSpins > 0, 10)
    const s = spin({ ...initialState(), freeSpins: 3 }, trigger).state
    expect(s.freeSpins).toBe(3 - 1 + 10)
  })
})

describe('auto-spin, broke and refill', () => {
  it('stops on a big win (10× bet or more)', () => {
    const seed = findSeed(r => r.bigWin)
    const { state, result } = spin({ ...initialState(), bet: 100 }, seed)
    expect(result.evaluation.total).toBeGreaterThanOrEqual(1000)
    expect(shouldStopAuto(state, result)).toBe(true)
  })

  it('stops when the next spin is unaffordable', () => {
    const losing = findSeed(r => r.evaluation.total === 0)
    const { state, result } = spin({ ...initialState(), credits: 150, bet: 100 }, losing)
    expect(shouldStopAuto(state, result)).toBe(true)
  })

  it('is broke below the minimum bet and refill restores 1000', () => {
    const s = { ...initialState(), credits: 5, bet: 100 }
    expect(isBroke(s)).toBe(true)
    expect(refill(s).credits).toBe(START_CREDITS)
  })
})

describe('persistence', () => {
  it('round-trips through serialize/deserialize', () => {
    const s = { credits: 420, bet: 70, freeSpins: 4, lastWin: 0 }
    expect(deserialize(serialize(s))).toEqual(s)
  })

  it('falls back to the initial state on missing or broken data', () => {
    expect(deserialize(null)).toEqual(initialState())
    expect(deserialize('{nope')).toEqual(initialState())
    expect(deserialize('{"credits":-5,"bet":"x"}')).toEqual(initialState())
  })

  it('clamps a tampered bet', () => {
    expect(deserialize('{"credits":500,"bet":999}').bet).toBe(MAX_BET)
  })
})
