import { Container, Graphics, Sprite, Text } from 'pixi.js'
import type { SlotsAtlas } from './atlas'
import { DISPLAY_FONT } from './fonts'
import { COLORS, MARQUEE } from './layout'

const NORMAL_INTERVAL = 0.45 // s between bulb flips
const EXCITED_INTERVAL = 0.11

/** "Lucky Reels" sign with a ring of chasing bulbs. */
export class Marquee {
  readonly view = new Container()
  private readonly bulbs: Sprite[] = []
  private readonly title: Text
  private timer = 0
  private phase = 0
  private interval = NORMAL_INTERVAL
  private glowT = 0

  constructor(atlas: SlotsAtlas) {
    const { x, y, w, h, r } = MARQUEE
    const bg = new Graphics()
      .roundRect(x, y, w, h, r).fill(0x3d0507).stroke({ width: 5, color: COLORS.gold })
      .roundRect(x + 26, y + 24, w - 52, h - 48, 12).fill(0x220203).stroke({ width: 2, color: 0x8a5a14 })
    this.view.addChild(bg)

    this.title = new Text({
      text: 'Lucky Reels',
      style: {
        fontFamily: [DISPLAY_FONT, 'Arial Black', 'Impact', 'sans-serif'],
        fontSize: 54,
        fill: COLORS.marqueeText,
        stroke: { color: 0x5a0a0c, width: 6, join: 'round' },
        dropShadow: { color: 0xff8a00, blur: 12, distance: 0, alpha: 0.7 },
        letterSpacing: 2,
      },
    })
    this.title.anchor.set(0.5)
    this.title.position.set(x + w / 2, y + h / 2 + 2)
    this.view.addChild(this.title)

    // bulbs along the frame: top and bottom rows, plus the two short sides
    const inset = 13
    const pts: [number, number][] = []
    const cols = 22
    for (let i = 0; i < cols; i++) pts.push([x + inset + 8 + (i * (w - 2 * inset - 16)) / (cols - 1), y + inset])
    for (let i = 1; i < 3; i++) pts.push([x + w - inset, y + inset + (i * (h - 2 * inset)) / 3])
    for (let i = cols - 1; i >= 0; i--) pts.push([x + inset + 8 + (i * (w - 2 * inset - 16)) / (cols - 1), y + h - inset])
    for (let i = 2; i >= 1; i--) pts.push([x + inset, y + inset + (i * (h - 2 * inset)) / 3])

    for (const [bx, by] of pts) {
      const b = new Sprite(atlas.bulb)
      b.anchor.set(0.5)
      b.scale.set(0.62)
      b.position.set(bx, by)
      this.view.addChild(b)
      this.bulbs.push(b)
    }
    this.paint()
  }

  /** Faster chase while a win is being shown. */
  setExcited(on: boolean): void {
    this.interval = on ? EXCITED_INTERVAL : NORMAL_INTERVAL
  }

  update(dt: number): void {
    this.timer += dt
    if (this.timer >= this.interval) {
      this.timer = 0
      this.phase = (this.phase + 1) % 2
      this.paint()
    }
    this.glowT += dt
    this.title.alpha = 0.92 + 0.08 * Math.sin(this.glowT * 3)
  }

  private paint(): void {
    for (let i = 0; i < this.bulbs.length; i++) {
      const on = (i + this.phase) % 2 === 0
      const b = this.bulbs[i]!
      b.tint = on ? COLORS.bulbA : COLORS.bulbB
      b.alpha = on ? 1 : 0.55
    }
  }
}
