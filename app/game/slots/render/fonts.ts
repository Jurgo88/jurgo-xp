/**
 * Loads the self-hosted Bungee font (OFL, public/fonts/bungee) the first time
 * the game opens, so the rest of the site never downloads it.
 */
let loading: Promise<void> | null = null

export const DISPLAY_FONT = 'Bungee'

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'

export function loadDisplayFont(): Promise<void> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') return Promise.resolve()
  loading ??= (async () => {
    try {
      // two subsets, like Google Fonts: Latin + Latin Extended (Slovak š, ľ, č…)
      const faces = [
        new FontFace(DISPLAY_FONT, 'url(/fonts/bungee/bungee-latin.woff2) format("woff2")', { display: 'swap', unicodeRange: LATIN }),
        new FontFace(DISPLAY_FONT, 'url(/fonts/bungee/bungee-latin-ext.woff2) format("woff2")', { display: 'swap', unicodeRange: LATIN_EXT }),
      ]
      for (const f of await Promise.all(faces.map(f => f.load()))) document.fonts.add(f)
    } catch {
      // fall back to the system font stack; the game still works
    }
  })()
  return loading
}
