// Hosts one Ambient Town WASM instrument with a queue of timed events, split to the exact sample.
const VOICES = 10
class Ride {
  // MusicMaker's own ride and crash: inharmonic partials with a noise wash. The kit has none.
  constructor() {
    this.v = []
  }
  hit(gain, crash) {
    if (this.v.length >= VOICES) this.v.shift()
    const r = crash
      ? [317, 443, 587, 761, 1123, 1559, 2203, 3109]
      : [411, 587, 829, 1171, 1693, 2411, 3547, 5119]
    this.v.push({
      t: 0,
      g: gain,
      crash,
      p: r.map((f) => ({ x: Math.random(), f: f * (1 + (Math.random() - 0.5) * 0.004) })),
      lp: 0,
      hp: 0,
    })
  }
  add(l, r, from, to) {
    for (const v of this.v)
      for (let i = from; i < to; i++) {
        const t = v.t++ / sampleRate,
          d = v.crash ? 0.9 : 0.42
        let s = 0
        for (let k = 0; k < v.p.length; k++) {
          const q = v.p[k]
          q.x += q.f / sampleRate
          if (q.x >= 1) q.x -= 1
          s += Math.sin(6.28318 * q.x) * Math.exp(-t / (d * (1.3 - k * 0.09))) * (v.crash ? 0.6 : 1)
        }
        const n = Math.random() * 2 - 1
        v.lp += 0.55 * (n - v.lp)
        const hiss = n - v.lp
        const stick = Math.exp(-t / 0.006),
          wash = v.crash ? 1.1 * Math.exp(-t / 0.5) : 0.22 * Math.exp(-t / 0.25)
        const o = (s * 0.02 + hiss * (stick * 0.16 + wash * 0.1)) * v.g * Math.min(1, t * 3000)
        l[i] += o * 0.9
        r[i] += o * 1.1
      }
    this.v = this.v.filter((v) => v.t < sampleRate * (v.crash ? 4 : 2.2))
  }
}
const KIT = { 36: 0, 37: 4, 38: 2, 39: 8, 40: 3, 42: 5, 44: 5, 45: 9, 46: 7, 50: 11, 70: 6 }

class Host extends AudioWorkletProcessor {
  constructor(o) {
    super()
    const { module, params, drums, effect } = o.processorOptions
    Object.assign(this, {
      params: { ...params },
      drums,
      effect,
      queue: [],
      held: new Set(),
      ride: drums ? new Ride() : null,
      alive: true,
    })
    this.x = new WebAssembly.Instance(module, {}).exports
    this.x._initialize?.()
    this.max = this.x.device_max_block_frames()
    this.init()
    this.port.onmessage = (e) => this.take(e.data)
  }
  init() {
    this.x.device_init(sampleRate, this.max)
    for (const [k, v] of Object.entries(this.params)) this.x.device_set_param(+k, v)
  }
  take(m) {
    if (m.type === 'at') {
      let i = this.queue.length
      while (i > 0 && this.queue[i - 1].time > m.time) i--
      this.queue.splice(i, 0, m)
    } else if (m.type === 'param') {
      this.params[m.id] = m.value
      this.x.device_set_param(m.id, m.value)
    } else if (m.type === 'flush') {
      this.queue = []
      this.release()
    } // drop what is scheduled and let ringing notes go
    else if (m.type === 'panic') {
      this.queue = []
      this.held.clear()
      if (this.ride) this.ride.v = []
      this.init()
    } else if (m.type === 'dispose') this.alive = false
    else if (m.type === 'stats')
      this.port.postMessage({ type: 'stats', queued: this.queue.length, held: this.held.size })
  }
  release() {
    for (const id of this.held) this.x.device_note_off(id)
    this.held.clear()
  }
  run(m) {
    if (m.kind === 'on') {
      if (this.drums) {
        if (m.pitch === 51 || m.pitch === 49) return this.ride.hit(m.gain, m.pitch === 49)
        const k = KIT[m.pitch] ?? 0
        return this.x.device_note_on(m.id, 440 * 2 ** ((48 + k - 69) / 12), m.gain)
      }
      this.held.add(m.id)
      this.x.device_note_on(m.id, m.freq, m.gain)
    } else if (m.kind === 'off') {
      if (this.held.delete(m.id)) this.x.device_note_off(m.id)
    } else if (m.kind === 'cut') {
      this.release()
      // One-shot drums and synthesized cymbals ignore note-off.
      if (this.drums) {
        this.ride.v = []
        this.init()
      }
    }
  }
  process(inputs, outputs) {
    if (!this.alive) return false
    const [l, r = outputs[0][0]] = outputs[0],
      N = l.length,
      x = this.x
    let at = 0
    while (at < N) {
      const t = currentTime + at / sampleRate
      while (this.queue.length && this.queue[0].time <= t + 0.5 / sampleRate)
        this.run(this.queue.shift())
      let n = N - at
      if (this.queue.length)
        n = Math.max(1, Math.min(n, Math.round((this.queue[0].time - t) * sampleRate)))
      if (this.effect) {
        const i = inputs[0]
        const a = new Float32Array(x.memory.buffer, x.device_in_left(), n),
          b = new Float32Array(x.memory.buffer, x.device_in_right(), n)
        if (i.length) {
          a.set(i[0].subarray(at, at + n))
          b.set((i[1] ?? i[0]).subarray(at, at + n))
        } else {
          a.fill(0)
          b.fill(0)
        }
      }
      x.device_process(n)
      l.set(new Float32Array(x.memory.buffer, x.device_out_left(), n), at)
      r.set(new Float32Array(x.memory.buffer, x.device_out_right(), n), at)
      if (this.ride) this.ride.add(l, r, at, at + n)
      at += n
    }
    return true
  }
}
registerProcessor('mm-instrument', Host)

// Passes raw input frames to the page with the time of their first sample.
class Recorder extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buf = new Float32Array(2048)
    this.n = 0
    this.t = 0
  }
  process(inputs) {
    const i = inputs[0]
    if (!i.length) return true
    if (this.n === 0) this.t = currentTime
    const a = i[0]
    for (let k = 0; k < a.length; k++) {
      let s = 0
      for (const c of i) s += c[k]
      this.buf[this.n++] = s / i.length
      if (this.n === this.buf.length) {
        this.port.postMessage({ t: this.t, pcm: this.buf.slice() })
        this.n = 0
        this.t = currentTime + (k + 1) / sampleRate
      }
    }
    return true
  }
}
registerProcessor('mm-recorder', Recorder)
