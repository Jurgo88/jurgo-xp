import { Container, Sprite, Text } from 'pixi.js'
import type { SlotsAtlas } from './atlas'
import { DISPLAY_FONT } from './fonts'
import { DESIGN_H, DESIGN_W } from './layout'

const POOL = 160
const GRAVITY = 900 // design px / s²
const BURST_TIME = 2.2 // s of continuous emission
const RATE = 70 // particles per second during a burst
const BANNER_TIME = 2.8

/**
 * Coin & sparkle fountain plus the BIG WIN banner. All sprites live in a fixed
 * pool and per-particle data in typed arrays, so a burst allocates nothing.
 */
export class Particles {
  readonly view = new Container()
  private readonly sprites: Sprite[] = []
  private readonly vx = new Float32Array(POOL)
  private readonly vy = new Float32Array(POOL)
  private readonly vr = new Float32Array(POOL)
  private readonly life = new Float32Array(POOL)
  private readonly banner: Text
  private emitLeft = 0
  private emitAcc = 0
  private bannerT = -1
  private cursor = 0

  constructor(atlas: SlotsAtlas) {
    for (let i = 0; i < POOL; i++) {
      const s = new Sprite(i % 3 === 0 ? atlas.sparkle : atlas.coin)
      s.anchor.set(0.5)
      s.visible = false
      this.view.addChild(s)
      this.sprites.push(s)
    }
    this.banner = new Text({
      text: 'BIG WIN',
      style: {
        fontFamily: [DISPLAY_FONT, 'Arial Black', 'Impact', 'sans-serif'],
        fontSize: 120,
        fill: 0xf6c445,
        stroke: { color: 0x7a0f12, width: 12, join: 'round' },
        dropShadow: { color: 0x000000, blur: 18, distance: 6, alpha: 0.6, angle: Math.PI / 2 },
        letterSpacing: 4,
      },
    })
    this.banner.anchor.set(0.5)
    this.banner.position.set(DESIGN_W / 2, DESIGN_H / 2 + 40)
    this.banner.visible = false
    this.view.addChild(this.banner)
  }

  bigWin(): void {
    this.emitLeft = BURST_TIME
    this.bannerT = 0
    this.banner.visible = true
  }

  stop(): void {
    this.emitLeft = 0
    this.bannerT = -1
    this.banner.visible = false
    for (let i = 0; i < POOL; i++) {
      this.life[i] = 0
      this.sprites[i]!.visible = false
    }
  }

  update(dt: number): void {
    if (this.emitLeft > 0) {
      this.emitLeft -= dt
      this.emitAcc += RATE * dt
      while (this.emitAcc >= 1) {
        this.emitAcc -= 1
        this.spawn()
      }
    }

    for (let i = 0; i < POOL; i++) {
      if (this.life[i]! <= 0) continue
      const s = this.sprites[i]!
      this.vy[i]! += GRAVITY * dt
      s.x += this.vx[i]! * dt
      s.y += this.vy[i]! * dt
      s.rotation += this.vr[i]! * dt
      this.life[i]! -= dt
      s.alpha = Math.min(1, this.life[i]! * 2)
      if (this.life[i]! <= 0 || s.y > DESIGN_H + 60) {
        this.life[i] = 0
        s.visible = false
      }
    }

    if (this.bannerT >= 0) {
      this.bannerT += dt
      const t = this.bannerT
      // pop in with a small elastic overshoot, wobble, fade out at the end
      const pop = t < 0.35 ? 1 - Math.cos((t / 0.35) * Math.PI * 1.5) * Math.exp(-t * 6) : 1
      this.banner.scale.set(Math.max(0.01, pop * (1 + 0.04 * Math.sin(t * 8))))
      this.banner.rotation = 0.04 * Math.sin(t * 5)
      this.banner.alpha = t > BANNER_TIME - 0.4 ? Math.max(0, (BANNER_TIME - t) / 0.4) : 1
      if (t >= BANNER_TIME) {
        this.bannerT = -1
        this.banner.visible = false
      }
    }
  }

  private spawn(): void {
    const i = this.cursor
    this.cursor = (this.cursor + 1) % POOL
    const s = this.sprites[i]!
    s.visible = true
    s.alpha = 1
    s.x = DESIGN_W / 2 + (Math.random() - 0.5) * 300
    s.y = DESIGN_H * 0.62
    s.scale.set(0.6 + Math.random() * 0.6)
    s.rotation = Math.random() * Math.PI
    this.vx[i] = (Math.random() - 0.5) * 900
    this.vy[i] = -650 - Math.random() * 550
    this.vr[i] = (Math.random() - 0.5) * 10
    this.life[i] = 1.6 + Math.random() * 0.8
  }
}
