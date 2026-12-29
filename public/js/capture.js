// Turning key and pedal events into a take. Times are in beats and are never rounded.
let seq = 0
export const newId = (p) => `${p}-${Date.now().toString(36)}${(seq++).toString(36)}`

export class Capture {
  constructor({ startBeat, beats, bpb, bpm, early = 0.5, pedalDown = false }) {
    Object.assign(this, { startBeat, beats, bpb, bpm, early })
    this.notes = []
    this.pedal = []
    this.held = new Map() // key -> note
    this.pedalDown = pedalDown
    if (pedalDown) this.pedal.push({ beat: -early, down: true })
  }
  get endBeat() {
    return this.startBeat + this.beats
  }
  noteOn(key, pitch, vel, beat) {
    this.noteOff(key, beat) // a second note-on without a note-off is a repeated note
    const start = beat - this.startBeat
    if (start < -this.early || start >= this.beats) return
    const n = { id: newId('n'), start, dur: 0, pitch, vel }
    this.notes.push(n)
    this.held.set(key, n)
  }
  noteOff(key, beat) {
    const n = this.held.get(key)
    if (!n) return
    n.dur = Math.max(0.02, beat - this.startBeat - n.start)
    this.held.delete(key)
  }
  setPedal(down, beat) {
    if (down === this.pedalDown) return
    this.pedalDown = down
    this.pedal.push({ beat: beat - this.startBeat, down })
  }
  releaseAll(beat) {
    for (const k of [...this.held.keys()]) this.noteOff(k, beat)
    this.setPedal(false, beat)
  }
  get anyHeld() {
    return this.held.size > 0
  }
  toTake(nowBeat, extra = {}) {
    const now = nowBeat - this.startBeat
    const held = new Set(this.held.values())
    const notes = this.notes
      .map((n) => ({ ...n, dur: held.has(n) ? Math.max(0.05, now - n.start) : n.dur }))
      .sort((a, b) => a.start - b.start || a.pitch - b.pitch)
    const take = {
      id: newId('take'),
      bars: Math.round(this.beats / this.bpb),
      bpb: this.bpb,
      bpm: this.bpm,
      notes,
      pedal: this.pedal.map((p) => ({ ...p })),
      ...extra,
    }
    return withSustain(take)
  }
}

// `dur` is how long the key was down. `sus` is how long the note sounded once the pedal is counted.
export function withSustain(take) {
  const L = take.bars * take.bpb
  const spans = []
  let down = null
  for (const p of [...take.pedal].sort((a, b) => a.beat - b.beat)) {
    if (p.down && down === null) down = p.beat
    else if (!p.down && down !== null) {
      spans.push([down, p.beat])
      down = null
    }
  }
  if (down !== null) spans.push([down, L])
  const notes = take.notes.map((n) => {
    const end = n.start + n.dur
    const s = spans.find(([a, b]) => end >= a && end < b)
    let stop = s ? Math.max(end, Math.min(s[1], Math.max(L, end))) : end
    const again = take.notes.find(
      (m) => m !== n && m.pitch === n.pitch && m.start > n.start + 1e-6 && m.start < stop,
    )
    if (again) stop = Math.max(n.start + 0.02, Math.min(stop, again.start))
    return { ...n, sus: stop - n.start }
  })
  return { ...take, notes }
}

// Quantize is a view. The take keeps its original timing, so turning it off restores it exactly.
export function quantized(take, q) {
  if (!take || !q?.on) return take?.notes ?? []
  const g = q.grid ?? 0.5
  return take.notes.map((n) => {
    const target = Math.round(n.start / g) * g
    return { ...n, start: n.start + (target - n.start) * (q.strength ?? 1) }
  })
}

// What the band listens for: accents, swing, register, and where the right hand is busy.
export function feel(take) {
  const beats = take.bars * take.bpb
  const accents = new Array(beats * 2).fill(0)
  const busy = new Array(beats).fill(0)
  const off = []
  for (const n of take.notes) {
    const pos = Math.max(0, n.start)
    const f = pos - Math.floor(pos)
    const onOff = f > 0.36 && f < 0.8
    const slot = f >= 0.8 ? (Math.floor(pos) + 1) * 2 : Math.floor(pos) * 2 + (onOff ? 1 : 0)
    accents[slot % accents.length] += n.vel / 127
    if (n.pitch >= 60) busy[Math.min(beats - 1, Math.floor(pos))] += 1
    if (onOff) off.push(f)
  }
  const mean = off.length ? off.reduce((a, b) => a + b, 0) / off.length : 0.5
  const max = Math.max(1e-6, ...accents)
  const highs = take.notes
    .filter((n) => n.pitch >= 60)
    .map((n) => n.pitch)
    .sort((a, b) => a - b)
  return {
    accents: accents.map((a) => a / max),
    busy,
    swing: off.length >= 3 && mean > 0.57 ? Math.min(0.7, mean) : 0.5,
    swingHeard: off.length >= 3,
    rightHand: highs.length
      ? [highs[Math.floor(highs.length * 0.1)], highs[Math.floor(highs.length * 0.9)]]
      : null,
    loudness: take.notes.length
      ? take.notes.reduce((a, n) => a + n.vel, 0) / take.notes.length / 127
      : 0.6,
  }
}
