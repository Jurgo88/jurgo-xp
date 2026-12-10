import { Application, Container, Graphics, type Ticker } from 'pixi.js'
import type { Evaluation } from '../evaluate'
import { REELS, STRIPS } from '../reels'
import { buildAtlas, type SlotsAtlas } from './atlas'
import { loadDisplayFont } from './fonts'
import { CELL_H, COLORS, DESIGN_H, DESIGN_W, REEL_FRAME, REEL_Y } from './layout'
import { Marquee } from './Marquee'
import { Particles } from './Particles'
import { Reel } from './Reel'
import { WinLines, type WinStep } from './WinLines'
import type { SymbolId } from '../symbols'

const MIN_SPIN = 0.7 // s before the first reel may stop
const STOP_GAP = 0.2 // s between reels stopping, left to right
const START_STAGGER = 0.06

export interface SlotsRendererOptions {
  /** called when each reel lands (sound) */
  onReelStop?: (reel: number) => void
  /** highlighted win changed (for the caption under the reels) */
  onWinStep?: (step: WinStep | null) => void
}

/**
 * Everything drawn with PixiJS: marquee, reels, win lines and particles.
 * Game rules live in ../ (pure functions); this class only animates results.
 */
export class SlotsRenderer {
  private readonly stage = new Container()
  private readonly reels: Reel[]
  private readonly marquee: Marquee
  private readonly winLines: WinLines
  private readonly particles: Particles
  private readonly observer: ResizeObserver
  private readonly tick = (t: Ticker) => this.update(t.deltaMS / 1000)
  private spinT = -1
  private stops: number[] = []
  private nextToStop = 0
  private landed = 0
  private resolveSpin: (() => void) | null = null
  private destroyed = false

  private constructor(
    private readonly app: Application,
    private readonly atlas: SlotsAtlas,
    private readonly host: HTMLElement,
    initialStops: readonly number[],
    private readonly opts: SlotsRendererOptions,
  ) {
    app.stage.addChild(this.stage)

    const frame = new Graphics()
      .roundRect(REEL_FRAME.x, REEL_FRAME.y, REEL_FRAME.w, REEL_FRAME.h, REEL_FRAME.r)
      .fill(COLORS.frame)
      .stroke({ width: 4, color: COLORS.gold })
    this.marquee = new Marquee(atlas)
    this.reels = STRIPS.map((strip, i) => new Reel(i, strip, atlas))
    this.reels.forEach((r, i) => {
      r.setStop(initialStops[i] ?? 0)
      r.onStopped = () => this.onReelStopped(i)
    })

    // static red win line across the middle row, with arrow tabs on both sides
    const midY = REEL_Y + CELL_H * 1.5
    const payline = new Graphics()
      .rect(REEL_FRAME.x + 12, midY - 2, REEL_FRAME.w - 24, 4).fill({ color: COLORS.payline, alpha: 0.75 })
      .poly([REEL_FRAME.x - 2, midY - 12, REEL_FRAME.x + 14, midY, REEL_FRAME.x - 2, midY + 12]).fill(COLORS.payline)
      .poly([REEL_FRAME.x + REEL_FRAME.w + 2, midY - 12, REEL_FRAME.x + REEL_FRAME.w - 14, midY, REEL_FRAME.x + REEL_FRAME.w + 2, midY + 12]).fill(COLORS.payline)

    this.winLines = new WinLines(this.reels)
    this.winLines.onStep = step => this.opts.onWinStep?.(step)
    this.particles = new Particles(atlas)
    this.stage.addChild(this.marquee.view, frame, ...this.reels.map(r => r.view), payline, this.winLines.view, this.particles.view)

    app.ticker.add(this.tick)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
    this.resize()
  }

