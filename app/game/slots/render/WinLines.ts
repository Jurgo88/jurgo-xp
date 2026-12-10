import { Container, Graphics } from 'pixi.js'
import type { Evaluation, LineWin, ScatterWin } from '../evaluate'
import { PAYLINES } from '../paylines'
import { REELS } from '../reels'
import type { Reel } from './Reel'
import { CELL_H, LINE_COLORS, REEL_FRAME, REEL_W, cellCenter } from './layout'

const STEP_TIME = 1.4 // s each line stays highlighted

/** What is highlighted right now: every win, one payline, or the scatter. */
export type WinStep =
  | { kind: 'all', total: number }
  | { kind: 'line', win: LineWin }
  | { kind: 'scatter', win: ScatterWin, freeSpins: number }

/**
 * Shows the winning paylines one after another (all of them together first)
 * and pulses the winning symbols. Lines are redrawn only when the highlighted
 * line changes; the per-frame work is just a few scale updates.
 */
export class WinLines {
  readonly view = new Container()
  private readonly g = new Graphics()
  /** cells to pulse for each step: flat [reel, row, reel, row, ...] */
  private steps: { lines: number[], cells: number[], info: WinStep }[] = []
  private step = -1
  private t = 0
  private pulseT = 0

  /** called whenever the highlighted step changes (null = cleared) */
  onStep: ((step: WinStep | null) => void) | null = null

  constructor(private readonly reels: Reel[]) {
    this.view.addChild(this.g)
  }

  get active(): boolean {
    return this.steps.length > 0
  }

  show(ev: Evaluation): void {
    this.clear()
    const multi = ev.lines.length + (ev.scatter ? 1 : 0) > 1
    const single: WinStep = ev.lines[0] ? { kind: 'line', win: ev.lines[0] } : { kind: 'scatter', win: ev.scatter!, freeSpins: ev.freeSpins }
    const all = { lines: ev.lines.map(l => l.line), cells: [] as number[], info: multi ? { kind: 'all', total: ev.total } as WinStep : single }
    for (const l of ev.lines) for (const [r, row] of l.cells) all.cells.push(r, row)
    if (ev.scatter) for (const [r, row] of ev.scatter.cells) all.cells.push(r, row)
    this.steps.push(all)
    if (multi) {
      for (const l of ev.lines) this.steps.push({ lines: [l.line], cells: l.cells.flat(), info: { kind: 'line', win: l } })
      if (ev.scatter) this.steps.push({ lines: [], cells: ev.scatter.cells.flat(), info: { kind: 'scatter', win: ev.scatter, freeSpins: ev.freeSpins } })
    }
    this.step = -1
    this.next()
  }

  clear(): void {
    this.steps = []
    this.step = -1
    this.g.clear()
    for (const r of this.reels) r.resetCells()
    this.onStep?.(null)
  }

  update(dt: number): void {
    if (!this.steps.length) return
    this.t += dt
    this.pulseT += dt
    if (this.t >= STEP_TIME && this.steps.length > 1) this.next()
    const amount = (Math.sin(this.pulseT * 9) + 1) / 2
    const cells = this.steps[this.step]!.cells
    for (let i = 0; i < cells.length; i += 2) this.reels[cells[i]!]!.pulse(cells[i + 1]!, amount)
  }

  private next(): void {
    for (const r of this.reels) r.resetCells()
    this.step = (this.step + 1) % this.steps.length
    this.t = 0
    this.draw(this.steps[this.step]!.lines)
    this.onStep?.(this.steps[this.step]!.info)
  }

  private draw(lines: number[]): void {
    const g = this.g
    g.clear()
    for (const li of lines) {
      const line = PAYLINES[li]!
      const color = LINE_COLORS[li % LINE_COLORS.length]!
      const left = REEL_FRAME.x + 4
      const right = REEL_FRAME.x + REEL_FRAME.w - 4
      const start = cellCenter(0, line[0])
      g.moveTo(left, start.y)
      for (let r = 0; r < REELS; r++) {
        const c = cellCenter(r, line[r]!)
        g.lineTo(c.x, c.y)
      }
      g.lineTo(right, cellCenter(REELS - 1, line[REELS - 1]!).y)
      g.stroke({ width: 10, color: 0x000000, alpha: 0.35, join: 'round', cap: 'round' })

      g.moveTo(left, start.y)
      for (let r = 0; r < REELS; r++) {
        const c = cellCenter(r, line[r]!)
        g.lineTo(c.x, c.y)
      }
      g.lineTo(right, cellCenter(REELS - 1, line[REELS - 1]!).y)
      g.stroke({ width: 5, color, join: 'round', cap: 'round' })
      // number badge on the left edge
      g.circle(left + 2, start.y, 12).fill(color).stroke({ width: 2, color: 0x000000 })
    }
    // frame around winning cells of the current step
    const cells = this.steps[this.step]!.cells
    for (let i = 0; i < cells.length; i += 2) {
      const c = cellCenter(cells[i]!, cells[i + 1]!)
      g.roundRect(c.x - REEL_W / 2 + 4, c.y - CELL_H / 2 + 6, REEL_W - 8, CELL_H - 12, 10).stroke({ width: 4, color: 0xf6c445, alpha: 0.9 })
    }
  }
}
