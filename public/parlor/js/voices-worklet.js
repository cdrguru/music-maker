// Five synthesized instruments: a choir, a seven oscillator synth, sleigh bells, a trumpet and a horn section. Same messages as the shared instrument host.
const TAU = 6.283185307179586
const FORMANTS = [
  [660, 0.09, 1],
  [1120, 0.09, 0.5],
  [2750, 0.06, 0.22],
  [3500, 0.05, 0.12],
] // an open "ah"
const SPREAD = [-0.19, -0.12, -0.055, 0, 0.06, 0.13, 0.2]
// Brass gets brighter as it gets louder, and the edge arrives just after the note does. That is most of what makes it sound like brass.
// Each player: how far off pitch in semitones, where they sit, how late they come in. Then the bell: hertz, width, amount.
const BRASS = {
  trumpet: {
    players: [[0, 0, 0]],
    attack: 0.042,
    dark: 650,
    open: 7600,
    scoop: 0.022,
    vibrato: 0.0042,
    body: 0.5,
    bell: [
      [1150, 0.5, 1.7],
      [2450, 0.45, 1.5],
    ],
    level: 0.2,
  },
  horns: {
    players: [
      [-0.045, -0.75, 0.004],
      [0.01, 0.05, 0],
      [0.05, 0.75, 0.013],
    ],
    attack: 0.055,
    dark: 420,
    open: 4600,
    scoop: 0.028,
    vibrato: 0.0022,
    body: 0.65,
    bell: [
      [600, 0.6, 1.1],
      [1450, 0.5, 1.1],
    ],
    level: 0.13,
  },
}

