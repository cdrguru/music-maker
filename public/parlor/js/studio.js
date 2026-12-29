// Calliope's sound: the shared engine with a recorded piano, tone controls, modulators on what you play, and a band that can fade.
import { Engine } from '../../js/engine.js'
import { INSTRUMENTS } from '../../js/catalog.js'
import { freq } from '../../js/theory.js'
import { Sampler, BANK, bankPitch } from './sampler.js'
import { Animal, Zoo } from './animals.js'
import { Fx } from './fx.js'
import { soundFor, isPiano, isAnimal, LEVEL } from './packs.js'
import { able, AUDIO } from './take.js'

// A live drum kit across the keyboard: the same drum on the same key in every octave.
const KIT = [36, 37, 45, 39, 38, 42, 42, 46, 50, 49, 51, 70]
export const drumKey = (p) => KIT[((p % 12) + 12) % 12]

export class Studio extends Engine {
  constructor() {
    super()
    this.liveInstrument = 'concert_grand'
    this.sounds = {}
    this.bank = new Map()
    this.copies = new Map()
    this.extra = {}
    this.onNote = null
    this.onTick = null
  }
  sound(ins) {
    return (this.sounds[ins] ??= soundFor(ins))
  }

  // From the server the files sit one folder up. In the gift file they are inside the page.
  url(path) {
    const box = globalThis.PARLOR_ASSETS
    if (!box) return path.startsWith('parlor/') ? path.slice(7) : `../${path}`
    if (!box[path]) throw Error(`${path} is missing from this file.`)
    return `data:text/javascript;base64,${box[path]}` // a page opened from disk may not load a worklet from a blob
  }
  async asset(path) {
    const box = globalThis.PARLOR_ASSETS
    return box
      ? box[path]
        ? bytes(box[path]).buffer
        : Promise.reject(Error(`${path} is missing from this file.`))
      : super.asset(path)
  }

  async wire() {
    this.lift()
    const { ctx } = this
    await ctx.audioWorklet.addModule(this.url('parlor/js/voices-worklet.js'))
    await Promise.all(
      BANK.map(async (n) =>
        this.bank.set(
          bankPitch(n),
          await ctx.decodeAudioData(await this.asset(`parlor/piano/${n}.mp3`)),
        ),
      ),
    )
    this.zoo = new Zoo(ctx, (path) => this.asset(path))
    this.liveIn = ctx.createGain()
    this.bandBus = ctx.createGain()
    this.bandBus.connect(this.master)
    this.fx = new Fx(ctx, this.liveIn, this.master)
    this.liveMeter = ctx.createAnalyser()
    this.liveMeter.fftSize = 2048
    this.liveIn.connect(this.liveMeter)
    this.clickGain.gain.value = this.clickLevel ?? 0.35
  }
  out(id) {
    return id === 'live'
      ? this.liveIn
      : id === 'answer' || id === 'animal'
        ? this.master
        : id === 'shimmer'
          ? this.fx.shimmerIn
          : this.bandBus
  }

