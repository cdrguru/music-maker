// The loop maker. Lengths, quantizing and repeating are pure; LoopMaker runs one recording against the beat clock.
import { newId } from '../../js/capture.js'
import { LOOKAHEAD } from '../../js/scheduler.js'

// A press just after a bar line means that line, unless you had already played on past it. Otherwise the loop runs on to the next one.
export function lengthFor(elapsed, kind, last = -1) {
  const unit = kind === 'fours' ? 4 : 1,
    x = elapsed / unit,
    whole = Math.floor(x),
    late = (x - whole) * unit
  return Math.min(
    16,
    Math.max(1, whole && late < (last > whole * unit - 0.03 ? 0.05 : 0.2) ? whole : whole + 1) * unit,
  )
}
// Eighths unless you are clearly playing sixteenths.
export function gridFor(notes) {
  if (!notes.length) return 0.5
  const miss = notes.map((n) => Math.abs(n.start - Math.round(n.start * 2) / 2))
  return miss.filter((m) => m > 0.17).length / miss.length > 0.15 ? 0.25 : 0.5
}
export const quantize = (notes, q) =>
  q.on
    ? notes.map((n) => ({
        ...n,
        start: n.start + (Math.round(n.start / q.grid) * q.grid - n.start) * q.strength,
      }))
    : notes.map((n) => ({ ...n }))
// Repeat a short layer until it fills the loop.
export function tile(notes, cell, total, bpb) {
  const out = [],
    L = total * bpb
  for (let c = 0; c < Math.ceil(total / cell); c++)
    for (const n of notes) {
      const start = n.start + c * cell * bpb
      if (start < L - 0.01)
        out.push({ ...n, id: `${n.id}.${c}`, start, dur: Math.min(n.dur, Math.max(0.05, cell * bpb)) })
    }
  return out.sort((a, b) => a.start - b.start || a.pitch - b.pitch)
}