  /** Creates the Pixi app inside `host`. Pixi itself is loaded by the caller via dynamic import. */
  static async create(host: HTMLElement, initialStops: readonly number[], opts: SlotsRendererOptions = {}): Promise<SlotsRenderer> {
    await loadDisplayFont()
    const app = new Application()
    const resolution = Math.min(window.devicePixelRatio || 1, 2)
    await app.init({
      preference: 'webgl',
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution,
      width: Math.max(1, host.clientWidth),
      height: Math.max(1, host.clientHeight),
    })
    app.canvas.setAttribute('aria-hidden', 'true')
    app.canvas.style.display = 'block'
    host.appendChild(app.canvas)
    const atlas = buildAtlas(app.renderer, resolution)
    return new SlotsRenderer(app, atlas, host, initialStops, opts)
  }

  get spinning(): boolean {
    return this.spinT >= 0
  }

  /** Spins all reels and resolves once the last one has landed on `stops`. */
  spin(stops: readonly number[]): Promise<void> {
    this.clearWins()
    this.stops = [...stops]
    this.nextToStop = 0
    this.landed = 0
    this.spinT = 0
    this.reels.forEach((r, i) => r.start(i * START_STAGGER))
    return new Promise(resolve => {
      this.resolveSpin = resolve
    })
  }

  /** Player pressed Spin again: stop every reel as soon as possible. */
  slam(): void {
    if (!this.spinning) return
    for (let i = this.nextToStop; i < REELS; i++) this.reels[i]!.slam(this.stops[i]!)
    this.nextToStop = REELS
  }

  showWins(ev: Evaluation, big: boolean): void {
    if (ev.total <= 0) return
    this.winLines.show(ev)
    this.marquee.setExcited(true)
    if (big) this.particles.bigWin()
  }

  clearWins(): void {
    this.winLines.clear()
    this.particles.stop()
    this.marquee.setExcited(false)
  }

  /** PNG data URLs of the symbol textures, for the HTML paytable. */
  symbolImages(): Record<SymbolId, string> {
    const out = {} as Record<SymbolId, string>
    for (const [id, tex] of Object.entries(this.atlas.symbols) as [SymbolId, (typeof this.atlas.symbols)[SymbolId]][]) {
      out[id] = this.app.renderer.extract.canvas({ target: tex }).toDataURL?.('image/png') ?? ''
    }
    return out
  }

  /** Pause rendering while the window is minimised. */
  setPaused(paused: boolean): void {
    if (paused) this.app.ticker.stop()
    else this.app.ticker.start()
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.observer.disconnect()
    this.app.ticker.remove(this.tick)
    this.resolveSpin?.()
    this.resolveSpin = null
    for (const r of this.reels) r.onStopped = null
    this.winLines.onStep = null
    this.app.destroy(true, { children: true, texture: true, textureSource: true })
    this.atlas.destroy()
  }

  private update(dt: number): void {
    // clamp long frames (tab switch) so animations don't jump
    const d = Math.min(dt, 0.05)
    if (this.spinT >= 0) {
      this.spinT += d
      while (this.nextToStop < REELS && this.spinT >= MIN_SPIN + this.nextToStop * STOP_GAP) {
        this.reels[this.nextToStop]!.requestStop(this.stops[this.nextToStop]!)
        this.nextToStop++
      }
    }
    for (let i = 0; i < this.reels.length; i++) this.reels[i]!.update(d)
    this.marquee.update(d)
    this.winLines.update(d)
    this.particles.update(d)
  }

  private onReelStopped(i: number): void {
    this.opts.onReelStop?.(i)
    if (++this.landed === REELS) {
      this.spinT = -1
      const done = this.resolveSpin
      this.resolveSpin = null
      done?.()
    }
  }

  private resize(): void {
    if (this.destroyed) return
    const w = Math.max(1, this.host.clientWidth)
    const h = Math.max(1, this.host.clientHeight)
    this.app.renderer.resize(w, h)
    const scale = Math.min(w / DESIGN_W, h / DESIGN_H)
    this.stage.scale.set(scale)
    this.stage.position.set((w - DESIGN_W * scale) / 2, (h - DESIGN_H * scale) / 2)
  }
}
