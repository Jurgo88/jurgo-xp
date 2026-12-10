<script setup lang="ts">
import {
  AUTO_SPINS, MAX_BET, MIN_BET, STORAGE_KEY, betDown, betUp, canSpin, deserialize, initialState,
  isBroke, maxBet, randomSeed, refill, serialize, shouldStopAuto, spin, spinFromSeed, type SlotsState, type SpinResult,
} from '~/game/slots'
import { COUNT_MULTIPLIER, FREE_SPINS_AWARD, LINE_COUNT, PAYLINES, PAYTABLE, SCATTER, type SymbolId } from '~/game/slots'
import type { SlotsAudio, SlotsRenderer, WinStep } from '~/game/slots/render'
import { LINE_COLORS } from '~/game/slots/render/layout'
import { useWindowsStore } from '~/stores/windows'

// Lucky Reels: the rules are pure functions in app/game/slots, the reels are
// drawn by PixiJS (app/game/slots/render), and the controls are plain HTML
// buttons on top so they work with keyboard and screen readers. PixiJS is
// imported only here, on mount, so it never weighs on the first page load.

const MUTE_KEY = 'jurgoxp:slots-muted'

const { l } = useL10n()
const { $track } = useNuxtApp()
const store = useWindowsStore()
const status = useState<string>('status-slots', () => '')

const stage = ref<HTMLElement | null>(null)
const loading = ref(true)
const ready = ref(false)
const failed = ref(false)

// SSR and the first client render use the initial state; saved credits load after mount
const game = ref<SlotsState>(initialState())
const shownCredits = ref(game.value.credits)
const shownWin = ref(0)
const busy = ref(false)
const autoLeft = ref(0)
const muted = ref(true)
const message = ref('')
const lastResult = ref<SpinResult | null>(null)
const winStep = ref<WinStep | null>(null)
const showPaytable = ref(false)
const symbolImgs = ref<Partial<Record<SymbolId, string>>>({})
const closeBtn = ref<HTMLButtonElement | null>(null)

let renderer: SlotsRenderer | null = null
let audio: SlotsAudio | null = null
let alive = true
let nextTimer: ReturnType<typeof setTimeout> | undefined
let countRaf = 0

const broke = computed(() => isBroke(game.value) && !busy.value)
const freeSpins = computed(() => game.value.freeSpins)
const spinLabel = computed(() => (busy.value ? l({ en: 'Stop', sk: 'Stop' }) : l({ en: 'Spin', sk: 'Spin' })))

const symbolNames: Record<string, { en: string; sk: string }> = {
  cherry: { en: 'cherry', sk: 'čerešne' },
  lemon: { en: 'lemon', sk: 'citrón' },
  bell: { en: 'bell', sk: 'zvonček' },
  bar: { en: 'BAR', sk: 'BAR' },
  seven: { en: 'seven', sk: 'sedmička' },
  star: { en: 'star (wild)', sk: 'hviezda (wild)' },
  diamond: { en: 'diamond (scatter)', sk: 'diamant (scatter)' },
}
const nameOf = (id: SymbolId) => l(symbolNames[id]!).replace(/ \(.*\)$/, '')

/** Caption under the reels for the highlighted win. */
const winCaption = computed(() => {
  const s = winStep.value
  if (!s) return ''
  if (s.kind === 'all') return l({ en: `Total win ${fmt(s.total)}`, sk: `Spolu výhra ${fmt(s.total)}` })
  if (s.kind === 'line') {
    const w = s.win
    return l({
      en: `Line ${w.line + 1}: ${w.count}× ${nameOf(w.symbol)} = ${fmt(w.amount)}`,
      sk: `Línia ${w.line + 1}: ${w.count}× ${nameOf(w.symbol)} = ${fmt(w.amount)}`,
    })
  }
  return l({
    en: `${s.win.count}× diamond = ${fmt(s.win.amount)} + ${s.freeSpins} free spins`,
    sk: `${s.win.count}× diamant = ${fmt(s.win.amount)} + ${s.freeSpins} free spinov`,
  })
})