  // One player: a source, then the tone controls, then level, pan and room.
  node(id, instrument) {
    const map = id === 'answer' || id === 'shimmer' || id === 'animal' ? null : this.nodes,
      old = map ? map.get(id) : this.extra[id]
    if (old?.instrument === instrument) return old
    const { ctx } = this,
      ins = INSTRUMENTS[instrument],
      sound = this.sound(instrument),
      G = () => ctx.createGain()
    let w, raw
    if (ins.source === 'sampler') {
      const s = new Sampler(ctx, this.bank, sound)
      w = s.out
      raw = (m) => s.post(m)
    } else if (ins.source === 'animal') {
      const s = new Animal(ctx, this.zoo, ins.animal, sound)
      w = s.out
      raw = (m) => s.post(m)
    } else {
      const o = { numberOfInputs: 0, outputChannelCount: [2] }
      w =
        ins.source === 'voices'
          ? new AudioWorkletNode(ctx, 'parlor-voices', { ...o, processorOptions: { voice: ins.voice } })
          : new AudioWorkletNode(ctx, 'mm-instrument', {
              ...o,
              processorOptions: {
                module: this.modules.get(ins.wasm),
                params: ins.params,
                drums: ins.role === 'drums',
              },
            })
      raw = (m) => w.port.postMessage(m)
    }
    const trim = G(),
      swell = G(),
      body = ctx.createBiquadFilter(),
      top = ctx.createBiquadFilter(),
      loud = G(),
      gain = G(),
      pan = ctx.createStereoPanner(),
      send = G(),
      meter = ctx.createAnalyser()
    trim.gain.value = ins.gain
    meter.fftSize = 1024
    body.type = 'lowshelf'
    body.frequency.value = 260
    top.type = 'lowpass'
    top.frequency.value = 20000
    top.Q.value = 0.2
    const amp = ins.drive ? this.amp(ins.drive) : null
    if (amp) w.connect(amp.in)
    ;(amp?.out ?? w)
      .connect(trim)
      .connect(swell)
      .connect(body)
      .connect(top)
      .connect(loud)
      .connect(gain)
      .connect(pan)
      .connect(this.out(id))
    pan.connect(send).connect(this.reverbIn)
    pan.connect(meter)
    const n = {
      w,
      gain,
      pan,
      send,
      meter,
      instrument,
      hand: amp?.out.gain,
      until: 0,
      swell,
      body,
      top,
      loud,
      raw,
      open: new Set(),
    }
    n.post = (m) => this.shape(n, ins, sound, m)
    if (old) {
      n.gain.gain.value = old.gain.gain.value
      n.pan.pan.value = old.pan.pan.value
      this.retire(old)
    }
    this.tone(n)
    map ? map.set(id, n) : (this.extra[id] = n)
    return n
  }
  // An amp and its speaker: thin the lows, push it until it breaks up, then take off the fizz a speaker would not play.
  amp(drive) {
    const { ctx } = this,
      F = (type, f, q, g = 0) => {
        const b = ctx.createBiquadFilter()
        b.type = type
        b.frequency.value = f
        b.Q.value = q
        b.gain.value = g
        return b
      }
    const thin = F('highpass', 130, 0.7),
      push = ctx.createGain(),
      shape = ctx.createWaveShaper(),
      curve = new Float32Array(2049)
    for (let i = 0; i < 2049; i++) {
      const v = i / 1024 - 1,
        a = Math.abs(v),
        gate = a / (a + 0.012)
      curve[i] = Math.tanh(v * 5) * gate
    }
    push.gain.value = drive
    shape.curve = curve
    shape.oversample = '4x'
    const low = F('peaking', 115, 0.9, 5),
      mid = F('peaking', 750, 0.8, -4),
      bite = F('peaking', 2300, 0.9, 3),
      cab = F('lowpass', 4600, 0.7),
      cab2 = F('lowpass', 6000, 0.6),
      level = ctx.createGain(),
      out = ctx.createGain()
    level.gain.value = 0.12
    thin
      .connect(push)
      .connect(shape)
      .connect(low)
      .connect(mid)
      .connect(bite)
      .connect(cab)
      .connect(cab2)
      .connect(level)
      .connect(out)
    return { in: thin, out }
  }
  // Starts in, Rings for and Plays once, for instruments that do not have them built in.
  shape(n, ins, s, m) {
    if (ins.source === 'sampler' || ins.source === 'animal' || m.type !== 'at' || m.kind === 'cut')
      return n.raw(m)
    const now = this.ctx.currentTime,
      t = Math.max(m.time || 0, now)
    if (n.hand) this.mute(n, m.kind === 'on', m.kind === 'on' ? t : t + (s.hold ? s.rings : 0))
    if (m.kind === 'on') {
      if (!n.open.size && !ins.voice && s.attack > 0.012) {
        const g = n.swell.gain
        g.cancelScheduledValues(t)
        g.setValueAtTime(0.0001, t)
        g.linearRampToValueAtTime(1, t + s.attack)
      }
      n.open.add(m.id)
      n.raw(m)
      if (!s.hold) n.raw({ type: 'at', kind: 'off', time: t + 0.22 + s.rings, id: m.id })
    } else {
      n.open.delete(m.id)
      if (s.hold) n.raw(s.rings > 0.01 && !ins.voice ? { ...m, time: t + s.rings } : m)
    }
  }
  // An amp keeps a string loud long after it is let go, so the hand that stops the string is played here too.
  mute(n, on, t) {
    const g = n.hand
    if (on) {
      g.cancelScheduledValues(t)
      g.setValueAtTime(1, t)
      return
    }
    n.until = Math.max(n.until, t)
    if (n.open.size <= 1) g.setTargetAtTime(0, n.until, 0.014)
  }
  tone(n) {
    const s = this.sound(n.instrument),
      ins = INSTRUMENTS[n.instrument],
      t = this.ctx.currentTime,
      to = (p, v) => p.setTargetAtTime(v, t, 0.02)
    to(n.loud.gain, 10 ** ((LEVEL[n.instrument] ?? 0) / 20) * (s.loudness / 75) ** 1.7)
    to(n.send.gain, ins.send * (s.room / 30) ** 1.3)
    if (isPiano(n.instrument)) {
      to(n.body.gain, (s.warmth / 50) * 9)
      n.top.type = 'highshelf'
      n.top.frequency.value = 2200
      to(n.top.gain, (s.brightness / 50) * (s.brightness > 0 ? 11 : 5))
    } else {
      to(n.top.frequency, s.brightness >= 99.5 ? 20000 : 220 * 2 ** (s.brightness / 16))
      if (s.attack <= 0.012 || isAnimal(n.instrument)) to(n.swell.gain, 1)
      if (ins.source === 'voices')
        n.raw({
          type: 'set',
          values: {
            ...(s.attack > 0.012 || ins.voice !== 'choir' ? { attack: s.attack } : { attack: 0.35 }),
            release: (ins.voice === 'choir' ? 0.7 : 0.18) + s.rings,
          },
        })
    }
  }
  setSound(ins, patch) {
    Object.assign(this.sound(ins), patch)
    if (this.ctx)
      for (const n of [...this.nodes.values(), ...Object.values(this.extra)])
        if (n?.instrument === ins) this.tone(n)
  }
  // The animals are fetched when they are first wanted. Anything that is about to play one waits here.
  async ready(id) {
    const { animal } = INSTRUMENTS[id]
    if (animal && this.ctx) await this.zoo.load(animal)
  }
  // One animal, once, over whatever is playing. The keys keep their sound. No answer means the sound is not on yet.
  async callOut(id) {
    if (!this.ctx) return false
    await this.ready(id)
    const n = this.node('animal', id),
      k = this.seq++
    n.gain.gain.value = 0.9
    n.post({ type: 'at', kind: 'on', time: 0, id: k, pitch: 60, gain: 0.8 })
    n.post({ type: 'at', kind: 'off', time: 0, id: k })
    return true
  }
  setLiveInstrument(id) {
    this.liveInstrument = id
    if (!this.ctx) return
    for (const k of [...this.active.keys()]) this.liveOff(k)
    this.node('live', id)
    for (const k of ['answer', 'shimmer']) if (this.extra[k]) this.node(k, id)
    if (this.livePedal) this.nodes.get('live').post({ type: 'param', id: 14, value: 1 })
  }

