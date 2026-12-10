export const SYMBOLS = ['cherry', 'lemon', 'bell', 'bar', 'seven', 'star', 'diamond'] as const
export type SymbolId = (typeof SYMBOLS)[number]

/** Substitutes for every symbol except the scatter. */
export const WILD: SymbolId = 'star'
/** Pays anywhere and triggers free spins. Not substituted by the wild. */
export const SCATTER: SymbolId = 'diamond'

/** Base pay for 3 of a kind, multiplied by the line bet (lines) or the total bet (scatter). */
export const PAYTABLE: Record<SymbolId, number> = {
  cherry: 2,
  lemon: 3,
  diamond: 4,
  bell: 5,
  bar: 8,
  star: 10,
  seven: 20,
}

/** Multiplier for 3, 4 or 5 matching symbols. */
export const COUNT_MULTIPLIER: Record<number, number> = { 3: 1, 4: 2, 5: 4 }

export function payFor(symbol: SymbolId, count: number): number {
  const m = COUNT_MULTIPLIER[count]
  return m ? PAYTABLE[symbol] * m : 0
}
