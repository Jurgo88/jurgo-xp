// Plain list (no Vue/Nuxt imports) so nuxt.config.ts can use it for prerendering.
export const appIds = [
  'frontend',
  'fullstack',
  'analyst',
  'ai-engineer',
  'about',
  'projects',
  'project',
  'blog',
  'wordpad',
  'music',
  'spotify',
  'floorball',
  'sport',
  'contact',
  'assistant',
  'paint',
  'recycle-bin',
  'games',
  'minesweeper',
  'solitaire',
  'slots',
  'gta-setup',
] as const

export type AppId = (typeof appIds)[number]

export const isAppId = (v: unknown): v is AppId =>
  typeof v === 'string' && (appIds as readonly string[]).includes(v)
