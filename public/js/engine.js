// Web Audio side: instruments, mixer, live monitoring, recording, mic loops, meters.
import { Scheduler, LOOKAHEAD } from './scheduler.js'
import { Capture, newId } from './capture.js'
import { INSTRUMENTS } from './catalog.js'
import { freq } from './theory.js'
import { emptyArrangement } from './session.js'

const db = (v) => 10 ** (v / 20)
const VENDOR = 'vendor/ambient-town/'

export class Engine extends EventTarget {
  constructor() {
    super()
    this.ctx = null
    this.nodes = new Map()
    this.modules = new Map()
    this.buffers = new Map()
    this.sources = new Map()
    this.active = new Map() // live key -> {pitch, id}
    this.visual = [] // notes scheduled to light up
    this.liveInstrument = 'piano'
    this.livePedal = false
    this.capture = null
    this.lessonCapture = null
    this.pedals = new Set()
    this.arr = emptyArrangement()
    this.trace = null
    this.seq = 1e6
    this.scheduler = new Scheduler(
      () => this.ctx?.currentTime ?? 0,
      this.sink(),
      (t, d) => this.emit(t, d),
    )
  }
  emit(type, detail) {
    this.dispatchEvent(Object.assign(new Event(type), { detail }))
  }
  get running() {
    return this.ctx?.state === 'running'
  }

