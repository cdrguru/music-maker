// The recorded piano. Takes the same messages as the shared instrument host, so the engine treats both alike.
export const BANK = [
  'A0',
  ...[1, 2, 3, 4, 5, 6, 7].flatMap((o) => ['C', 'Ds', 'Fs', 'A'].map((n) => n + o)),
  'C8',
]
const STEP = { C: 0, Ds: 3, Fs: 6, A: 9 }
export const bankPitch = (n) => 12 * (+n.at(-1) + 1) + STEP[n.slice(0, -1)]
// How far out of tune each key has drifted. Fixed per key, like a real neglected piano.
const drift = (p) => {
  const x = Math.sin(p * 127.1) * 43758.5453
  return (x - Math.floor(x)) * 2 - 1
}

export class Sampler {
  constructor(ctx, bank, sound) {
    Object.assign(this, { ctx, bank, sound, voices: new Map(), down: false, out: ctx.createGain() })
  }
  post(m) {
    if (m.type === 'at')
      m.kind === 'on' ? this.on(m) : m.kind === 'off' ? this.off(m.id, m.time) : this.cut(m.time)
    else if (m.type === 'param' && m.id === 14) this.pedal(!!m.value)
    else if (m.type === 'flush') this.flush()
    else if (m.type === 'panic' || m.type === 'dispose') {
      this.down = false
      for (const v of [...this.voices.values()]) this.end(v)
    }
  }
  on({ time, id, pitch, gain }) {
    const { ctx, sound: s } = this,
      t = Math.max(time || 0, ctx.currentTime)
    let root = null
    for (const p of this.bank.keys())
      if (root === null || Math.abs(p - pitch) < Math.abs(root - pitch)) root = p
    if (root === null) return
    const force = (1 - s.dynamics / 100) * 0.62 + (s.dynamics / 100) * gain,
      level = Math.max(0.02, force ** 1.5)
    const lp = ctx.createBiquadFilter(),
      env = ctx.createGain(),
      rel = ctx.createGain(),
      pan = ctx.createStereoPanner()
    lp.type = 'lowpass'
    lp.Q.value = 0.3
    lp.frequency.value = Math.max(
      250,
      Math.min(20000, 1100 * 2 ** (force * 4.3 + s.brightness / 16 + (pitch - 60) / 40)),
    )
    pan.pan.value = Math.max(-0.9, Math.min(0.9, ((pitch - 62) / 44) * 0.45 * (s.width / 100)))
    if (s.width < 5) {
      env.channelCount = 1
      env.channelCountMode = 'explicit'
    }
    // Hammers: softer ones ease the note in, harder ones add a knock at the front.
    const soft = s.hammers < 0 ? (-s.hammers / 50) * 0.045 : 0,
      knock = s.hammers > 0 ? (s.hammers / 50) * 1.1 : 0
    env.gain.setValueAtTime(soft ? 0 : level * (1 + knock), t)
    if (soft) env.gain.linearRampToValueAtTime(level, t + 0.002 + soft)
    else if (knock) env.gain.setTargetAtTime(level, t + 0.004, 0.022)
    if (s.rings < 99) env.gain.setTargetAtTime(0.0001, t + 0.09 + soft, 0.06 * 2 ** (s.rings / 14))
    const start = (cents, amount) => {
      const src = ctx.createBufferSource(),
        g = ctx.createGain()
      src.buffer = this.bank.get(root)
      src.playbackRate.value = 2 ** ((pitch - root) / 12 + cents / 1200)
      g.gain.value = amount
      src.connect(g).connect(lp)
      src.start(t)
      return src
    }
    const cents = drift(pitch) * 32 * (s.tune / 100),
      srcs = [start(cents, s.tune > 12 ? 0.75 : 1)]
    if (s.tune > 12) srcs.push(start(cents + 6 + 16 * (s.tune / 100), 0.6)) // a second string that disagrees
    lp.connect(env).connect(rel).connect(pan).connect(this.out)
    const v = { id, t, srcs, rel, pan, pitch, off: null, held: false }
    this.voices.set(id, v)
    srcs[0].onended = () => this.drop(v)
    if (this.voices.size > 72) {
      const old = [...this.voices.values()].find((x) => x !== v)
      if (old) this.release(old, t, 0.03)
    }
  }
  off(id, time) {
    const v = this.voices.get(id)
    if (!v) return
    const now = this.ctx.currentTime,
      t = Math.max(time || 0, now, v.t + 0.02)
    if (this.down && t <= now + 0.02) {
      v.held = true
      return
    }
    this.release(v, t)
  }
  release(v, t, quick) {
    v.off = t
    const tau = quick ?? (v.pitch >= 90 ? 1.2 : this.sound.dampers / 3.2) // the top keys of a piano have no dampers
    v.rel.gain.cancelScheduledValues(t)
    v.rel.gain.setTargetAtTime(0, t, Math.max(0.012, tau))
    for (const s of v.srcs)
      try {
        s.stop(t + tau * 7 + 0.05)
      } catch {}
  }
  pedal(down) {
    this.down = down
    if (!down)
      for (const v of this.voices.values())
        if (v.held) {
          v.held = false
          this.release(v, this.ctx.currentTime)
        }
  }
  cut(time) {
    for (const v of this.voices.values())
      if (v.t < time - 0.001 && (v.off === null || v.off > time)) this.release(v, time, 0.05)
  }
  // Drop what has not started and let what is ringing go.
  flush() {
    const now = this.ctx.currentTime
    for (const v of [...this.voices.values()])
      v.t > now ? this.end(v) : (v.off === null || v.off > now) && this.release(v, now)
  }
  end(v) {
    for (const s of v.srcs)
      try {
        s.stop()
      } catch {}
    this.drop(v)
  }
  drop(v) {
    if (this.voices.get(v.id) === v) this.voices.delete(v.id)
    v.pan.disconnect()
  }
  disconnect() {
    this.out.disconnect()
  }
}
