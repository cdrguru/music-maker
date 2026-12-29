// The Animals pack: real animals, recorded, played from the keys. Takes the same messages as the other instruments, so the engine treats them alike.
// Each call: its file, the key that plays it as it was recorded, and how far it follows the keys. 1 plays a tune. Less keeps a growl a growl from one end of the keyboard to the other.
// Where a call has a clear note, its key is that note moved by whole octaves to sit near middle C.
export const CALLS = {
  bear: [
    ['bear-1', 60, 0.4],
    ['bear-3', 68.49, 0.6],
    ['bear-2', 68.28, 0.6],
  ],
  hedgehog: [
    ['hedgehog-1', 60, 0.5],
    ['hedgehog-2', 60, 0.5],
  ],
  owl: [
    ['owl-1', 61.81, 1],
    ['owl-2', 61.41, 1],
  ],
  walrus: [
    ['walrus-1', 60.39, 1],
    ['walrus-2', 59.5, 1],
  ],
  elephant: [
    ['elephant-1', 66.46, 1],
    ['elephant-2', 64.02, 1],
    ['elephant-3', 60, 0.5],
  ],
  whale: [
    ['whale-1', 63.92, 1],
    ['whale-2', 64, 1],
  ],
  parrot: [
    ['parrot-1', 58.51, 0.6],
    ['parrot-2', 68.07, 0.6],
    ['parrot-3', 68.19, 0.6],
  ],
  songbird: [
    ['songbird-1', 70.48, 1],
    ['songbird-2', 63.72, 1],
  ],
  wolf: [['wolf-1', 63.97, 1]],
  loon: [
    ['loon-1', 64.23, 1],
    ['loon-2', 64.23, 1],
  ],
  frog: [
    ['frog-1', 60, 1],
    ['frog-2', 60, 1],
  ],
  cat: [
    ['cat-1', 61.92, 1],
    ['cat-2', 59.95, 1],
  ],
}
export const ANIMALS = Object.keys(CALLS),
  FILES = Object.values(CALLS)
    .flat()
    .map(([f]) => `parlor/animals/${f}.mp3`)
const NAMES = {
  bear: /\bbears?\b/,
  hedgehog: /\bhedge ?hogs?\b/,
  owl: /\bowls?\b/,
  walrus: /\bwalrus(es)?\b/,
  elephant: /\belephants?\b/,
  whale: /\bwhales?\b/,
  parrot: /\b(parrots?|macaws?)\b/,
  songbird: /\b(song ?birds?|birds?|birdies?|thrush(es)?)\b/,
  wolf: /\b(wolf|wolves)\b/,
  loon: /\bloons?\b/,
  frog: /\b(frogs?|toads?)\b/,
  cat: /\b(cats?|kitt(y|ies|ens?))\b/,
}
export const animalIn = (t) => ANIMALS.find((a) => NAMES[a].test(t)) ?? null
// Speed that puts a call on a key. Past an octave and a half a call stops sounding like the animal, so it comes back by octaves and stays in tune.
export function speed(pitch, root, follow) {
  let d = (pitch - root) * follow
  if (follow === 1) while (Math.abs(d) > 18) d -= 12 * Math.sign(d)
  return 2 ** (Math.max(-18, Math.min(18, d)) / 12)
}

// Fetched and decoded the first time an animal is wanted, so nobody waits for them who does not ask.
export class Zoo {
  constructor(ctx, asset) {
    Object.assign(this, { ctx, asset, ready: new Map(), calls: new Map() })
  }
  load(animal) {
    if (!this.ready.has(animal))
      this.ready.set(
        animal,
        Promise.all(
          CALLS[animal].map(async ([f, root, follow]) => ({
            root,
            follow,
            buffer: await this.ctx.decodeAudioData(await this.asset(`parlor/animals/${f}.mp3`)),
          })),
        )
          .then((l) => {
            this.calls.set(animal, l)
            return l
          })
          .catch((e) => {
            this.ready.delete(animal)
            throw e
          }),
      )
    return this.ready.get(animal)
  }
}

// Plays once: one tap is the whole call, and the next note takes over, so a tune stays clear. Keeps going: it calls for as long as the key is down.
export class Animal {
  constructor(ctx, zoo, animal, sound) {
    Object.assign(this, {
      ctx,
      zoo,
      animal,
      sound,
      voices: new Map(),
      turn: 0,
      down: false,
      out: ctx.createGain(),
    })
    zoo.load(animal).catch(() => {})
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
    const calls = this.zoo.calls.get(this.animal)
    if (!calls) return
    const { ctx, sound: s } = this,
      now = ctx.currentTime,
      t = Math.max(time || 0, now),
      call = calls[this.turn++ % calls.length],
      src = ctx.createBufferSource(),
      env = ctx.createGain(),
      rel = ctx.createGain(),
      rate = speed(pitch, call.root, call.follow)
    // Whoever was let go makes room. Keys still held stay, so a chord is a chorus.
    for (const v of this.voices.values())
      if (v.gone !== null && v.gone <= t && v.t < t) this.release(v, t, 0.05)
    if (this.voices.size > 11) {
      const old = [...this.voices.values()].find((v) => v.t < t)
      if (old) this.release(old, t, 0.03)
    }
    src.buffer = call.buffer
    src.loop = !!s.hold
    src.playbackRate.value = rate
    const level = Math.max(0.04, gain ** 1.3),
      rise = s.attack > 0.012 ? s.attack : 0
    if (rise) {
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(level, t + rise)
    } else env.gain.setValueAtTime(level, t)
    src.connect(env).connect(rel).connect(this.out)
    src.start(t)
    const v = { id, t, src, rel, off: null, gone: null, held: false }
    this.voices.set(id, v)
    src.onended = () => this.drop(v)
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
    this.let(v, t)
  }
  let(v, t) {
    v.gone = t
    if (this.sound.hold) this.release(v, t + this.sound.rings, 0.07)
  }
  release(v, t, tau) {
    if (v.off !== null && v.off <= t) return
    v.off = t
    v.rel.gain.cancelScheduledValues(t)
    v.rel.gain.setTargetAtTime(0, t, tau)
    try {
      v.src.stop(t + tau * 7)
    } catch {}
  }
  pedal(down) {
    this.down = down
    if (!down)
      for (const v of this.voices.values())
        if (v.held) {
          v.held = false
          this.let(v, this.ctx.currentTime)
        }
  }
  cut(time) {
    for (const v of this.voices.values()) if (v.t < time - 0.001) this.release(v, time, 0.05)
  }
  flush() {
    const now = this.ctx.currentTime
    for (const v of [...this.voices.values()]) v.t > now ? this.end(v) : this.release(v, now, 0.07)
  }
  end(v) {
    try {
      v.src.stop()
    } catch {}
    this.drop(v)
  }
  drop(v) {
    if (this.voices.get(v.id) === v) this.voices.delete(v.id)
    v.rel.disconnect()
  }
  disconnect() {
    this.out.disconnect()
  }
}
