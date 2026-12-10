import { describe, expect, it } from 'vitest'
import { PAYLINES, evaluate, evaluateLine, payFor, type Grid, type SymbolId } from '../../app/game/slots'

const filler: SymbolId[] = ['cherry', 'lemon', 'bell', 'bar', 'seven']

/** A grid with no line wins and no scatters (each reel a different symbol cycle). */
function blank(): Grid {
  // reel r, row k → shifted so no two adjacent reels share a symbol on any row
  return Array.from({ length: 5 }, (_, r) => [0, 1, 2].map(k => filler[(r * 2 + k) % 5]!))
}

/** Puts `syms` (left to right) on the given payline of a blank grid. */
function onLine(lineIdx: number, syms: SymbolId[]): Grid {
  const g = blank()
  PAYLINES[lineIdx]!.forEach((row, reel) => {
    if (syms[reel]) g[reel]![row] = syms[reel]!
  })
  return g
}

describe('evaluate', () => {
  it('blank grid pays nothing', () => {
    const e = evaluate(blank(), 100)
    expect(e.total).toBe(0)
    expect(e.lines).toHaveLength(0)
    expect(e.scatter).toBeNull()
  })

  it('pays 3, 4 and 5 of a kind with ×1/2/4 on every line', () => {
    PAYLINES.forEach((_, i) => {
      for (const n of [3, 4, 5]) {
        const g = onLine(i, Array(n).fill('bar'))
        // break the run after n so it is exactly n long
        if (n < 5) g[n]![PAYLINES[i]![n]!] = 'cherry'
        const e = evaluate(g, 100) // line bet 10
        const win = e.lines.find(l => l.line === i)
        expect(win, `line ${i + 1}, ${n}×`).toBeDefined()
        expect(win!.symbol).toBe('bar')
        expect(win!.count).toBe(n)
        expect(win!.amount).toBe(8 * { 3: 1, 4: 2, 5: 4 }[n]! * 10)
        expect(win!.cells).toEqual(PAYLINES[i]!.slice(0, n).map((row, reel) => [reel, row]))
      }
    })
  })

  it('needs the run to start on the leftmost reel', () => {
    const w = evaluateLine(onLine(0, ['cherry', 'seven', 'seven', 'seven', 'seven']), PAYLINES[0]!)
    expect(w).toBeNull()
  })

  it('pays two of a kind as nothing', () => {
    const g = onLine(0, ['seven', 'seven', 'cherry'])
    expect(evaluate(g, 100).lines.find(l => l.line === 0)).toBeUndefined()
  })

  it('uses the paytable from the spec', () => {
    expect(payFor('cherry', 3)).toBe(2)
    expect(payFor('lemon', 3)).toBe(3)
    expect(payFor('diamond', 3)).toBe(4)
    expect(payFor('bell', 3)).toBe(5)
    expect(payFor('bar', 3)).toBe(8)
    expect(payFor('star', 3)).toBe(10)
    expect(payFor('seven', 5)).toBe(80)
    expect(payFor('seven', 2)).toBe(0)
  })
})

describe('wild', () => {
  it('substitutes in the middle of a run', () => {
    const w = evaluateLine(onLine(0, ['bell', 'star', 'bell', 'star', 'bell']), PAYLINES[0]!)
    expect(w).toEqual({ symbol: 'bell', count: 5, pay: 20 })
  })

  it('leading wilds take the first real symbol', () => {
    const w = evaluateLine(onLine(0, ['star', 'star', 'seven', 'cherry']), PAYLINES[0]!)
    expect(w).toEqual({ symbol: 'seven', count: 3, pay: 20 })
  })

  it('a pure wild run pays as wilds when that is worth more', () => {
    // 4 wilds (10×2 = 20) beat 5 cherries via substitution (2×4 = 8)
    const w = evaluateLine(onLine(0, ['star', 'star', 'star', 'star', 'cherry']), PAYLINES[0]!)
    expect(w).toEqual({ symbol: 'star', count: 4, pay: 20 })
  })

  it('five wilds pay as wilds', () => {
    const w = evaluateLine(onLine(0, Array(5).fill('star')), PAYLINES[0]!)
    expect(w).toEqual({ symbol: 'star', count: 5, pay: 40 })
  })

  it('does not substitute for the scatter', () => {
    const w = evaluateLine(onLine(0, ['star', 'diamond', 'diamond', 'cherry']), PAYLINES[0]!)
    expect(w).toBeNull()
  })

  it('diamonds on a line do not pay as a line', () => {
    const w = evaluateLine(onLine(0, ['diamond', 'diamond', 'diamond']), PAYLINES[0]!)
    expect(w).toBeNull()
  })
})

describe('scatter', () => {
  const withDiamonds = (cells: [number, number][]) => {
    const g = blank()
    for (const [reel, row] of cells) g[reel]![row] = 'diamond'
    return g
  }

  it('2 diamonds pay nothing and give no free spins', () => {
    const e = evaluate(withDiamonds([[0, 0], [3, 2]]), 100)
    expect(e.scatter).toBeNull()
    expect(e.freeSpins).toBe(0)
  })

  it('3 diamonds anywhere give 10 free spins and pay 4× total bet', () => {
    const e = evaluate(withDiamonds([[0, 2], [2, 0], [4, 1]]), 50)
    expect(e.freeSpins).toBe(10)
    expect(e.scatter).toMatchObject({ count: 3, amount: 200 })
    expect(e.total).toBe(200)
  })

  it('4 and 5 diamonds pay ×2 and ×4', () => {
    expect(evaluate(withDiamonds([[0, 0], [1, 1], [2, 2], [3, 0]]), 10).scatter!.amount).toBe(80)
    expect(evaluate(withDiamonds([[0, 0], [1, 1], [2, 2], [3, 0], [4, 1]]), 10).scatter!.amount).toBe(160)
  })

  it('counts reels, not symbols', () => {
    const e = evaluate(withDiamonds([[0, 0], [0, 1], [0, 2], [1, 0]]), 10)
    expect(e.scatter).toBeNull()
  })

  it('adds line wins and scatter wins together', () => {
    const g = onLine(0, ['seven', 'seven', 'seven', 'cherry'])
    g[0]![0] = 'diamond'
    g[2]![2] = 'diamond'
    g[4]![0] = 'diamond'
    const e = evaluate(g, 100)
    const lineTotal = e.lines.reduce((s, l) => s + l.amount, 0)
    expect(e.scatter!.amount).toBe(400)
    expect(e.total).toBe(lineTotal + 400)
  })
})