  // Extra notes some modulators add. They go straight to the instrument, never through the song.
  liveOn(key, pitch, vel, perfTime) {
    if (!this.ctx || !this.nodes.has('live')) return
    const drums = INSTRUMENTS[this.liveInstrument].role === 'drums',
      p = drums ? drumKey(pitch) : pitch
    super.liveOn(key, p, vel, perfTime)
    const id = this.active.get(key).id,
      copies = [],
      add = (node, q, v, wait = 0) => {
        if (q < 21 || q > 108) return
        const n = this.node(node, this.liveInstrument),
          k = this.seq++
        n.post({
          type: 'at',
          kind: 'on',
          time: wait ? this.ctx.currentTime + wait : 0,
          id: k,
          pitch: q,
          freq: freq(q),
          gain: Math.min(1, v / 127),
        })
        copies.push({ n, k, wait })
      }
    if (this.fx.on.pile && !drums) {
      const a = this.fx.level('pile')
      add('live', p + 12, vel * a)
      add('live', p - 12, vel * a)
      if (a > 0.6) add('live', p + 19, vel * a * 0.6)
    }
    if (this.fx.on.shimmer && !drums) {
      const a = this.fx.level('shimmer')
      add('shimmer', p + 12, vel * a)
      add('shimmer', p + 24, vel * a * 0.7)
    }
    if (this.fx.on.answer)
      add(
        'answer',
        drums ? p : p + 12,
        vel * (0.35 + this.fx.level('answer') * 0.6),
        120 / this.scheduler.bpm,
      )
    if (copies.length) this.copies.set(key, copies)
    this.onNote?.({
      down: true,
      key,
      id,
      pitch: p,
      vel,
      beat: this.scheduler.playing ? this.beatNow(perfTime) : null,
    })
  }
  liveOff(key, perfTime) {
    const a = this.active.get(key)
    if (!a) return
    super.liveOff(key, perfTime)
    for (const { n, k, wait } of this.copies.get(key) ?? [])
      n.post({ type: 'at', kind: 'off', time: wait ? this.ctx.currentTime + wait : 0, id: k })
    this.copies.delete(key)
    this.onNote?.({
      down: false,
      key,
      id: a.id,
      pitch: a.pitch,
      beat: this.scheduler.playing ? this.beatNow(perfTime) : null,
    })
  }
  setMod(id, on, amount) {
    this.fx.set(id, on, amount)
    if (id === 'answer' && this.fx.on.answer) {
      const n = this.node('answer', this.liveInstrument)
      n.gain.gain.value = 0.8
      n.pan.pan.value = 0.35
    }
    if (id === 'shimmer' && this.fx.on.shimmer) this.node('shimmer', this.liveInstrument)
  }

