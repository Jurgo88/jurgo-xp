import { Container, Graphics, Rectangle, Text, Texture, type Renderer } from 'pixi.js'
import { SYMBOLS, type SymbolId } from '../symbols'
import { DISPLAY_FONT } from './fonts'

/** Symbols are drawn once into a 128 × 128 box, then baked into one atlas texture. */
const S = 128
const SLOT = S + 8

export interface SlotsAtlas {
  /** sharp symbol textures */
  symbols: Record<SymbolId, Texture>
  /** vertically smeared copies, used while the reels spin (cheap motion blur) */
  blurred: Record<SymbolId, Texture>
  coin: Texture
  sparkle: Texture
  bulb: Texture
  /** destroys the shared atlas source */
  destroy(): void
}

const font = (size: number) => ({ fontFamily: [DISPLAY_FONT, 'Arial Black', 'Impact', 'sans-serif'], fontSize: size })

function drawCherry(): Container {
  const g = new Graphics()
  g.moveTo(48, 86).bezierCurveTo(52, 60, 66, 38, 82, 24).stroke({ width: 5, color: 0x2e7d32, cap: 'round' })
  g.moveTo(88, 84).bezierCurveTo(86, 62, 83, 42, 82, 24).stroke({ width: 5, color: 0x2e7d32, cap: 'round' })
  g.moveTo(82, 24).bezierCurveTo(94, 8, 114, 12, 120, 26).bezierCurveTo(106, 36, 92, 34, 82, 24).fill(0x43a047).stroke({ width: 2, color: 0x1b5e20 })
  for (const [x, y] of [[44, 92], [88, 90]] as const) {
    g.circle(x, y, 23).fill(0xc8102e).stroke({ width: 3, color: 0x6d0011 })
    g.circle(x - 8, y - 8, 6).fill({ color: 0xffffff, alpha: 0.7 })
  }
  return g
}

function drawLemon(): Container {
  const g = new Graphics()
  g.circle(16, 66, 7).fill(0xffd93b).stroke({ width: 3, color: 0xc99a00 })
  g.circle(112, 62, 7).fill(0xffd93b).stroke({ width: 3, color: 0xc99a00 })
  g.ellipse(64, 64, 46, 34).fill(0xffd93b).stroke({ width: 4, color: 0xc99a00 })
  g.ellipse(50, 50, 18, 8).fill({ color: 0xffffff, alpha: 0.55 })
  g.moveTo(70, 34).bezierCurveTo(78, 22, 92, 20, 98, 26).bezierCurveTo(90, 34, 80, 36, 70, 34).fill(0x43a047)
  return g
}

function drawBell(): Container {
  const g = new Graphics()
  g.circle(64, 14, 7).fill(0xd99a1e).stroke({ width: 3, color: 0x8a5a00 })
  g.moveTo(64, 18)
    .bezierCurveTo(36, 18, 32, 42, 30, 64)
    .bezierCurveTo(28, 84, 20, 92, 14, 98)
    .lineTo(114, 98)
    .bezierCurveTo(108, 92, 100, 84, 98, 64)
    .bezierCurveTo(96, 42, 92, 18, 64, 18)
    .closePath()
    .fill(0xf2b92c)
    .stroke({ width: 4, color: 0x8a5a00, join: 'round' })
  g.circle(64, 110, 10).fill(0xb37400).stroke({ width: 3, color: 0x6b4500 })
  g.roundRect(10, 94, 108, 14, 7).fill(0xd99a1e).stroke({ width: 3, color: 0x8a5a00 })
  g.moveTo(46, 34).bezierCurveTo(40, 48, 40, 64, 37, 84).stroke({ width: 7, color: 0xfff3c4, alpha: 0.75, cap: 'round' })
  return g
}

function drawBar(): Container {
  const c = new Container()
  const g = new Graphics()
  g.roundRect(8, 34, 112, 60, 12).fill(0x151515).stroke({ width: 5, color: 0xd9a62e })
  g.rect(18, 42, 92, 4).fill(0xd9a62e)
  g.rect(18, 82, 92, 4).fill(0xd9a62e)
  const t = new Text({ text: 'BAR', style: { ...font(34), fill: 0xffffff, letterSpacing: 2 } })
  t.anchor.set(0.5)
  t.position.set(64, 65)
  c.addChild(g, t)
  return c
}

function drawSeven(): Container {
  const t = new Text({
    text: '7',
    style: {
      ...font(112),
      fill: 0xe0182d,
      stroke: { color: 0xf6c445, width: 8, join: 'round' },
      dropShadow: { color: 0x5a0008, distance: 4, angle: Math.PI / 3, blur: 0, alpha: 1 },
    },
  })
  t.anchor.set(0.5)
  t.position.set(64, 66)
  const c = new Container()
  c.addChild(t)
  return c
}