// ---- paytable ----
const lineBet = computed(() => game.value.bet / LINE_COUNT)
const payRows = computed(() =>
  (Object.entries(PAYTABLE) as [SymbolId, number][])
    .filter(([id]) => id !== SCATTER)
    .sort((a, b) => b[1] - a[1])
    .map(([id, base]) => ({ id, name: l(symbolNames[id]!), pays: [3, 4, 5].map(n => base * COUNT_MULTIPLIER[n]! * lineBet.value) })),
)
const scatterPays = computed(() => [3, 4, 5].map(n => PAYTABLE[SCATTER] * COUNT_MULTIPLIER[n]! * game.value.bet))
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`

async function openPaytable() {
  showPaytable.value = true
  await nextTick()
  closeBtn.value?.focus()
  if (renderer && !Object.keys(symbolImgs.value).length) {
    try { symbolImgs.value = await renderer.symbolImages() } catch (err) { console.warn('[slots] paytable images', err) }
  }
}

/** Screen-reader description of the middle row after a spin. */
const reelsLabel = computed(() => {
  const r = lastResult.value
  if (!r) return l({ en: 'Five reels, three rows', sk: 'Päť valcov, tri riadky' })
  const mid = r.grid.map(col => l(symbolNames[col[1]!]!)).join(', ')
  return l({ en: `Middle row: ${mid}`, sk: `Stredný riadok: ${mid}` })
})

const fmt = (n: number) => Math.round(n).toLocaleString('sk-SK')

function save() {
  try { localStorage.setItem(STORAGE_KEY, serialize(game.value)) } catch { /* private mode */ }
}

function setStatus() {
  const g = game.value
  status.value = l({
    en: `Credits ${fmt(g.credits)} · bet ${g.bet}${g.freeSpins ? ` · ${g.freeSpins} free spins` : ''}`,
    sk: `Kredity ${fmt(g.credits)} · stávka ${g.bet}${g.freeSpins ? ` · ${g.freeSpins} free spinov` : ''}`,
  })
}

watch(game, () => { save(); setStatus() }, { deep: true })

/** Animated count-up of the win (and credits) display. */
function countUp(from: number, to: number, creditsFrom: number, ms: number) {
  cancelAnimationFrame(countRaf)
  const start = performance.now()
  const step = (now: number) => {
    const u = Math.min(1, (now - start) / ms)
    const e = 1 - Math.pow(1 - u, 3)
    shownWin.value = from + (to - from) * e
    shownCredits.value = creditsFrom + (to - from) * e
    if (u < 1 && alive) countRaf = requestAnimationFrame(step)
  }
  countRaf = requestAnimationFrame(step)
}

function changeBet(fn: (s: SlotsState) => SlotsState) {
  if (busy.value || freeSpins.value) return
  game.value = fn(game.value)
}

async function doSpin(fromAuto = false) {
  if (!renderer) return
  if (busy.value) { renderer.slam(); return }
  if (!fromAuto) autoLeft.value = 0
  if (!canSpin(game.value)) {
    message.value = l({ en: 'Not enough credits – lower the bet.', sk: 'Málo kreditov – zníž stávku.' })
    return
  }

  const before = game.value
  const { state, result } = spin(before, randomSeed())
  game.value = state // saved right away, so closing the window mid-spin changes nothing
  lastResult.value = result
  busy.value = true
  cancelAnimationFrame(countRaf)
  shownWin.value = 0
  shownCredits.value = before.credits - result.cost
  message.value = result.wasFreeSpin
    ? l({ en: `Free spin – ${state.freeSpins} left`, sk: `Free spin – zostáva ${state.freeSpins}` })
    : l({ en: 'Good luck!', sk: 'Veľa šťastia!' })
  audio?.spinStart()

  await renderer.spin(result.stops)
  if (!alive) return
  busy.value = false

  const ev = result.evaluation
  if (ev.total > 0) {
    renderer.showWins(ev, result.bigWin)
    if (result.bigWin) audio?.bigWin()
    else audio?.win()
    countUp(0, ev.total, shownCredits.value, result.bigWin ? 2400 : Math.min(1400, 400 + ev.lines.length * 200))
    const lines = ev.lines.length
    message.value = result.bigWin
      ? l({ en: `BIG WIN! ${fmt(ev.total)} credits`, sk: `BIG WIN! ${fmt(ev.total)} kreditov` })
      : ev.total < before.bet && !result.wasFreeSpin
        ? l({ en: `Returned ${fmt(ev.total)} of your ${before.bet} bet`, sk: `Vrátené ${fmt(ev.total)} z ${before.bet} stávky` })
        : l({
          en: `You win ${fmt(ev.total)}${lines ? ` on ${lines} line${lines > 1 ? 's' : ''}` : ''}`,
          sk: `Výhra ${fmt(ev.total)}${lines ? ` na ${lines} ${lines === 1 ? 'línii' : 'líniách'}` : ''}`,
        })
    if (result.bigWin) $track?.('game_won', { game: 'slots', amount: ev.total, bet: before.bet })
  } else {
    shownCredits.value = state.credits
    message.value = isBroke(state)
      ? l({ en: 'Out of credits.', sk: 'Kredity sa minuli.' })
      : l({ en: 'No luck this time.', sk: 'Tentoraz nič.' })
  }
  if (ev.freeSpins) {
    message.value = l({ en: `${ev.freeSpins} FREE SPINS!`, sk: `${ev.freeSpins} FREE SPINOV!` })
    $track?.('slots_free_spins', { bet: before.bet })
  }

  // keep going: free spins play by themselves, auto-spin counts down
  if (autoLeft.value > 0) {
    autoLeft.value = shouldStopAuto(state, result) ? 0 : autoLeft.value - 1
  }
  if (state.freeSpins > 0 || autoLeft.value > 0) {
    nextTimer = setTimeout(() => { if (alive) void doSpin(true) }, ev.total > 0 ? (result.bigWin ? 3000 : 1500) : 650)
  }
}

function toggleAuto() {
  if (autoLeft.value > 0) { autoLeft.value = 0; return }
  if (!canSpin(game.value)) return
  autoLeft.value = AUTO_SPINS
  if (!busy.value) void doSpin(true)
}

function doRefill() {
  game.value = refill(game.value)
  shownCredits.value = game.value.credits
  shownWin.value = 0
  message.value = l({ en: '1,000 fresh credits. Play money only.', sk: '1 000 nových kreditov. Len virtuálne.' })
}

function toggleMute() {
  muted.value = !muted.value
  try { localStorage.setItem(MUTE_KEY, muted.value ? '1' : '0') } catch { /* ignore */ }
  audio?.setMuted(muted.value)
}

/** Space spins while this window is the active one (buttons keep their own Space). */
function onKey(e: KeyboardEvent) {
  if (e.code !== 'Space' || e.repeat || store.active !== 'slots') return
  const t = e.target as HTMLElement | null
  if (t?.closest('button, input, textarea, select, a, [contenteditable]')) return
  e.preventDefault()
  void doSpin()
}

onMounted(async () => {
  document.addEventListener('keydown', onKey)
  try { game.value = deserialize(localStorage.getItem(STORAGE_KEY)) } catch { /* ignore */ }
  try { muted.value = localStorage.getItem(MUTE_KEY) !== '0' } catch { /* ignore */ }
  shownCredits.value = game.value.credits
  setStatus()
  message.value = game.value.freeSpins
    ? l({ en: `${game.value.freeSpins} free spins waiting – press Spin`, sk: `Čaká ${game.value.freeSpins} free spinov – stlač Spin` })
    : l({ en: 'Press Spin (or Space)', sk: 'Stlač Spin (alebo medzerník)' })

  try {
    const mod = await import('~/game/slots/render')
    if (!alive || !stage.value) return
    audio = new mod.SlotsAudio()
    audio.setMuted(muted.value)
    // start from a random, but valid, reel position
    const { stops } = spinFromSeed(randomSeed(), game.value.bet)
    const r = await mod.SlotsRenderer.create(stage.value, stops, { onReelStop: i => audio?.reelStop(i), onWinStep: s => { winStep.value = s } })
    if (!alive) { r.destroy(); return }
    renderer = r
    ready.value = true
  } catch (err) {
    console.error('[slots] renderer failed', err)
    failed.value = true
  } finally {
    loading.value = false
  }
})

watch(() => store.get('slots')?.minimized, min => renderer?.setPaused(!!min))

onBeforeUnmount(() => {
  alive = false
  document.removeEventListener('keydown', onKey)
  clearTimeout(nextTimer)
  cancelAnimationFrame(countRaf)
  renderer?.destroy()
  renderer = null
  audio?.destroy()
  audio = null
})
</script>

<template>
  <div class="slots">
    <div class="cabinet">
      <div ref="stage" class="stage" role="img" :aria-label="reelsLabel">
        <p v-if="loading" class="overlay">{{ l({ en: 'Warming up the reels…', sk: 'Rozohrievam valce…' }) }}</p>
        <p v-else-if="failed" class="overlay">
          {{ l({ en: 'This browser can’t run WebGL, so the reels can’t be drawn.', sk: 'Tento prehliadač nepodporuje WebGL, valce sa nedajú vykresliť.' }) }}
        </p>
        <p v-if="winCaption" class="caption" aria-live="polite">{{ winCaption }}</p>
      </div>

      <div class="panel">
        <div class="displays">
          <div class="display">
            <span class="cap">{{ l({ en: 'Credits', sk: 'Kredity' }) }}</span>
            <output class="num" aria-live="off">{{ fmt(shownCredits) }}</output>
          </div>
          <div class="display">
            <span class="cap">{{ l({ en: 'Bet', sk: 'Stávka' }) }}</span>
            <output class="num">{{ game.bet }}</output>
          </div>
          <div class="display win">
            <span class="cap">{{ l({ en: 'Win', sk: 'Výhra' }) }}</span>
            <output class="num">{{ fmt(shownWin) }}</output>
          </div>
        </div>

        <div class="controls">
          <div class="bets">
            <button type="button" class="gold" :disabled="busy || game.bet <= MIN_BET || freeSpins > 0" :aria-label="l({ en: 'Lower bet', sk: 'Znížiť stávku' })" @click="changeBet(betDown)">Bet −</button>
            <button type="button" class="gold" :disabled="busy || game.bet >= MAX_BET || freeSpins > 0" :aria-label="l({ en: 'Raise bet', sk: 'Zvýšiť stávku' })" @click="changeBet(betUp)">Bet +</button>
            <button type="button" class="gold" :disabled="busy || freeSpins > 0" :aria-label="l({ en: 'Maximum bet', sk: 'Maximálna stávka' })" @click="changeBet(maxBet)">Max bet</button>
          </div>

          <p class="msg" role="status" aria-live="polite">
            <span v-if="freeSpins" class="free">{{ l({ en: 'Free spins', sk: 'Free spiny' }) }}: {{ freeSpins }}</span>
            {{ message }}
          </p>

          <div class="right">
            <button
              type="button" class="gold small" :class="{ on: autoLeft > 0 }" :aria-pressed="autoLeft > 0"
              :disabled="!ready || (!autoLeft && !canSpin(game))"
              :aria-label="l({ en: `Auto-spin ${AUTO_SPINS} times`, sk: `Automaticky ${AUTO_SPINS} spinov` })"
              @click="toggleAuto"
            >
              Auto{{ autoLeft ? ` ${autoLeft}` : '' }}
            </button>
            <button
              type="button" class="gold small info" :aria-label="l({ en: 'Paytable and rules', sk: 'Výplatná tabuľka a pravidlá' })"
              :aria-expanded="showPaytable" @click="openPaytable"
            >
              i
            </button>
            <button
              type="button" class="gold small mute" :aria-pressed="!muted"
              :aria-label="muted ? l({ en: 'Turn sound on', sk: 'Zapnúť zvuk' }) : l({ en: 'Mute', sk: 'Stlmiť' })"
              @click="toggleMute"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
                <path v-if="muted" d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2" />
                <path v-else d="M16 8c1.5 1.2 1.5 6.8 0 8M19 5c3 2.5 3 11.5 0 14" stroke="currentColor" stroke-width="2" fill="none" />
              </svg>
            </button>
            <button v-if="broke" type="button" class="spin refill" @click="doRefill">
              {{ l({ en: 'Refill credits', sk: 'Doplniť kredity' }) }}
            </button>
            <button
              v-else type="button" class="spin" :disabled="!ready || (!busy && !canSpin(game))"
              :aria-label="busy ? l({ en: 'Stop reels', sk: 'Zastaviť valce' }) : l({ en: 'Spin the reels', sk: 'Roztočiť valce' })"
              @click="doSpin()"
            >
              {{ spinLabel }}
            </button>
          </div>
        </div>
        <div
          v-if="showPaytable" class="paytable" role="dialog" aria-modal="true"
          :aria-label="l({ en: 'Paytable', sk: 'Výplatná tabuľka' })"
          @keydown.esc.stop.prevent="showPaytable = false"
        >
          <div class="pt-head">
            <h3>{{ l({ en: 'Paytable', sk: 'Výplatná tabuľka' }) }}</h3>
            <button ref="closeBtn" type="button" class="gold small" :aria-label="l({ en: 'Close paytable', sk: 'Zavrieť tabuľku' })" @click="showPaytable = false">✕</button>
          </div>
          <p class="pt-lead">
            {{ l({
              en: `Your bet ${game.bet} is split over ${LINE_COUNT} lines = ${lineBet} per line. Amounts below are in credits for your current bet.`,
              sk: `Tvoja stávka ${game.bet} sa delí na ${LINE_COUNT} línií = ${lineBet} na líniu. Sumy nižšie sú v kreditoch pre aktuálnu stávku.`,
            }) }}
          </p>
          <table class="pt-table">
            <thead><tr><th /><th>3×</th><th>4×</th><th>5×</th></tr></thead>
            <tbody>
              <tr v-for="r in payRows" :key="r.id">
                <th scope="row"><img v-if="symbolImgs[r.id]" :src="symbolImgs[r.id]" alt=""><span>{{ r.name }}</span></th>
                <td v-for="(p, i) in r.pays" :key="i">{{ fmt(p) }}</td>
              </tr>
              <tr class="scatter">
                <th scope="row"><img v-if="symbolImgs.diamond" :src="symbolImgs.diamond" alt=""><span>{{ l(symbolNames.diamond!) }}</span></th>
                <td v-for="(p, i) in scatterPays" :key="i">{{ fmt(p) }}</td>
              </tr>
            </tbody>
          </table>
          <ul class="pt-rules">
            <li>{{ l({ en: 'Line wins need 3, 4 or 5 matching symbols in a row, starting from the leftmost reel, along one of the 10 lines.', sk: 'Výhra na línii = 3, 4 alebo 5 rovnakých symbolov za sebou od ľavého valca po jednej z 10 línií.' }) }}</li>
            <li>{{ l({ en: 'The star is WILD: it stands in for any symbol except the diamond.', sk: 'Hviezda je WILD: nahradí akýkoľvek symbol okrem diamantu.' }) }}</li>
            <li>{{ l({ en: `3 or more diamonds anywhere pay × your whole bet and give ${FREE_SPINS_AWARD} free spins at the same bet.`, sk: `3 a viac diamantov kdekoľvek platí × celá stávka a dá ${FREE_SPINS_AWARD} free spinov s rovnakou stávkou.` }) }}</li>
            <li>{{ l({ en: 'Each line pays only its best win; wins on different lines add up.', sk: 'Každá línia platí len svoju najvyššiu výhru; výhry na rôznych líniách sa sčítajú.' }) }}</li>
            <li>{{ l({ en: 'A win of 10× your bet or more is a BIG WIN. Return to player is about 94 %.', sk: 'Výhra 10× stávka a viac je BIG WIN. Návratnosť (RTP) je približne 94 %.' }) }}</li>
          </ul>
          <h4>{{ l({ en: 'The 10 lines', sk: '10 výherných línií' }) }}</h4>
          <div class="pt-lines">
            <figure v-for="(line, i) in PAYLINES" :key="i" class="pt-line">
              <div class="mini" :style="{ '--c': hex(LINE_COLORS[i]!) }">
                <template v-for="row in 3" :key="row">
                  <span v-for="(r, reel) in line" :key="reel" :class="{ on: r === row - 1 }" />
                </template>
              </div>
              <figcaption>{{ i + 1 }}</figcaption>
            </figure>
          </div>
        </div>
        <p class="note">{{ l({ en: 'Play money only. No real bets, no purchases.', sk: 'Iba virtuálne kredity. Žiadne skutočné peniaze ani nákupy.' }) }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.slots {
  height: 100%; min-height: 360px; background: #170707; padding: 8px; box-sizing: border-box;
  display: flex; user-select: none; -webkit-user-select: none;
  font-family: Bungee, 'Arial Black', Impact, sans-serif;
}
.cabinet {
  flex: 1; display: flex; flex-direction: column; min-width: 0;
  background: radial-gradient(ellipse at 50% 0%, #9a1a1e, #7a0f12 55%, #5a0a0c);
  border: 4px solid #d9a62e; border-radius: 18px;
  box-shadow: inset 0 0 0 2px #5a3a08, inset 0 0 24px rgba(0, 0, 0, .5), 0 0 0 2px #3a0506;
  overflow: hidden;
}
.stage { position: relative; flex: 1; min-height: 180px; touch-action: manipulation; }
.overlay {
  position: absolute; inset: 0; margin: 0; display: grid; place-items: center; text-align: center; padding: 16px;
  color: #f6c445; font-size: 16px;
}
.panel { padding: 6px 12px 8px; background: linear-gradient(#5a0a0c, #3d0507); border-top: 3px solid #d9a62e; }
.displays { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.display {
  background: #050505; border: 2px solid #d9a62e; border-radius: 6px; padding: 2px 8px 4px;
  display: flex; flex-direction: column; align-items: center; box-shadow: inset 0 0 10px rgba(255, 176, 0, .15);
}
.cap { font-size: 10px; color: #d9a62e; letter-spacing: 1px; text-transform: uppercase; }
.num { font: bold 24px/1.1 'Courier New', ui-monospace, monospace; color: #ffb000; text-shadow: 0 0 6px rgba(255, 176, 0, .6); font-variant-numeric: tabular-nums; }
.display.win .num { color: #4cff7a; text-shadow: 0 0 6px rgba(76, 255, 122, .6); }

.controls { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
.bets, .right { display: flex; gap: 6px; align-items: center; }
.right { margin-left: auto; }
.msg { flex: 1; margin: 0; min-width: 0; text-align: center; color: #fff4d6; font-size: 13px; line-height: 1.25; }
.free { display: inline-block; background: #4cff7a; color: #0b3014; border-radius: 4px; padding: 0 6px; margin-right: 4px; }

button { font-family: inherit; cursor: pointer; min-height: 0; min-width: 0; box-shadow: none; }
button:disabled { cursor: default; opacity: .5; }
.gold {
  padding: 6px 10px; font-size: 13px; color: #3a2400; border-radius: 8px;
  background: linear-gradient(#ffe08a, #e8b13a 55%, #b8801c); border: 2px solid #7a4e08;
  box-shadow: inset 0 1px 0 #fff6cf, 0 2px 0 #3a0506;
}
.gold:not(:disabled):active { transform: translateY(1px); box-shadow: inset 0 1px 0 #fff6cf; }
.gold.small { padding: 6px 8px; }
.gold.on { background: linear-gradient(#b8ffcb, #4cff7a 55%, #1f9c43); }
.mute { display: grid; place-items: center; }
.spin {
  width: 76px; height: 76px; border-radius: 50%; font-size: 17px; color: #fff; letter-spacing: 1px;
  background: radial-gradient(circle at 35% 30%, #ff6b6b, #d4141c 55%, #8a0a10);
  border: 4px solid #d9a62e; box-shadow: 0 0 0 2px #7a4e08, 0 4px 0 #3a0506, 0 0 18px rgba(255, 60, 60, .45);
  text-shadow: 0 2px 0 #6a0006;
}
.spin:not(:disabled):hover { filter: brightness(1.08); }
.spin:not(:disabled):active { transform: translateY(2px); box-shadow: 0 0 0 2px #7a4e08, 0 2px 0 #3a0506; }
.spin.refill { font-size: 11px; line-height: 1.15; padding: 4px; background: radial-gradient(circle at 35% 30%, #8dffad, #22b04a 55%, #0d6a2a); }
button:focus-visible { outline: 3px solid #4cff7a; outline-offset: 2px; }
.note { margin: 6px 0 0; text-align: center; font: 11px/1.2 Tahoma, sans-serif; color: #d9a62e; opacity: .8; }

.caption {
  position: absolute; left: 50%; bottom: 4px; transform: translateX(-50%); margin: 0; white-space: nowrap;
  background: rgba(0, 0, 0, .78); color: #fff4d6; border: 2px solid #d9a62e; border-radius: 999px;
  padding: 3px 14px; font-size: 14px; pointer-events: none;
}
.info { font-size: 15px; width: 34px; text-transform: lowercase; font-style: italic; }
.cabinet { position: relative; }
.paytable {
  position: absolute; inset: 0; z-index: 2; overflow: auto; padding: 12px 16px;
  background: rgba(23, 7, 7, .97); color: #fff4d6; font: 13px/1.35 Tahoma, sans-serif;
}
.pt-head { display: flex; justify-content: space-between; align-items: center; }
.paytable h3, .paytable h4 { margin: 0; font-family: Bungee, 'Arial Black', sans-serif; color: #f6c445; font-weight: normal; }
.paytable h3 { font-size: 20px; }
.paytable h4 { font-size: 14px; margin-top: 10px; }
.pt-lead { margin: 6px 0 8px; }
.pt-table { width: 100%; border-collapse: collapse; }
.pt-table th, .pt-table td { padding: 3px 6px; border-bottom: 1px solid rgba(217, 166, 46, .3); text-align: right; }
.pt-table thead th { color: #d9a62e; }
.pt-table tbody th { text-align: left; font-weight: normal; }
.pt-table tbody th img { width: 30px; height: 30px; vertical-align: middle; margin-right: 8px; background: #fafaf5; border-radius: 4px; }
.pt-table td { font: bold 15px 'Courier New', monospace; color: #ffb000; }
.pt-table tr.scatter td { color: #4cff7a; }
.pt-rules { margin: 8px 0 0; padding-left: 18px; }
.pt-rules li { margin: 2px 0; }
.pt-lines { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-top: 6px; }
.pt-line { margin: 0; text-align: center; }
.mini { display: grid; grid-template-columns: repeat(5, 1fr); gap: 2px; padding: 3px; background: #000; border: 1px solid #d9a62e; border-radius: 4px; }
.mini span { aspect-ratio: 1; background: #fafaf5; border-radius: 1px; }
.mini span.on { background: var(--c); }
.pt-line figcaption { font-size: 11px; color: #d9a62e; }

@media (max-width: 620px) {
  .slots { padding: 4px; }
  /* portrait phone: keep the reels at their natural aspect and centre everything */
  .cabinet { border-radius: 12px; justify-content: center; }
  .stage { flex: none; aspect-ratio: 1000 / 620; min-height: 0; }
  .panel { border-bottom: 3px solid #d9a62e; }
  .controls { flex-wrap: wrap; justify-content: center; gap: 8px; }
  .msg { order: -1; flex-basis: 100%; }
  .right { margin-left: 0; }
  .num { font-size: 20px; }
  .spin { width: 76px; height: 76px; }
  .gold { font-size: 13px; padding: 10px 12px; }
  .gold.small { padding: 10px; }
  .caption { font-size: 12px; }
  .pt-lines { grid-template-columns: repeat(5, 1fr); gap: 4px; }
}
</style>
