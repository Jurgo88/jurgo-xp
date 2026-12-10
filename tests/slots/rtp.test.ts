import { describe, expect, it } from 'vitest'
import { FREE_SPINS_AWARD, mulberry32, spinFromSeed } from '../../app/game/slots'

/**
 * Monte Carlo RTP: plays SPINS paid spins (plus every free spin they trigger)
 * at a fixed bet and compares credits won to credits staked.
 */
function simulate(spins: number, bet = 100, seed = 2026) {
  const seeds = mulberry32(seed)
  let staked = 0
  let won = 0
  let hits = 0
  let bigWins = 0
  let triggers = 0
  for (let i = 0; i < spins; i++) {
    staked += bet
    let pending = 1
    let free = false
    while (pending-- > 0) {
      const r = spinFromSeed(Math.floor(seeds() * 2 ** 32), bet)
      won += r.evaluation.total
      if (r.bigWin) bigWins++
      if (!free && r.evaluation.total > 0) hits++
      if (r.evaluation.freeSpins) {
        pending += FREE_SPINS_AWARD
        if (!free) triggers++
      }
      free = true
    }
  }
  return { rtp: (won / staked) * 100, hitRate: (hits / spins) * 100, bigWinEvery: spins / bigWins, freeSpinsEvery: spins / triggers }
}

describe('RTP', () => {
  it('stays between 92 % and 96 % over 1 000 000 spins', () => {
    const s = simulate(1_000_000)
    // stderr so the number shows up even when the test passes
    process.stderr.write(
      `\nRTP ${s.rtp.toFixed(2)} % · hit rate ${s.hitRate.toFixed(1)} % · ` +
      `big win 1 in ${Math.round(s.bigWinEvery)} · free spins 1 in ${Math.round(s.freeSpinsEvery)}\n`,
    )
    expect(s.rtp).toBeGreaterThan(92)
    expect(s.rtp).toBeLessThan(96)
  })
})