function drawStar(): Container {
  const c = new Container()
  const g = new Graphics()
  g.star(64, 56, 5, 52, 23, 0).fill(0xf6c445).stroke({ width: 5, color: 0xc9661a, join: 'round' })
  g.star(64, 56, 5, 26, 11, 0).fill(0xfff0a8)
  const t = new Text({ text: 'WILD', style: { ...font(20), fill: 0x7a0f12, letterSpacing: 1 } })
  t.anchor.set(0.5)
  t.position.set(64, 114)
  c.addChild(g, t)
  return c
}

function drawDiamond(): Container {
  const g = new Graphics()
  g.poly([34, 28, 94, 28, 118, 54, 10, 54]).fill(0x8eecff).stroke({ width: 4, color: 0x0b6e8e, join: 'round' })
  g.poly([10, 54, 118, 54, 64, 118]).fill(0x22b5e0).stroke({ width: 4, color: 0x0b6e8e, join: 'round' })
  g.moveTo(34, 28).lineTo(46, 54).lineTo(64, 118)
    .moveTo(94, 28).lineTo(82, 54).lineTo(64, 118)
    .moveTo(64, 28).lineTo(46, 54)
    .moveTo(64, 28).lineTo(82, 54)
    .stroke({ width: 2, color: 0xffffff, alpha: 0.65 })
  g.star(104, 20, 4, 10, 3, 0).fill(0xffffff)
  return g
}

const DRAW: Record<SymbolId, () => Container> = {
  cherry: drawCherry,
  lemon: drawLemon,
  bell: drawBell,
  bar: drawBar,
  seven: drawSeven,
  star: drawStar,
  diamond: drawDiamond,
}

function drawCoin(): Container {
  const g = new Graphics()
  g.circle(24, 24, 22).fill(0xe8b92f).stroke({ width: 3, color: 0x9a6a00 })
  g.circle(24, 24, 15).stroke({ width: 2, color: 0xfff0a8 })
  g.star(24, 24, 5, 10, 4.5, 0).fill(0xfff0a8)
  return g
}

function drawSparkle(): Container {
  const g = new Graphics()
  g.star(24, 24, 4, 22, 5, 0).fill(0xffffff)
  g.circle(24, 24, 5).fill(0xfff6c8)
  return g
}

function drawBulb(): Container {
  const g = new Graphics()
  g.circle(16, 16, 15).fill({ color: 0xffffff, alpha: 0.25 })
  g.circle(16, 16, 10).fill(0xffffff)
  g.circle(13, 13, 3).fill({ color: 0xffffff, alpha: 1 })
  return g
}

/** Draws every symbol, a blurred copy of each and the particle sprites into one texture. */
export function buildAtlas(renderer: Renderer, resolution: number): SlotsAtlas {
  const root = new Container()
  const frames: Record<string, Rectangle> = {}

  SYMBOLS.forEach((id, i) => {
    const x = i * SLOT
    const sharp = DRAW[id]()
    sharp.position.set(x, 0)
    root.addChild(sharp)
    frames[id] = new Rectangle(x, 0, S, S)

    // motion blur: a few squashed, faded copies stacked vertically
    const blur = new Container()
    for (const dy of [-14, -7, 0, 7, 14]) {
      const copy = DRAW[id]()
      copy.alpha = dy === 0 ? 0.5 : 0.28
      copy.scale.set(1, 0.8)
      copy.position.set(0, S * 0.1 + dy)
      blur.addChild(copy)
    }
    blur.position.set(x, SLOT)
    root.addChild(blur)
    frames[`${id}-blur`] = new Rectangle(x, SLOT, S, S)
  })

  const extras: [string, () => Container, number][] = [['coin', drawCoin, 48], ['sparkle', drawSparkle, 48], ['bulb', drawBulb, 32]]
  extras.forEach(([name, draw, size], i) => {
    const c = draw()
    c.position.set(i * 56, SLOT * 2)
    root.addChild(c)
    frames[name] = new Rectangle(i * 56, SLOT * 2, size, size)
  })

  const atlas = renderer.generateTexture({
    target: root,
    resolution,
    antialias: true,
    frame: new Rectangle(0, 0, SYMBOLS.length * SLOT, SLOT * 2 + 56),
  })
  root.destroy({ children: true })

  const sub = (name: string) => new Texture({ source: atlas.source, frame: frames[name]! })
  const symbols = Object.fromEntries(SYMBOLS.map(id => [id, sub(id)])) as Record<SymbolId, Texture>
  const blurred = Object.fromEntries(SYMBOLS.map(id => [id, sub(`${id}-blur`)])) as Record<SymbolId, Texture>
  const coin = sub('coin')
  const sparkle = sub('sparkle')
  const bulb = sub('bulb')

  return {
    symbols,
    blurred,
    coin,
    sparkle,
    bulb,
    destroy() {
      for (const t of [...Object.values(symbols), ...Object.values(blurred), coin, sparkle, bulb]) t.destroy(false)
      atlas.destroy(true)
    },
  }
}
