import { Container, Graphics, Sprite } from 'pixi.js'
import { ROWS } from '../reels'
import type { SymbolId } from '../symbols'
import type { SlotsAtlas } from './atlas'
import { CELL_H, COLORS, REEL_W, REEL_Y, SYMBOL_SIZE, reelX } from './layout'

type Phase = 'idle' | 'windup' | 'spin' | 'stop' | 'settle'

const MAX_SPEED = 24 // symbols per second
const ACCEL_TIME = 0.28 // s to reach full speed
const WINDUP_TIME = 0.14 // s of the small backwards pull before spinning
const WINDUP_DIST = 0.22 // symbols
const STOP_DIST = 3 // symbols travelled while braking
const OVERSHOOT = 0.2 // symbols past the target before bouncing back
const SETTLE_TIME = 0.16
const BLUR_SPEED = 7

const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t)
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2

/**
 * One reel: a masked column of ROWS + 2 sprites that scroll over the reel
 * strip. `pos` is the strip index shown in the top row (fractional while
 * moving; decreasing = symbols move down). update() only mutates numbers and
 * existing sprites, so the ticker loop allocates nothing.
 */
export class Reel {
  readonly view = new Container()
  private readonly sprites: Sprite[] = []
  private readonly baseScale: number
  private pos = 0
  private speed = 0
  private phase: Phase = 'idle'
  private t = 0
  private delay = 0
  private pendingStop = -1
  private brakeFrom = 0
  private brakeDist = 0
  private brakeTime = 0
  private target = 0
  private blurred = false
  /** called once when the reel has fully settled */
  onStopped: (() => void) | null = null

  constructor(
    private readonly index: number,
    private readonly strip: readonly SymbolId[],
    private readonly atlas: SlotsAtlas,
  ) {
    const x = reelX(index)
    this.view.position.set(x, REEL_Y)

    const bg = new Graphics().roundRect(0, 0, REEL_W, CELL_H * ROWS, 8).fill(COLORS.cell)
    // soft shading at top and bottom so the column reads as a drum
    for (let i = 0; i < 6; i++) {
      const a = 0.05 * (6 - i)
      bg.rect(0, i * 6, REEL_W, 6).fill({ color: 0x000000, alpha: a })
      bg.rect(0, CELL_H * ROWS - (i + 1) * 6, REEL_W, 6).fill({ color: 0x000000, alpha: a })
    }
    const mask = new Graphics().roundRect(0, 0, REEL_W, CELL_H * ROWS, 8).fill(0xffffff)
    const symbols = new Container()
    symbols.mask = mask
    this.view.addChild(bg, symbols, mask)

    const first = atlas.symbols[strip[0]!]
    this.baseScale = SYMBOL_SIZE / first.width
    for (let k = 0; k < ROWS + 2; k++) {
      const s = new Sprite(first)
      s.anchor.set(0.5)
      s.scale.set(this.baseScale)
      s.x = REEL_W / 2
      symbols.addChild(s)
      this.sprites.push(s)
    }
    this.layout()
  }

  get spinning(): boolean {
    return this.phase !== 'idle'
  }

  /** Jumps straight to a stop position (initial grid, restored state). */
  setStop(stop: number): void {
    this.pos = stop
    this.speed = 0
    this.phase = 'idle'
    this.setBlur(false)
    this.layout()
  }

  start(delay: number): void {
    this.phase = 'windup'
    this.t = 0
    this.delay = delay
    this.pendingStop = -1
    this.speed = 0
    this.target = this.pos
  }

  /** Asks the reel to land on `stop`. Applied once it is at full speed. */
  requestStop(stop: number): void {
    this.pendingStop = stop
  }

  /** Lands immediately-ish (player hit Spin again): brakes as soon as possible. */
  slam(stop: number): void {
    this.pendingStop = stop
    if (this.phase === 'windup') {
      this.phase = 'spin'
      this.delay = 0
      this.speed = MAX_SPEED
    }
    if (this.phase === 'spin') this.speed = MAX_SPEED
  }

  /** Sprite showing `row` of the stopped reel (for win highlighting). */
  cell(row: number): Sprite {
    return this.sprites[row + 1]!
  }

  resetCells(): void {
    for (const s of this.sprites) s.scale.set(this.baseScale)
  }

  /** Pulses one visible cell; `amount` 0..1. */
  pulse(row: number, amount: number): void {
    this.sprites[row + 1]!.scale.set(this.baseScale * (1 + 0.12 * amount))
  }

  update(dt: number): void {
    if (this.phase === 'idle') return
    if (this.delay > 0) {
      this.delay -= dt
      return
    }
    this.t += dt

    switch (this.phase) {
      case 'windup': {
        const u = Math.min(1, this.t / WINDUP_TIME)
        this.pos = this.target + WINDUP_DIST * Math.sin(u * Math.PI)
        if (u >= 1) {
          this.pos = this.target
          this.phase = 'spin'
          this.t = 0
        }
        break
      }
      case 'spin': {
        this.speed = Math.min(MAX_SPEED, this.speed + (MAX_SPEED / ACCEL_TIME) * dt)
        this.pos -= this.speed * dt
        if (this.pos < -this.strip.length) this.pos += this.strip.length
        if (this.pendingStop >= 0 && this.speed >= MAX_SPEED) this.beginBrake()
        break
      }
      case 'stop': {
        const u = Math.min(1, this.t / this.brakeTime)
        this.pos = this.brakeFrom - this.brakeDist * easeOutQuad(u)
        this.speed = MAX_SPEED * (1 - u)
        if (u >= 1) {
          this.phase = 'settle'
          this.t = 0
        }
        break
      }
      case 'settle': {
        const u = Math.min(1, this.t / SETTLE_TIME)
        this.pos = this.target - OVERSHOOT + OVERSHOOT * easeInOutSine(u)
        if (u >= 1) {
          this.pos = this.target
          this.phase = 'idle'
          this.speed = 0
          this.setBlur(false)
          this.layout()
          this.onStopped?.()
          return
        }
        break
      }
    }
    this.setBlur(this.speed > BLUR_SPEED)
    this.layout()
  }

  /**
   * Starts braking towards the pending stop. While blurred the strip can jump
   * unnoticed, so the reel is re-positioned STOP_DIST symbols above the target
   * (keeping the fraction, so nothing visibly snaps) and decelerates from there.
   */
  private beginBrake(): void {
    const stop = this.pendingStop
    this.pendingStop = -1
    this.target = stop
    const frac = this.pos - Math.floor(this.pos)
    this.brakeFrom = stop + STOP_DIST + frac
    this.pos = this.brakeFrom
    this.brakeDist = STOP_DIST + frac + OVERSHOOT
    // constant deceleration from MAX_SPEED: distance = v * t / 2
    this.brakeTime = (2 * this.brakeDist) / MAX_SPEED
    this.phase = 'stop'
    this.t = 0
  }

  private setBlur(on: boolean): void {
    this.blurred = on
  }

  private layout(): void {
    const len = this.strip.length
    const base = Math.floor(this.pos)
    const frac = this.pos - base
    const textures = this.blurred ? this.atlas.blurred : this.atlas.symbols
    for (let k = 0; k < this.sprites.length; k++) {
      const idx = (((base + k - 1) % len) + len) % len
      const s = this.sprites[k]!
      s.texture = textures[this.strip[idx]!]
      s.y = (k - 1 - frac) * CELL_H + CELL_H / 2
    }
  }
}