export class LoopMaker {
  constructor({ session, engine, options, changed = () => {}, failed = () => {} }) {
    Object.assign(this, { session, engine, options, changed, failed, job: null })
  }
  get state() {
    const j = this.job
    return !j ? 'idle' : j.end !== null ? 'closing' : j.begun ? 'recording' : 'armed'
  }
  press() {
    const s = this.engine.scheduler,
      { arr } = this.session,
      o = this.options,
      j = this.job
    if (j) {
      if (!j.begun) return this.cancel()
      if (j.kind === 'round') return this.finishRound()
      if (j.end === null) {
        j.end =
          j.top +
          lengthFor(
            (s.beatAt(this.engine.ctx.currentTime) - j.top) / arr.bpb,
            o.lengths,
            Math.max(-1, ...j.notes.map((n) => n.start / arr.bpb)),
          ) *
            arr.bpb
        this.changed()
      }
      return
    }
    const L = arr.bars * arr.bpb
    let top = 0
    if (!s.playing) this.engine.play(arr, { countIn: o.countIn * arr.bpb })
    else {
      const e = s.timeline.at(-1),
        unit = arr.tracks.length ? L : arr.bpb,
        at = s.beatAt(this.engine.ctx.currentTime) - e.origin,
        k = Math.floor(at / unit)
      top = e.origin + (at - k * unit < 0.5 && at >= 0 ? k : Math.max(0, k + 1)) * unit
    }
    this.job = {
      kind: o.kind,
      top,
      end: null,
      begun: false,
      notes: [],
      open: new Map(),
      id: newId('layer'),
      group: newId('g'),
      instrument: this.engine.liveInstrument,
      number: 1 + Math.max(0, ...arr.tracks.filter((t) => t.kind === 'layer').map((t) => t.number)),
      bars: arr.bars,
      beat: null,
      grid: null,
      sent: 0,
    }
    this.changed()
  }
  cancel() {
    this.job = null
    this.changed()
  }
  note(e) {
    const j = this.job
    if (!j || e.beat === null) return
    if (!e.down) {
      const n = j.open.get(e.id)
      if (n) {
        n.dur = Math.max(0.05, e.beat - j.top - n.start)
        j.open.delete(e.id)
      }
      return
    }
    const start = e.beat - j.top
    if (start < -0.5 || (j.end !== null && e.beat > j.end - 0.12)) return
    const n = { id: newId('n'), start, dur: null, pitch: e.pitch, vel: e.vel }
    j.notes.push(n)
    j.open.set(e.id, n)
  }
  tick(beat) {
    const j = this.job
    if (!j) return
    if (beat === null) return this.cancel()
    const { bpb, bpm } = this.session.arr,
      lead = ((LOOKAHEAD + 0.13) * bpm) / 60
    if (!j.begun && beat >= j.top - 0.02) {
      j.begun = true
      this.changed()
    }
    if (j.kind === 'round') {
      const b = Math.floor(beat)
      if (b !== j.beat) {
        j.beat = b
        this.fold(beat)
      }
      return
    }
    if (j.begun && j.end === null && beat >= j.top + 16 * bpb - 1) {
      j.end = j.top + 16 * bpb
      this.changed()
    }
    if (j.end === null) return
    // First a copy that lands exactly on the loop top, then the finished notes in its place.
    if (!j.sent && beat >= j.end - lead) {
      if (!j.notes.length) return this.nothing()
      j.sent = 1
      j.grid = gridFor(j.notes)
      this.commit(beat, { at: j.end, origin: j.top })
    }
    if (j.sent === 1 && beat >= j.end + 0.5) {
      this.commit(beat, { inPlace: true })
      this.job = null
      this.changed()
    }
  }
  nothing() {
    this.job = null
    this.changed()
    this.failed('Nothing was played, so there is no loop.')
  }
  layer(notes, bars, beat) {
    const j = this.job
    return {
      id: j.id,
      number: j.number,
      instrument: j.instrument,
      bars,
      grid: j.grid,
      raw: notes.map((n) => ({ ...n, dur: n.dur ?? Math.max(0.1, beat - j.top - n.start) })),
    }
  }
  commit(beat, opts) {
    const j = this.job,
      { bpb } = this.session.arr
    try {
      this.session.edit([{ op: 'layer', layer: this.layer(j.notes, (j.end - j.top) / bpb, beat) }], {
        group: j.group,
        label: `Loop ${j.number}`,
        opts,
      })
    } catch (e) {
      this.job = null
      this.changed()
      this.failed(e.message)
    }
  }
  // Goes round: each note joins the loop shortly after you play it, and is heard on the next pass.
  fold(beat, all = false) {
    const j = this.job,
      L = j.bars * this.session.arr.bpb,
      ready = j.notes.filter((n) => all || (n.dur !== null && beat - j.top - n.start >= 0.75))
    if (!ready.length || (ready.length === j.sent && !all)) return
    j.grid ??= ready.length >= 6 ? gridFor(ready) : null
    const first = !j.sent
    j.sent = ready.length
    const notes = ready.map((n) => {
      const s = n.start < 0 ? n.start + L : n.start % L
      return { ...n, start: s, dur: Math.min(n.dur ?? 0.5, L) }
    })
    const keep = j.grid
    j.grid = keep ?? 0.5
    try {
      this.session.edit([{ op: 'layer', layer: this.layer(notes, j.bars, beat) }], {
        group: j.group,
        label: `Loop ${j.number}`,
        opts: { inPlace: true },
      })
    } catch (e) {
      this.failed(e.message)
    }
    j.grid = keep
    if (first) this.changed()
  }
  finishRound() {
    const s = this.engine.scheduler,
      beat = s.beatAt(this.engine.ctx.currentTime)
    if (!this.job.notes.length) return this.nothing()
    this.fold(beat, true)
    this.job = null
    this.changed()
  }
}
