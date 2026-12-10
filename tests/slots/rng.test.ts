import { describe, expect, it } from 'vitest'
import { mulberry32, randInt, randomSeed, spinFromSeed } from '../../app/game/slots'

describe('mulberry32', () => {
  it('is deterministic for the same seed', () => {
    const a = mulberry32(123)
    const b = mulberry32(123)
    for (let i = 0; i < 1000; i++) expect(a()).toBe(b())
  })

  it('gives different sequences for different seeds', () => {
    const a = mulberry32(1)
    const b = mulberry32(2)
    expect([a(), a(), a()]).not.toEqual([b(), b(), b()])
  })

  it('stays in [0, 1) and is roughly uniform', () => {
    const rng = mulberry32(99)
    const buckets = new Array(10).fill(0)
    for (let i = 0; i < 100_000; i++) {
      const v = rng()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
      buckets[Math.floor(v * 10)]++
    }
    for (const n of buckets) expect(Math.abs(n - 10_000)).toBeLessThan(500)
  })

  it('randInt stays in range', () => {
    const rng = mulberry32(5)
    for (let i = 0; i < 1000; i++) {
      const v = randInt(rng, 7)
      expect(Number.isInteger(v) && v >= 0 && v < 7).toBe(true)
    }
  })

  it('randomSeed returns a 32-bit unsigned integer', () => {
    const s = randomSeed()
    expect(Number.isInteger(s) && s >= 0 && s < 2 ** 32).toBe(true)
  })
})

describe('spin replay', () => {
  it('replays the exact same spin from its seed', () => {
    const first = spinFromSeed(0xdeadbeef, 50)
    const again = spinFromSeed(0xdeadbeef, 50)
    expect(again).toEqual(first)
  })
})