  tick() {
    super.tick()
    if (!this.ctx) return
    const s = this.scheduler,
      bpm = s.bpm,
      now = this.ctx.currentTime
    this.fx?.pump(
      s.playing
        ? { beat: s.beatAt(now), timeAt: (b) => s.timeAt(b), bpm }
        : { beat: (now * bpm) / 60, timeAt: (b) => (b * 60) / bpm, bpm },
    )
    this.onTick?.(s.playing ? s.beatAt(now) : null)
  }
  // Fade the band but not the player.
  fadeBand(seconds) {
    const g = this.bandBus.gain,
      t = this.ctx.currentTime
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(0.0001, t + seconds)
  }
  bandUp() {
    if (this.bandBus) {
      const g = this.bandBus.gain,
        t = this.ctx.currentTime
      g.cancelScheduledValues(t)
      g.setTargetAtTime(this.bandLevel ?? 1, t, 0.03)
    }
  }
  // Turn the band down while someone is talking to Kai.
  duck(on, to = 0.3) {
    const level = on ? to : 1
    if (level === (this.bandLevel ?? 1)) return
    this.bandLevel = level
    if (this.bandBus && !this.fadingTo) this.bandUp()
  }
  setClick(v) {
    this.clickLevel = 0.7 * (v / 100) ** 1.5
    if (this.ctx) this.clickGain.gain.setTargetAtTime(this.clickLevel, this.ctx.currentTime, 0.02)
  }
  // Two hands on one fader: the Studio's whole song loudness, and the Sing screen's Music slider. The dip for talking is on the band alone, so none of them undoes another.
  setMaster(v) {
    this.songLevel = v
    this.lift()
  }
  setMusic(v) {
    this.musicLevel = (v / 100) ** 1.6
    this.lift()
  }
  lift() {
    if (this.ctx)
      this.master.gain.setTargetAtTime(
        0.55 * (this.songLevel ?? 1) * (this.musicLevel ?? 1),
        this.ctx.currentTime,
        0.03,
      )
  }
  panic() {
    super.panic()
    for (const n of Object.values(this.extra)) n.post({ type: 'panic' })
    this.copies.clear()
    this.fx?.hush()
    this.bandUp()
  }

  // The red button: records what you hear.
  startTape() {
    const dest = this.ctx.createMediaStreamDestination()
    this.gate.connect(dest)
    const type = able(AUDIO),
      rec = new MediaRecorder(dest.stream, type ? { mimeType: type, audioBitsPerSecond: 192000 } : {}),
      parts = []
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data)
    rec.start(1000)
    this.tape = { rec, dest, type: rec.mimeType, parts, from: this.ctx.currentTime }
  }
  stopTape() {
    const t = this.tape
    this.tape = null
    return new Promise((ok) => {
      t.rec.onstop = () => {
        this.gate.disconnect(t.dest)
        ok({
          blob: new Blob(t.parts, { type: t.type }),
          ext: t.type.includes('mp4') ? 'm4a' : 'webm',
          seconds: this.ctx.currentTime - t.from,
        })
      }
      t.rec.stop()
    })
  }
}
export function bytes(b64) {
  const s = atob(b64),
    a = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i)
  return a
}