class Voices extends AudioWorkletProcessor {
  constructor(o) {
    super()
    this.choir = o.processorOptions.voice === 'choir'
    this.sleigh = o.processorOptions.voice === 'sleigh'
    this.brass = BRASS[o.processorOptions.voice] ?? null
    this.p = { attack: this.choir ? 0.35 : 0.004, release: this.choir ? 0.7 : 0.18 }
    this.queue = []
    this.voices = []
    this.down = false
    this.alive = true
    this.port.onmessage = ({ data: m }) => {
      if (m.type === 'at') {
        let i = this.queue.length
        while (i > 0 && this.queue[i - 1].time > m.time) i--
        this.queue.splice(i, 0, m)
      } else if (m.type === 'set') Object.assign(this.p, m.values)
      else if (m.type === 'param' && m.id === 14) {
        this.down = !!m.value
        if (!this.down) for (const v of this.voices) if (v.held) v.gate = v.held = false
      } else if (m.type === 'flush') {
        this.queue = []
        for (const v of this.voices) v.gate = false
      } else if (m.type === 'panic') {
        this.queue = []
        this.voices = []
        this.down = false
      } else if (m.type === 'dispose') this.alive = false
    }
  }
  run(m) {
    if (m.kind === 'on' && this.sleigh) {
      // One shake is a dozen small bells, each with its own pitch, landing a few thousandths of a second apart.
      if (this.voices.length > 7) this.voices.shift()
      const osc = Array.from({ length: 14 }, () => {
        const pan = Math.random() * 1.6 - 0.8
        return {
          x: 0,
          d: (3300 + Math.random() * 5600) / sampleRate,
          wait: Math.random() * 0.026 * sampleRate,
          a: 0.5 + Math.random() * 0.5,
          k: Math.exp(-1 / (sampleRate * (0.03 + Math.random() * 0.085))),
          l: Math.cos(((pan + 1) * Math.PI) / 4),
          r: Math.sin(((pan + 1) * Math.PI) / 4),
        }
      })
      this.voices.push({ id: m.id, g: m.gain, osc, env: 1, gate: false, held: false, t: 0 })
    } else if (m.kind === 'on' && this.brass) {
      if (this.voices.length > 7) this.voices.shift()
      this.voices.push({
        id: m.id,
        f: m.freq,
        g: m.gain,
        gate: true,
        held: false,
        env: 0,
        t: 0,
        edge: 0,
        vib: Math.random() * TAU,
        osc: this.brass.players.map(([d, pan, late]) => ({
          x: Math.random(),
          k: 2 ** (d / 12),
          wait: late * (0.6 + Math.random() * 0.8) * sampleRate,
          wander: 0,
          to: 0,
          l: Math.cos(((pan + 1) * Math.PI) / 4),
          r: Math.sin(((pan + 1) * Math.PI) / 4),
          z: new Float64Array(6),
          c: 0,
        })),
      })
    } else if (m.kind === 'on') {
      if (this.voices.length > 13) this.voices.shift()
      const n = this.choir ? 4 : 7,
        osc = []
      for (let i = 0; i < n; i++) {
        const d = this.choir ? (i - 1.5) * 0.075 : SPREAD[i],
          pan = n === 1 ? 0 : (i / (n - 1)) * 2 - 1
        osc.push({
          x: Math.random(),
          k: 2 ** (d / 12),
          l: Math.cos(((pan * 0.8 + 1) * Math.PI) / 4),
          r: Math.sin(((pan * 0.8 + 1) * Math.PI) / 4),
        })
      }
      this.voices.push({
        id: m.id,
        f: m.freq,
        g: m.gain,
        osc,
        env: 0,
        gate: true,
        held: false,
        t: 0,
        vib: Math.random() * TAU,
        z: new Float64Array(16),
        a: 0,
        b: 0,
      })
    } else if (m.kind === 'off') {
      for (const v of this.voices)
        if (v.id === m.id) this.down && !m.time ? (v.held = true) : (v.gate = false)
    } else if (m.kind === 'cut') for (const v of this.voices) v.gate = false
  }
  blow(L, R, from, to) {
    const b = this.brass,
      up = 1 - Math.exp(-2.4 / (sampleRate * Math.max(b.attack, this.p.attack))),
      dn = 1 - Math.exp(-3 / (sampleRate * Math.max(0.03, this.p.release * 0.7))),
      lag = 1 - Math.exp(-1 / (sampleRate * 0.028))
    for (const v of this.voices) {
      const push = v.g ** 0.8,
        vibHz = (TAU * 5.3) / sampleRate
      for (let i = from; i < to; i++) {
        const sec = v.t++ / sampleRate
        v.env += ((v.gate ? 1 : 0) - v.env) * (v.gate ? up : dn)
        // A small push at the front of the note, then it settles.
        const blow = v.env * (0.84 + 0.22 * Math.exp(-sec / 0.11))
        v.edge += (blow * push - v.edge) * lag
        const shake = Math.sin((v.vib += vibHz)) * Math.min(1, Math.max(0, (sec - 0.35) / 0.5)),
          bend = (1 - b.scoop * Math.exp(-sec / 0.018)) * (1 + b.vibrato * shake)
        for (const o of v.osc) {
          if (v.t < o.wait) continue
          if (!(v.t & 1023)) o.to = (Math.random() - 0.5) * 0.0022
          o.wander += (o.to - o.wander) * 0.0004
          const d = (v.f / sampleRate) * o.k * bend * (1 + o.wander)
          o.x += d
          if (o.x >= 1) o.x -= 1
          let s = 2 * o.x - 1
          if (o.x < d) {
            const q = o.x / d
            s -= q + q - q * q - 1
          } else if (o.x > 1 - d) {
            const q = (o.x - 1) / d
            s -= q * q + q + q + 1
          }
          s += (Math.random() - 0.5) * 0.05 * (1 + 3 * Math.exp(-sec / 0.02)) // breath
          if (!o.c || !(v.t & 15))
            o.c =
              2 *
              Math.sin(
                Math.PI *
                  Math.min(
                    0.16,
                    (b.dark + v.f * 0.9 + b.open * v.edge ** 1.5 * (1 + 0.12 * shake)) / sampleRate,
                  ),
              )
          // Two gentle lowpass stages that open with the edge, then the ring of the bell.
          const z = o.z
          z[0] += o.c * (s - z[0])
          z[1] += o.c * (z[0] - z[1])
          let y = z[1] * b.body
          for (let k = 0; k < 2; k++) {
            const [hz, q, amp] = b.bell[k],
              w = 2 * Math.sin((Math.PI * hz) / sampleRate),
              j = 2 + k * 2,
              h = z[1] - z[j] - q * 2 * z[j + 1]
            z[j + 1] += w * h
            z[j] += w * z[j + 1]
            y += z[j + 1] * amp
          }
          const g = y * blow * (0.22 + 0.78 * v.g) * b.level
          L[i] += g * o.l
          R[i] += g * o.r
        }
      }
    }
    this.voices = this.voices.filter((v) => v.gate || v.held || v.env > 0.0004)
  }
  render(L, R, from, to) {
    if (this.brass) return this.blow(L, R, from, to)
    if (this.sleigh) {
      for (const v of this.voices) {
        for (let i = from; i < to; i++) {
          v.t++
          for (const o of v.osc) {
            if (v.t < o.wait) continue
            o.x += o.d
            if (o.x >= 1) o.x -= 1
            const s = Math.sin(o.x * TAU) * o.a * v.g * 0.12
            o.a *= o.k
            L[i] += s * o.l
            R[i] += s * o.r
          }
        }
        if (v.t > sampleRate * 0.7) v.env = 0
      }
      this.voices = this.voices.filter((v) => v.env)
      return
    }
    const up = 1 - Math.exp(-1 / (sampleRate * Math.max(0.002, this.p.attack / 2.5))),
      dn = 1 - Math.exp(-1 / (sampleRate * Math.max(0.004, this.p.release / 3)))
    for (const v of this.voices) {
      const inc = v.f / sampleRate,
        bright = 0.12 + v.g * 0.5
      for (let i = from; i < to; i++) {
        v.env += ((v.gate ? 1 : 0) - v.env) * (v.gate ? up : dn)
        v.t++
        let l = 0,
          r = 0
        const bend = this.choir
          ? 1 + 0.0045 * Math.sin((v.vib += (TAU * 5.1) / sampleRate)) * Math.min(1, v.t / sampleRate)
          : 1
        for (const o of v.osc) {
          const d = inc * o.k * bend
          o.x += d
          if (o.x >= 1) o.x -= 1
          let s = 2 * o.x - 1
          if (o.x < d) {
            const q = o.x / d
            s -= q + q - q * q - 1
          } else if (o.x > 1 - d) {
            const q = (o.x - 1) / d
            s -= q * q + q + q + 1
          }
          l += s * o.l
          r += s * o.r
        }
        if (this.choir) {
          // Each formant is a small resonant filter. Breath is a little noise through the same throat.
          const breath = (Math.random() - 0.5) * 0.5
          let a = 0,
            b = 0
          for (let k = 0; k < 4; k++) {
            const [hz, q, amp] = FORMANTS[k],
              w = 2 * Math.sin((Math.PI * hz) / sampleRate),
              j = k * 4
            const hl = l + breath - v.z[j] - q * v.z[j + 1]
            v.z[j + 1] += w * hl
            v.z[j] += w * v.z[j + 1]
            a += v.z[j + 1] * amp
            const hr = r + breath - v.z[j + 2] - q * v.z[j + 3]
            v.z[j + 3] += w * hr
            v.z[j + 2] += w * v.z[j + 3]
            b += v.z[j + 3] * amp
          }
          const under = 0.16 // some of the plain tone keeps low notes full
          v.a += 0.06 * (l - v.a)
          v.b += 0.06 * (r - v.b)
          l = a * 0.022 + v.a * under
          r = b * 0.022 + v.b * under
        } else {
          const c = Math.min(0.9, bright * (0.35 + 0.65 * Math.exp(-v.t / (sampleRate * 0.5))))
          v.a += c * (l - v.a)
          v.b += c * (r - v.b)
          v.z[0] += c * (v.a - v.z[0])
          v.z[1] += c * (v.b - v.z[1])
          l = v.z[0] * 0.13
          r = v.z[1] * 0.13
        }
        const g = v.env * (0.25 + v.g * 0.75)
        L[i] += l * g
        R[i] += r * g
      }
    }
    this.voices = this.voices.filter((v) => v.gate || v.held || v.env > 0.0004)
  }
  process(_, [out]) {
    if (!this.alive) return false
    const [L, R = out[0]] = out,
      N = L.length
    let at = 0
    while (at < N) {
      const t = currentTime + at / sampleRate
      while (this.queue.length && this.queue[0].time <= t + 0.5 / sampleRate)
        this.run(this.queue.shift())
      let n = N - at
      if (this.queue.length)
        n = Math.max(1, Math.min(n, Math.round((this.queue[0].time - t) * sampleRate)))
      this.render(L, R, at, at + n)
      at += n
    }
    return true
  }
}
registerProcessor('parlor-voices', Voices)