  async startAudio() {
    // Resume inside the tap itself, before anything is awaited, because browsers only allow it there. Done means every sound is loaded.
    if (this.raw && this.raw.state !== 'running') this.raw.resume().catch(() => {})
    if (!this.ctx && !this.starting)
      this.starting = this.build()
        .catch((e) => {
          this.raw?.close().catch(() => {})
          this.raw = this.ctx = null
          throw e
        })
        .finally(() => {
          this.starting = null
        })
    if (this.starting) await this.starting
    if (this.ctx.state !== 'running') await this.ctx.resume()
  }
  async build() {
    const ctx = (this.raw = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 }))
    await ctx.audioWorklet.addModule(this.url('js/instrument-worklet.js'))
    const files = [
      ...new Set(
        Object.values(INSTRUMENTS)
          .map((i) => i.wasm)
          .filter(Boolean),
      ),
      'hall-reverb',
    ]
    await Promise.all(
      files.map(async (f) => {
        this.modules.set(f, await WebAssembly.compile(await this.asset(`${VENDOR}${f}.wasm`)))
      }),
    )
    this.master = ctx.createGain()
    this.master.gain.value = 0.55
    this.gate = ctx.createGain()
    const lim = ctx.createDynamicsCompressor()
    Object.assign(lim.threshold, { value: -8 })
    lim.ratio.value = 12
    lim.attack.value = 0.003
    lim.release.value = 0.15
    lim.knee.value = 6
    this.meter = ctx.createAnalyser()
    this.meter.fftSize = 2048
    this.reverbIn = ctx.createGain()
    this.reverb = new AudioWorkletNode(ctx, 'mm-instrument', {
      numberOfInputs: 1,
      outputChannelCount: [2],
      processorOptions: {
        module: this.modules.get('hall-reverb'),
        params: { 0: 24, 2: 1.8, 3: 1.4, 4: 5200, 5: 1 },
        effect: true,
      },
    })
    this.reverbIn.connect(this.reverb).connect(this.master)
    this.master.connect(lim).connect(this.gate).connect(this.meter).connect(ctx.destination)
    this.clickGain = ctx.createGain()
    this.clickGain.gain.value = 0.35
    this.clickGain.connect(this.gate)
    this.voiceGain = ctx.createGain()
    this.voiceGain.connect(ctx.destination)
    this.ctx = ctx
    await this.wire()
    this.node('live', this.liveInstrument)
    this.node('take', 'piano')
    this.sync(this.arr)
    const src = URL.createObjectURL(
      new Blob(['setInterval(()=>postMessage(0),20)'], { type: 'text/javascript' }),
    )
    this.timer = new Worker(src)
    this.timer.onmessage = () => this.tick()
    ctx.onstatechange = () => this.emit('audio', { state: ctx.state })
    if (ctx.state !== 'running') await ctx.resume()
    this.emit('audio', { state: ctx.state })
  }
  // Hooks for another app on the same engine: where files come from, extra wiring, and which bus a part plays through.
  url(path) {
    return path
  }
  async asset(path) {
    const r = await fetch(this.url(path))
    if (!r.ok) throw Error(`${path.split('/').at(-1)} did not load.`)
    return r.arrayBuffer()
  }
  async wire() {}
  out() {
    return this.master
  }
  node(id, instrument) {
    const old = this.nodes.get(id)
    if (old?.instrument === instrument) return old
    const ins = INSTRUMENTS[instrument],
      ctx = this.ctx
    const w = new AudioWorkletNode(ctx, 'mm-instrument', {
      numberOfInputs: 0,
      outputChannelCount: [2],
      processorOptions: {
        module: this.modules.get(ins.wasm),
        params: ins.params,
        drums: ins.role === 'drums',
      },
    })
    const trim = ctx.createGain(),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner(),
      send = ctx.createGain(),
      meter = ctx.createAnalyser()
    trim.gain.value = ins.gain
    send.gain.value = ins.send
    meter.fftSize = 1024
    w.connect(trim).connect(gain).connect(pan).connect(this.out(id))
    pan.connect(send).connect(this.reverbIn)
    pan.connect(meter)
    const n = { w, gain, pan, send, meter, instrument, post: (m) => w.port.postMessage(m) }
    if (old) {
      n.gain.gain.value = old.gain.gain.value
      n.pan.pan.value = old.pan.pan.value
      this.retire(old)
    }
    this.nodes.set(id, n)
    return n
  }
  retire(n) {
    n.post({ type: 'flush' })
    setTimeout(() => {
      n.post({ type: 'dispose' })
      for (const x of [n.pan, n.gain, n.w]) x.disconnect()
    }, 1500)
  }
  // Match nodes and mix to an arrangement. Safe to call ahead of the change: silent parts are only scheduled later.
  sync(arr) {
    this.arr = arr
    if (!this.ctx) return
    const t = this.ctx.currentTime,
      set = (n, g, p) => {
        n.gain.gain.setTargetAtTime(db(g), t, 0.02)
        n.pan.pan.setTargetAtTime(p, t, 0.02)
      }
    for (const tr of arr.tracks) set(this.node(tr.id, tr.instrument), tr.gain, tr.pan)
    set(this.nodes.get('take'), arr.takeGain, 0)
    for (const [id, n] of this.nodes)
      if (
        id !== 'live' &&
        id !== 'take' &&
        !arr.tracks.some((x) => x.id === id) &&
        !this.scheduler.active?.tracks.some((x) => x.id === id)
      ) {
        this.retire(n)
        this.nodes.delete(id)
      }
  }
  // The session's gate: throws if the engine cannot take the change, and returns when it will be heard.
  accept(arr, opts) {
    if (this.ctx)
      for (const t of arr.tracks)
        if (!this.nodes.has(t.id)) {
          const n = this.node(t.id, t.instrument)
          n.gain.gain.value = db(t.gain)
          n.pan.pan.value = t.pan
        }
    const when = this.scheduler.accept(arr, opts)
    this.arr = arr
    // Level and pan moves on parts already sounding are heard at once; note and mute changes wait for the bar.
    if (!when.beat && !when.waiting) this.sync(arr)
    else this.pendingSync = arr
    return when
  }

  sink() {
    return {
      on: (id, n) => {
        this.trace?.push({
          track: id,
          time: n.time,
          off: n.off,
          pitch: n.pitch,
          vel: n.vel,
          noteId: n.noteId,
          beat: n.beat,
        })
        this.visual.push({ track: id, pitch: n.pitch, on: n.time, off: n.off, noteId: n.noteId })
        const node = this.nodes.get(id)
        if (!node) return
        node.post({
          type: 'at',
          kind: 'on',
          time: n.time,
          id: n.id,
          pitch: n.pitch,
          freq: n.freq,
          gain: n.vel / 127,
        })
        node.post({ type: 'at', kind: 'off', time: n.off, id: n.id })
      },
      cut: (ids, time) =>
        ids.forEach((id) => {
          this.nodes.get(id)?.post({ type: 'at', kind: 'cut', time })
          for (const v of this.visual) if (v.track === id && v.off > time) v.off = time
        }),
      flush: () => {
        for (const [id, n] of this.nodes) if (id !== 'live') n.post({ type: 'flush' })
        this.visual = []
        for (const id of [...this.sources.keys()]) this.stopSource(id, 0)
      },
      click: (time, strong, level = 1) => this.click(time, strong, level),
      loop: (id, time, offset) => this.startSource(id, time, offset),
      stopLoop: (id, time) => this.stopSource(id, time),
    }
  }
  // Records one pass exactly as it plays: the stereo mix, every part and any voice. Nothing outside the app is heard.
  async capturePass(arr, stopped = () => false, passes = 1) {
    const { ctx } = this,
      rate = ctx.sampleRate,
      taps = [],
      split = ctx.createChannelSplitter(2),
      start = this.startSource
    const tap = (node, name, ch = 0) => {
      const rec = new AudioWorkletNode(ctx, 'mm-recorder'),
        t = { name, blocks: [], node, rec }
      node.connect(rec, ch)
      rec.connect(ctx.destination)
      rec.port.onmessage = ({ data }) => t.blocks.push(data)
      taps.push(t)
    }
    const kept = this.trace,
      duration = (passes * arr.bars * arr.bpb * 60) / arr.bpm
    try {
      this.meter.connect(split)
      tap(split, 'left')
      tap(split, 'right', 1)
      if (passes === 1) for (const t of arr.tracks) tap(this.nodes.get(t.id).pan, t.id)
      this.startSource = (id, ...a) => {
        start.call(this, id, ...a)
        const s = this.sources.get(id)
        if (s && passes === 1 && !taps.some((t) => t.name === id)) tap(s.g, id)
      }
      this.trace = []
      this.play(arr)
      const t0 = this.scheduler.timeAt(0)
      while (ctx.currentTime < t0 + duration + 0.2) {
        if (stopped() || !this.scheduler.playing) return null
        await new Promise((r) => setTimeout(r, 60))
      }
      const n = Math.round(duration * rate),
        notes = this.trace.filter((x) => x.pitch != null && x.track !== 'live' && x.time < t0 + duration)
      const chans = taps.map(({ blocks }) => {
        const x = new Float32Array(n)
        for (const { t, pcm } of blocks) {
          const at = Math.round((t - t0) * rate)
          if (at < n && at + pcm.length > 0)
            x.set(pcm.subarray(Math.max(0, -at), n - at), Math.max(0, at))
        }
        return x
      })
      return new Blob([
        JSON.stringify({
          rate,
          duration: n / rate,
          start: t0,
          bpm: arr.bpm,
          bpb: arr.bpb,
          bars: arr.bars * passes,
          tracks: taps.map((t) => t.name),
          notes,
        }),
        '\n',
        ...chans,
      ])
    } finally {
      delete this.startSource
      this.trace = kept
      for (const t of taps) {
        try {
          t.node.disconnect(t.rec)
        } catch {}
        t.rec.disconnect()
      }
      try {
        this.meter.disconnect(split)
      } catch {}
    }
  }
  click(time, strong, level = 1) {
    this.trace?.push({ track: 'click', time, strong })
    const o = this.ctx.createOscillator(),
      g = this.ctx.createGain(),
      t = Math.max(time, this.ctx.currentTime)
    o.frequency.value = strong ? 1568 : 1046
    o.type = 'triangle'
    g.gain.setValueAtTime(level, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05)
    o.connect(g).connect(this.clickGain)
    o.start(t)
    o.stop(t + 0.06)
    ;(this.clicks ??= new Set()).add(o)
    o.onended = () => this.clicks.delete(o)
  }
  startSource(id, time, offset) {
    this.stopSource(id, time)
    const b = this.buffers.get(id),
      l = this.arr.loops.find((x) => x.id === id)
    if (!b || !l || offset >= b.duration) return
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain()
    s.buffer = b
    g.gain.value = db(l.gain)
    const pan = this.ctx.createStereoPanner()
    pan.pan.value = l.pan ?? 0
    s.connect(g).connect(pan).connect(this.master)
    s.start(Math.max(time, this.ctx.currentTime), offset)
    this.sources.set(id, { s, g })
  }
  stopSource(id, time) {
    const x = this.sources.get(id)
    if (x) {
      try {
        x.s.stop(time || 0)
      } catch {}
      this.sources.delete(id)
    }
  }

  tick() {
    if (!this.ctx) return
    this.scheduler.pump()
    if (this.pendingSync && this.scheduler.active === this.pendingSync) {
      this.sync(this.pendingSync)
      this.pendingSync = null
    }
    const t = this.ctx.currentTime
    if (this.visual.length > 400) this.visual = this.visual.filter((v) => v.off > t - 0.1)
    if (
      this.lessonCapture &&
      this.scheduler.lesson &&
      this.scheduler.beatAt(t - this.latency) >= this.lessonCapture.endBeat + 0.2
    ) {
      const c = this.lessonCapture
      this.lessonCapture = null
      this.emit('turn', { take: c.toTake(this.beatNow()), beats: c.beats })
    }
  }
  get latency() {
    return this.ctx ? this.ctx.outputLatency || this.ctx.baseLatency || 0 : 0
  }
  // A key press is placed against the beat the player was hearing, not the beat being rendered.
  beatNow(perfTime) {
    let t = this.ctx.currentTime
    if (perfTime !== undefined) t -= Math.max(0, Math.min(0.25, (performance.now() - perfTime) / 1000))
    return this.scheduler.beatAt(t - this.latency)
  }

  // Live playing. No scheduler, no AI: straight to the instrument.
  liveOn(key, pitch, vel, perfTime) {
    if (!this.ctx || !this.nodes.has('live')) return
    if (this.active.has(key)) this.liveOff(key, perfTime)
    const id = this.seq++,
      node = this.nodes.get('live')
    this.active.set(key, { pitch, id })
    node.post({ type: 'at', kind: 'on', time: 0, id, pitch, freq: freq(pitch), gain: vel / 127 })
    if (this.scheduler.playing) {
      const b = this.beatNow(perfTime)
      this.capture?.noteOn(key, pitch, vel, b)
      this.lessonCapture?.noteOn(key, pitch, vel, b)
    }
    this.trace?.push({ track: 'live', time: this.ctx.currentTime, pitch, vel })
    this.emit('key', { pitch, down: true })
  }
  liveOff(key, perfTime) {
    const a = this.active.get(key)
    if (!a) return
    this.active.delete(key)
    this.nodes.get('live').post({ type: 'at', kind: 'off', time: 0, id: a.id })
    if (this.scheduler.playing) {
      const b = this.beatNow(perfTime)
      this.capture?.noteOff(key, b)
      this.lessonCapture?.noteOff(key, b)
    }
    this.emit('key', { pitch: a.pitch, down: false })
  }
  // Pedals are kept per device, so unplugging one keyboard cannot leave another one's notes hanging.
  pedal(device, down, perfTime) {
    if (down) this.pedals.add(device)
    else this.pedals.delete(device)
    const now = this.pedals.size > 0
    if (now === this.livePedal) return
    this.livePedal = now
    this.nodes.get('live')?.post({ type: 'param', id: 14, value: now ? 1 : 0 })
    if (this.ctx && this.scheduler.playing) this.capture?.setPedal(now, this.beatNow(perfTime))
  }
  releaseDevice(device) {
    for (const k of [...this.active.keys()]) if (k.startsWith(`${device}:`)) this.liveOff(k)
    this.pedal(device, false)
  }

  play(arr = this.arr, opts) {
    this.cancelRecording()
    this.lessonCapture = null
    this.scheduler.start(arr, opts)
    this.sync(arr)
    this.emit('transport', {})
  }
  stop() {
    this.cancelRecording()
    this.lessonCapture = null
    this.scheduler.stop()
    this.silenceClicks()
    this.sync(this.arr)
    this.emit('transport', {})
  }
  silenceClicks() {
    for (const o of this.clicks ?? [])
      try {
        o.stop()
      } catch {}
  }
  cancelRecording() {
    this.capture = null
    this.scheduler.rec = null
  }
  // Everything silent now: queues dropped, voices and reverb tails reset, output shut for a moment.
  panic() {
    this.stop()
    this.active.clear()
    this.pedals.clear()
    this.livePedal = false
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.gate.gain.cancelScheduledValues(t)
    this.gate.gain.setValueAtTime(0, t)
    this.gate.gain.setValueAtTime(1, t + 0.25)
    this.nodes.get('live').post({ type: 'param', id: 14, value: 0 })
    for (const n of this.nodes.values()) n.post({ type: 'panic' })
    this.reverb.port.postMessage({ type: 'panic' })
    this.emit('panic', {})
  }

  record({ arr, bars, countInBars = 1, onTake }) {
    const beats = bars * arr.bpb
    const s = this.scheduler
    const finish = () => {
      const c = this.capture
      if (!c || s.rec === null) return
      const now = this.beatNow()
      const late = [...c.held.values()].length && now < c.endBeat + 1 // let a held last note keep its length
      if (late) return
      this.capture = null
      s.rec = null
      c.beats = c.endBeat - c.startBeat
      const take = c.toTake(now)
      this.emit('transport', {})
      onTake(take.notes.length ? take : null)
    }
    const rec = s.record({
      arr,
      beats,
      countIn: countInBars * arr.bpb,
      onEnd: finish,
      provisional: () => {
        const c = this.capture
        c.beats = s.rec.endBeat
        const take = c.toTake(this.beatNow())
        return {
          ...arr,
          take: take.notes.length ? take : null,
          bars: c.beats / arr.bpb,
          tracks: [],
          loops: [],
          takeMute: false,
          takeSolo: false,
          dropout: null,
          quantize: { on: false },
        }
      },
    })
    this.capture = new Capture({
      startBeat: 0,
      beats,
      bpb: arr.bpb,
      bpm: arr.bpm,
      pedalDown: this.livePedal,
    })
    this.emit('transport', {})
    return rec
  }
  finishRecordingAtBar() {
    const end = this.scheduler.finishAtBar()
    if (end) this.capture.beats = end
    return end
  }

  startLesson(opts) {
    this.cancelRecording()
    this.lessonCapture = null
    this.scheduler.startLesson(opts)
    this.emit('transport', {})
  }
  listenForTurn(phase) {
    this.lessonCapture = new Capture({
      startBeat: phase.start,
      beats: phase.end - phase.start,
      bpb: this.arr.bpb,
      bpm: this.arr.bpm,
      early: 0.4,
    })
  }

  setLiveInstrument(id) {
    this.liveInstrument = id
    if (this.ctx) {
      for (const k of [...this.active.keys()]) this.liveOff(k)
      this.node('live', id)
    }
  }
  level(id) {
    const m = id === 'master' ? this.meter : this.nodes.get(id)?.meter
    if (!m) return 0
    const b = new Float32Array(m.fftSize)
    m.getFloatTimeDomainData(b)
    let s = 0
    for (const v of b) s += v * v
    return Math.sqrt(s / b.length)
  }
  async setOutput(id) {
    if (!this.ctx?.setSinkId)
      throw Error('This browser cannot choose an output. Pick your headphones in macOS Sound settings.')
    await this.ctx.setSinkId(id === 'default' ? '' : id)
  }

  // Mic or audio interface, as a loop. Separate from the command mic, and only monitored when asked.
  async openInput(deviceId) {
    this.closeInput()
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    })
    const src = this.ctx.createMediaStreamSource(stream),
      meter = this.ctx.createAnalyser(),
      mon = this.ctx.createGain(),
      rec = new AudioWorkletNode(this.ctx, 'mm-recorder', { numberOfOutputs: 1 })
    meter.fftSize = 1024
    mon.gain.value = 0
    src.connect(meter)
    src.connect(mon).connect(this.master)
    src.connect(rec)
    rec.connect(this.ctx.destination)
    this.input = {
      stream,
      src,
      meter,
      mon,
      rec,
      latency: stream.getAudioTracks()[0].getSettings().latency ?? 0,
      label: stream.getAudioTracks()[0].label,
    }
    this.nodes.delete('input')
    return this.input
  }
  inputLevel() {
    if (!this.input) return 0
    const b = new Float32Array(1024)
    this.input.meter.getFloatTimeDomainData(b)
    return Math.sqrt(b.reduce((a, v) => a + v * v, 0) / b.length)
  }
  monitor(on) {
    if (this.input) this.input.mon.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02)
  }
  closeInput() {
    if (!this.input) return
    this.input.stream.getTracks().forEach((t) => t.stop())
    for (const k of ['src', 'mon', 'rec']) this.input[k].disconnect()
    this.input = null
  }
  // Records one pass of the loop from the next time it comes round.
  recordLoop(onDone) {
    const s = this.scheduler,
      arr = this.arr
    if (!this.input) throw Error('Choose an audio input first.')
    if (!s.playing) this.play(arr, { countIn: arr.bpb })
    const e = s.timeline.at(-1),
      L = arr.bars * arr.bpb,
      now = s.beatAt(this.ctx.currentTime + 0.1)
    const top = e.origin + Math.max(0, Math.ceil((now - e.origin) / L)) * L
    const t0 = s.timeAt(top),
      t1 = s.timeAt(top + L),
      shift = this.latency + this.input.latency,
      chunks = []
    const job = { top, t0, t1, cancelled: false }
    const rate = this.ctx.sampleRate
    this.input.rec.port.onmessage = ({ data }) => {
      if (job.cancelled) return
      if (data.t + data.pcm.length / rate > t0 + shift) chunks.push(data)
      if (data.t > t1 + shift + 0.05) {
        this.input.rec.port.onmessage = null
        job.cancelled = true
        const pcm = new Float32Array(Math.round((t1 - t0) * rate))
        for (const c of chunks) {
          const at = Math.round((c.t - t0 - shift) * rate)
          for (let i = 0; i < c.pcm.length; i++)
            if (at + i >= 0 && at + i < pcm.length) pcm[at + i] = c.pcm[i]
        }
        const f = Math.round(0.005 * rate)
        for (let i = 0; i < f; i++) {
          pcm[i] *= i / f
          pcm[pcm.length - 1 - i] *= i / f
        }
        const id = newId('loop')
        this.addBuffer(id, pcm, rate)
        onDone(
          {
            id,
            kind: 'audio',
            name: this.input?.label || 'Mic loop',
            bpm: arr.bpm,
            gain: 0,
            mute: false,
            solo: false,
            pan: 0,
            rate,
          },
          pcm,
        )
      }
    }
    this.loopJob = job
    return job
  }
  addBuffer(id, pcm, rate) {
    const b = this.ctx.createBuffer(1, pcm.length, rate)
    b.copyToChannel(pcm, 0)
    this.buffers.set(id, b)
  }
}
export { LOOKAHEAD }
