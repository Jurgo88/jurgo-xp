/**
 * Tiny Web Audio synth: no sound files, everything is generated. The context
 * is created lazily on the first sound after the player un-mutes (a user
 * gesture), so browsers' autoplay rules are respected. Muted by default.
 */
export class SlotsAudio {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noise: AudioBuffer | null = null
  muted = true

  setMuted(muted: boolean): void {
    this.muted = muted
    if (!muted) this.ensure()
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.02)
  }

  spinStart(): void {
    const c = this.ready()
    if (!c) return
    const t = c.currentTime
    this.tone('square', 180, 520, t, 0.16, 0.08)
    this.tone('square', 260, 780, t + 0.05, 0.14, 0.05)
  }

  reelStop(reel: number): void {
    const c = this.ready()
    if (!c) return
    const t = c.currentTime
    this.tone('sine', 150 + reel * 6, 55, t, 0.14, 0.4)
    this.burst(t, 0.03, 0.25, 2500)
  }

  win(): void {
    const c = this.ready()
    if (!c) return
    const t = c.currentTime
    ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone('triangle', f, f, t + i * 0.08, 0.16, 0.22))
  }

  bigWin(): void {
    const c = this.ready()
    if (!c) return
    const t = c.currentTime
    const run = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5]
    run.forEach((f, i) => this.tone('square', f, f, t + i * 0.09, 0.14, 0.12))
    for (const f of [523.25, 659.25, 783.99, 1046.5]) this.tone('triangle', f, f, t + run.length * 0.09, 0.9, 0.16)
  }

  destroy(): void {
    void this.ctx?.close()
    this.ctx = null
    this.master = null
  }

  private ready(): AudioContext | null {
    if (this.muted) return null
    return this.ensure()
  }

  private ensure(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return this.ctx
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    this.ctx = new Ctor()
    this.master = this.ctx.createGain()
    this.master.gain.value = 0.5
    this.master.connect(this.ctx.destination)
    return this.ctx
  }

  private tone(type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number): void {
    const c = this.ctx!
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(from, start)
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, start + dur)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur)
    osc.connect(gain).connect(this.master!)
    osc.start(start)
    osc.stop(start + dur + 0.02)
  }

  /** Short filtered noise click (the mechanical "clack" of a reel). */
  private burst(start: number, dur: number, vol: number, freq: number): void {
    const c = this.ctx!
    if (!this.noise) {
      this.noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.1), c.sampleRate)
      const d = this.noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const src = c.createBufferSource()
    src.buffer = this.noise
    const filter = c.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = freq
    const gain = c.createGain()
    gain.gain.setValueAtTime(vol, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur)
    src.connect(filter).connect(gain).connect(this.master!)
    src.start(start)
    src.stop(start + dur + 0.01)
  }
}
