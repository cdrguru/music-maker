// The ten modulators on your live sound. Each is on or off with an amount. Tempo effects follow the beat clock.
export const MODS = [
  ['punch', 'Punch', 60, 'Tighter and harder, with a little grit'],
  ['delay', 'Delay', 45, 'Repeats that fall between the beats'],
  ['stutter', 'Stutter', 80, 'Chops held notes into sixteenths'],
  ['answer', 'Answer', 55, 'Your phrase comes back two beats later, an octave up'],
  ['side', 'Side to side', 70, 'Drifts from ear to ear, once a bar'],
  ['pile', 'Pile up', 50, 'Stacks octaves above and below each note'],
  ['cathedral', 'Cathedral', 50, 'A very large stone room'],
  ['shimmer', 'Shimmer', 50, 'A high glow that hangs over the notes'],
  ['breathe', 'Breathe', 60, 'Dips and swells with every beat'],
  ['ghost', 'Ghost', 65, 'Only the echo of the note, arriving backwards'],
]
const noise = (ctx, secs, shape) => {
  const n = Math.round(secs * ctx.sampleRate),
    b = ctx.createBuffer(2, n, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c)
    let lp = 0
    for (let i = 0; i < n; i++) {
      const [g, dark] = shape(i / n, i / ctx.sampleRate)
      lp += dark * (Math.random() * 2 - 1 - lp)
      d[i] = lp * g
    }
  }
  return b
}

export class Fx {
  constructor(ctx, input, output) {
    this.ctx = ctx
    this.on = Object.fromEntries(MODS.map(([id]) => [id, false]))
    this.amount = Object.fromEntries(MODS.map(([id, , a]) => [id, a]))
    this.bpm = 0
    this.sent = {}
    const G = (v = 0) => {
      const g = ctx.createGain()
      g.gain.value = v
      return g
    }
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -34
    comp.ratio.value = 7
    comp.attack.value = 0.018
    comp.release.value = 0.11
    const shape = ctx.createWaveShaper(),
      curve = new Float32Array(1025)
    for (let i = 0; i < 1025; i++) {
      const x = i / 512 - 1
      curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2)
    }
    shape.curve = curve
    shape.oversample = '2x'
    this.plain = G(1)
    this.punch = G()
    this.gate = G(1)
    this.swell = G(1)
    this.pan = ctx.createStereoPanner()
    this.dry = G(1)
    input.connect(this.plain).connect(this.gate)
    input.connect(comp).connect(shape).connect(this.punch).connect(this.gate)
    this.gate.connect(this.swell).connect(this.pan).connect(this.dry).connect(output)
    this.lfo = ctx.createOscillator()
    this.depth = G()
    this.lfo.connect(this.depth).connect(this.pan.pan)
    this.lfo.start()
    this.echoIn = G()
    this.echoBack = G(0.46)
    this.tone = ctx.createBiquadFilter()
    this.tone.type = 'lowpass'
    this.tone.frequency.value = 3200
    this.pan.connect(this.echoIn)
    this.tone.connect(output)
    this.tone.connect(this.echoBack)
    this.line()
    // Long hall for Cathedral, and for the notes Shimmer adds.
    this.hall = ctx.createConvolver()
    this.hall.buffer = noise(ctx, 6, (x, t) => [
      Math.exp(-t / 1.25) * Math.min(1, t / 0.02),
      0.5 * (1 - x) + 0.08,
    ])
    this.hallIn = G()
    this.shimmerIn = G(0.8)
    this.pan.connect(this.hallIn).connect(this.hall).connect(output)
    this.shimmerIn.connect(this.hall)
    this.back = ctx.createConvolver()
    this.back.buffer = noise(ctx, 1.5, (x) => [x < 0.93 ? x ** 2.6 : ((1 - x) / 0.07) * 0.83, 0.35])
    this.backIn = G()
    this.pan.connect(this.backIn).connect(this.back).connect(output)
    this.apply()
  }
  line() {
    const d = this.ctx.createDelay(3)
    d.delayTime.value = (60 / (this.bpm || 96)) * 0.75
    if (this.echo) {
      this.echo.disconnect()
      this.echoIn.disconnect()
      this.echoBack.disconnect()
    }
    this.echoIn.connect(d).connect(this.tone)
    this.echoBack.connect(d)
    this.echo = d
  }
  // Throw away every tail that is still ringing.
  hush() {
    this.line()
    for (const c of [this.hall, this.back]) c.buffer = c.buffer
  }
  set(id, on, amount) {
    if (!(id in this.on)) throw Error(`There is no modulator called ${id}.`)
    if (on !== undefined) this.on[id] = !!on
    if (amount !== undefined) this.amount[id] = Math.max(0, Math.min(100, amount))
    this.apply()
  }
  level(id) {
    return this.on[id] ? this.amount[id] / 100 : 0
  }
  apply() {
    const t = this.ctx.currentTime,
      to = (p, v) => p.setTargetAtTime(v, t, 0.03),
      a = (id) => this.level(id)
    to(this.plain.gain, 1 - a('punch') * 0.85)
    to(this.punch.gain, a('punch') * 1.15)
    to(this.depth.gain, a('side') * 0.95)
    to(this.echoIn.gain, a('delay') * 0.9)
    to(this.hallIn.gain, a('cathedral') * 1.5)
    to(this.backIn.gain, a('ghost') * 2.4)
    to(this.dry.gain, Math.max(0.01, 1 - a('ghost') * 1.5))
    for (const [id, node] of [
      ['stutter', this.gate],
      ['breathe', this.swell],
    ])
      if (!this.on[id] && this.sent[id] !== undefined) {
        node.gain.cancelScheduledValues(t)
        node.gain.setTargetAtTime(1, t, 0.01)
        delete this.sent[id]
      }
  }
  // Called every few milliseconds with the beat clock, so chops and swells stay on the beat through tempo changes.
  pump({ beat, timeAt, bpm }, ahead = 0.15) {
    if (bpm !== this.bpm) {
      this.bpm = bpm
      const t = this.ctx.currentTime
      this.lfo.frequency.setTargetAtTime(bpm / 240, t, 0.02)
      this.echo.delayTime.setTargetAtTime((60 / bpm) * 0.75, t, 0.05)
      this.sent = {}
    }
    const run = (id, step, f) => {
      if (!this.on[id]) return
      const end = beat + (ahead * bpm) / 60
      let n = this.sent[id]
      if (n === undefined || Math.abs(n * step - beat) > 4) n = Math.ceil(beat / step)
      for (; n * step < end; n++) f(Math.max(this.ctx.currentTime, timeAt(n * step)), (60 / bpm) * step)
      this.sent[id] = n
    }
    run('stutter', 0.25, (t, len) => {
      const g = this.gate.gain,
        low = 1 - this.amount.stutter / 100
      g.setTargetAtTime(1, t, 0.002)
      g.setTargetAtTime(low, t + len * 0.5, 0.004)
    })
    run('breathe', 1, (t, len) => {
      const g = this.swell.gain,
        low = 1 - (this.amount.breathe / 100) * 0.92
      g.setTargetAtTime(low, t, 0.012)
      g.setTargetAtTime(1, t + 0.05, len * 0.28)
    })
  }
}
