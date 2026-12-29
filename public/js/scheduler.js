// One musical clock. Pure logic: time comes in through now(), sound goes out through the sink.
import { audible } from './session.js'
import { quantized } from './capture.js'
import { freq } from './theory.js'

export const LOOKAHEAD = 0.12
const EPS = 1e-7
const lower = (list, x) => list.find((e) => e.beat > x + EPS)

export class Scheduler {
  // sink: { on(trackId, {time, off, pitch, vel, id}), cut(trackIds|null, time), flush(), click(time, strong), loop(id, time, offsetSec), stopLoop(id, time) }
  constructor(now, sink, emit = () => {}) {
    Object.assign(this, { now, sink, emit })
    this.playing = false
    this.rate = 1
    this.latest = null
    this.timeline = []
    this.marks = []
    this.metronome = false
    this.lesson = null
    this.noteSeq = 1
    this.rec = null
    this.loopPass = new Map()
  }
  get bpm() {
    return this.active?.bpm ?? this.latest?.bpm ?? 90
  }
  timeAt(b) {
    return this.anchorTime + ((b - this.anchorBeat) * 60) / this.speed
  }
  beatAt(t) {
    return this.playing ? this.anchorBeat + ((t - this.anchorTime) * this.speed) / 60 : 0
  }
  anchor(beat, time, bpm, rate = this.rate) {
    this.anchorBeat = beat
    this.anchorTime = time
    this.rate = rate
    this.speed = bpm * rate
  }
  get entry() {
    return this.timeline[0]
  }

  start(arr, { beat = 0, countIn = 0 } = {}) {
    this.reset()
    this.latest = arr
    this.playing = true
    this.anchor(beat - countIn, this.now() + 0.06, arr.bpm, 1)
    this.schedBeat = beat - countIn
    this.active = arr
    this.timeline = [{ beat: beat - countIn, arr, origin: beat }]
  }
  reset() {
    this.sink.flush()
    this.playing = false
    this.lesson = null
    this.timeline = []
    this.marks = []
    this.rec = null
    this.loopPass.clear()
    this.rate = 1
  }
  stop() {
    this.reset()
  }

  position(t = this.now()) {
    if (!this.playing) return null
    const b = this.beatAt(t)
    if (this.lesson) {
      const ph = this.phaseAt(b)
      return {
        beat: b,
        lesson: true,
        phase: ph.type,
        inLoop:
          ph.type === 'count' ? this.lesson.from : this.lesson.from + ((b - ph.start) % this.lesson.len),
        count: ph.type === 'count' ? Math.floor(b - ph.start) + 1 : null,
      }
    }
    let e = this.timeline[0]
    for (const x of this.timeline) if (x.beat <= b) e = x
    if (this.rec && b < this.rec.endBeat)
      return {
        beat: b,
        recording: true,
        countIn: b < this.rec.startBeat ? Math.ceil(this.rec.startBeat - b) : 0,
        inLoop: b - this.rec.startBeat,
      }
    const L = e.arr.bars * e.arr.bpb
    return {
      beat: b,
      inLoop: b < e.origin ? 0 : (((b - e.origin) % L) + L) % L,
      pass: Math.floor((b - e.origin) / L),
      bar: Math.floor((b - e.origin) / e.arr.bpb),
    }
  }
  nextBarBeat() {
    const e = this.timeline.at(-1),
      bpb = e.arr.bpb
    const from = Math.max(this.schedBeat, this.beatAt(this.now() + LOOKAHEAD))
    if (this.timeline.length > 1 && this.timeline.at(-1).beat >= from - EPS)
      return this.timeline.at(-1).beat // share the bar already queued
    return Math.max(e.origin, e.origin + Math.ceil((from - e.origin) / bpb - 1e-6) * bpb)
  }
  // Accept an arrangement. It is heard from the next bar line still ahead of the scheduler.
  accept(arr, opts = {}) {
    this.latest = arr
    if (!this.playing || this.lesson) return { beat: null, seconds: 0, waiting: !!this.lesson }
    if (this.rec && !opts.finishRecording) return { beat: null, seconds: 0, waiting: true }
    // Swap the notes of what is already playing. Nothing is cut, so ringing notes carry on.
    if (opts.inPlace) {
      const e = this.timeline.at(-1)
      if (this.active === e.arr) this.active = arr
      e.arr = arr
      return { beat: this.schedBeat, seconds: 0 }
    }
    // Land at a chosen beat with a chosen loop top, or straight away if that beat has gone by.
    if (opts.at !== undefined) {
      const beat = Math.max(opts.at, this.schedBeat),
        cur = this.timeline.filter((e) => e.beat < beat - EPS)
      this.timeline = [
        ...(cur.length ? cur : [{ ...this.timeline[0], beat: beat - 1 }]),
        { beat, arr, origin: opts.origin ?? opts.at },
      ]
      return { beat, bar: 0, seconds: Math.max(0, this.timeAt(beat) - this.now()) }
    }
    if (opts.immediate) {
      // A finished take replaces its own provisional copy in place. The band, if any, joins at the next bar.
      const e = this.timeline[0]
      e.arr = arr.tracks.length ? { ...arr, tracks: [] } : arr
      this.timeline.length = 1
      this.active = e.arr
      if (!arr.tracks.length) return { beat: this.schedBeat, seconds: 0 }
    }
    const beat = this.nextBarBeat()
    const cur = this.timeline.filter((e) => e.beat < beat - EPS)
    const base = cur.at(-1)
    // A changed form starts again from its top; otherwise the loop carries on in place.
    const alike = (e) =>
      e && e.arr.bars === arr.bars && e.arr.bpb === arr.bpb && e.arr.take?.id === arr.take?.id
    const queued = this.timeline.find((e) => Math.abs(e.beat - beat) < EPS) // a loop top already chosen for this bar is kept
    this.timeline = [
      ...cur,
      { beat, arr, origin: alike(queued) ? queued.origin : alike(base) ? base.origin : beat },
    ]
    return {
      beat,
      bar: Math.floor((beat - base.origin) / arr.bpb),
      seconds: Math.max(0, this.timeAt(beat) - this.now()),
    }
  }
  get queued() {
    const b = this.beatAt(this.now())
    return this.playing && !this.lesson ? this.timeline.filter((e) => e.beat > b) : []
  }

  // Recording: count-in, then `beats` of capture. The top of the loop is scheduled before the last bar has ended.
  record({ arr, beats, countIn, provisional, onEnd }) {
    this.start({ ...arr, take: null, tracks: [], loops: [] }, { beat: 0, countIn })
    this.rec = { startBeat: 0, endBeat: beats, bpb: arr.bpb, provisional, onEnd, looped: false }
    return this.rec
  }
  finishAtBar() {
    if (!this.rec || this.rec.looped) return false
    const r = this.rec,
      b = this.beatAt(this.now() + LOOKAHEAD)
    if (b < 0) return false
    const end = Math.max(1, Math.ceil(b / r.bpb)) * r.bpb
    if (end < r.endBeat) r.endBeat = end
    return r.endBeat
  }

  startLesson({ from, len, tracks, speed, bpb, bpm, phases, arr }) {
    const t = this.now() + LOOKAHEAD
    this.sink.flush()
    this.playing = true
    this.rec = null
    this.timeline = [{ beat: 0, arr: arr ?? this.latest, origin: 0 }]
    this.loopPass.clear()
    this.anchor(0, t, bpm, speed)
    this.schedBeat = 0
    this.lesson = {
      from,
      len,
      tracks,
      bpb,
      phases: phases.map((p) => ({ type: p, len: p === 'count' ? bpb : len })),
      sent: -1,
    }
    this.lesson.cycle = this.lesson.phases.reduce((a, p) => a + p.len, 0)
  }
  phaseAt(b) {
    const l = this.lesson,
      cyc = Math.max(0, Math.floor((b + EPS) / l.cycle))
    let s = cyc * l.cycle
    for (let i = 0; i < l.phases.length; i++) {
      const p = l.phases[i]
      if (b + EPS < s + p.len)
        return { ...p, start: s, end: s + p.len, index: cyc * l.phases.length + i }
      s += p.len
    }
    return { ...l.phases.at(-1), start: s - l.phases.at(-1).len, end: s, index: 0 }
  }

  pump() {
    if (!this.playing) return
    const horizon = this.beatAt(this.now() + LOOKAHEAD)
    let guard = 0
    while (this.playing && this.schedBeat < horizon - EPS && guard++ < 512) {
      if (this.lesson) this.lessonWindow(horizon)
      else this.bandWindow(horizon)
    }
    if (this.rec?.looped && this.beatAt(this.now()) >= this.rec.endBeat + 0.15) this.rec.onEnd()
    const b = this.beatAt(this.now())
    while (this.timeline.length > 1 && this.timeline[1].beat <= Math.min(b, this.schedBeat))
      this.timeline.shift()
  }

  bandWindow(horizon) {
    const b0 = this.schedBeat
    if (this.rec && !this.rec.looped && b0 >= this.rec.endBeat - EPS) {
      this.rec.looped = true
      const arr = this.rec.provisional()
      if (arr) {
        this.timeline = [{ beat: this.rec.endBeat, arr, origin: this.rec.endBeat }]
        this.latest = arr
      }
    }
    let e = this.timeline[0]
    for (const x of this.timeline) if (x.beat <= b0 + EPS) e = x
    const arr = e.arr
    if (arr !== this.active) {
      const t = this.timeAt(b0)
      this.sink.cut(changed(this.active, arr), t)
      if (arr.bpm !== this.active.bpm) this.anchor(b0, t, arr.bpm)
      this.active = arr
      this.emit('landed', { beat: b0, time: t, arr })
      horizon = this.anchorBeat + ((this.now() + LOOKAHEAD - this.anchorTime) * this.speed) / 60
      if (horizon <= b0) horizon = b0 + 1e-4
    }
    let b1 = Math.min(horizon, lower(this.timeline, b0)?.beat ?? Infinity, Math.floor(b0 + EPS) + 1)
    if (this.rec && !this.rec.looped) b1 = Math.min(b1, this.rec.endBeat)
    const L = arr.bars * arr.bpb
    if (this.rec && !this.rec.looped ? true : this.metronome)
      if (Math.abs(b0 - Math.round(b0)) < 1e-6)
        this.sink.click(
          this.timeAt(Math.round(b0)),
          (((Math.round(b0) - e.origin) % arr.bpb) + arr.bpb) % arr.bpb === 0,
        )
    const a = audible(arr)
    if (b1 > e.origin) {
      if (a.take) this.emitNotes('take', arr, quantized(arr.take, arr.quantize), b0, b1, e, L, true)
      for (const t of a.tracks) this.emitNotes(t.id, arr, t.notes, b0, b1, e, L, false)
      this.runLoops(a.loops, b0, e, L)
    }
    this.schedBeat = b1
  }
  // With a form, each pass is a section: who plays, and how strongly.
  section(arr, k) {
    return arr.form?.length
      ? arr.form[((k % arr.form.length) + arr.form.length) % arr.form.length]
      : null
  }
  emitNotes(id, arr, notes, b0, b1, e, L, isTake) {
    for (const n of notes) {
      const dur = isTake ? (n.sus ?? n.dur) : n.dur
      // Notes ahead of the downbeat have negative starts: early on every pass, except the first, which starts at the top.
      if (n.start < 0 && Math.abs(b0 - e.origin) < EPS && e.beat >= e.origin - EPS)
        this.play(id, n, b0, dur + n.start)
      const k = Math.max(0, Math.ceil((b0 - e.origin - n.start) / L - EPS))
      for (let i = k, at = e.origin + n.start + k * L; at < b1 - EPS; i++, at += L)
        if (at >= b0 - EPS) {
          const s = isTake ? null : this.section(arr, i)
          if (s && !s.parts.includes(id)) continue
          this.play(
            id,
            s && s.level !== 1
              ? { ...n, vel: Math.max(1, Math.min(127, Math.round(n.vel * s.level))) }
              : n,
            at,
            dur,
          )
        }
    }
  }
  play(id, n, beat, dur) {
    const time = this.timeAt(beat)
    this.sink.on(id, {
      time,
      off: this.timeAt(beat + Math.max(0.02, dur)),
      pitch: n.pitch,
      vel: n.vel,
      id: this.noteSeq++,
      freq: freq(n.pitch),
      noteId: n.id,
      beat,
    })
  }
  runLoops(loops, b0, e, L) {
    const pass = Math.floor((b0 - e.origin) / L + EPS),
      live = new Set(loops.map((l) => l.id))
    for (const [id] of this.loopPass)
      if (!live.has(id)) {
        this.sink.stopLoop(id, this.timeAt(b0))
        this.loopPass.delete(id)
      }
    // Mic loops run every pass. Voices take turns: the DJ, then the rap for its passes, then the hook.
    const turns = vocalTurns(loops, pass, this.active.form)
    for (const l of loops) {
      const v = l.vocal ? turns.find((x) => x.id === l.id) : null
      if (l.vocal && !v) {
        if (this.loopPass.has(l.id)) {
          this.sink.stopLoop(l.id, this.timeAt(b0))
          this.loopPass.delete(l.id)
        }
        continue
      }
      const sec = this.section(this.active, pass)
      if (!l.vocal && sec && !sec.parts.includes(l.id)) {
        if (this.loopPass.delete(l.id)) this.sink.stopLoop(l.id, this.timeAt(b0))
        continue
      }
      const first = pass - (v?.into ?? 0),
        key = `${e.origin}:${first}`
      if (this.loopPass.get(l.id) === key) continue
      this.loopPass.set(l.id, key)
      this.sink.loop(l.id, this.timeAt(b0), ((b0 - e.origin - first * L) * 60) / this.speed)
    }
  }
  lessonWindow(horizon) {
    const l = this.lesson,
      b0 = this.schedBeat,
      ph = this.phaseAt(b0)
    if (ph.index !== l.sent) {
      l.sent = ph.index
      this.emit('phase', { ...ph, startTime: this.timeAt(ph.start), endTime: this.timeAt(ph.end) })
    }
    const b1 = Math.min(horizon, ph.end, Math.floor(b0 + EPS) + 1)
    if (Math.abs(b0 - Math.round(b0)) < 1e-6 && !l.quiet)
      this.sink.click(
        this.timeAt(b0),
        Math.round(b0 - ph.start) % l.bpb === 0,
        ph.type === 'listen' ? 0.35 : 1,
      )
    if (ph.type === 'listen')
      for (const t of l.tracks)
        for (const n of t.notes) {
          const at = ph.start + n.start - l.from
          if (at >= b0 - EPS && at < b1 - EPS) this.play(t.id, n, at, Math.min(n.dur, ph.end - at))
        }
    this.schedBeat = b1
  }
}

// Whose turn it is on this pass, and how many passes into its verse it is.
export function vocalTurns(loops, pass, form) {
  if (form?.length) {
    const i = pass % form.length,
      l = loops.find((x) => x.vocal && x.vocal === form[i].vocal)
    return l
      ? [
          {
            id: l.id,
            into: form.slice(0, i).filter((s) => s.vocal === l.vocal).length % (l.passes ?? 1),
            loop: l,
          },
        ]
      : []
  }
  const v = ['dj', 'rap', 'hook'].flatMap((k) => loops.filter((l) => l.vocal === k)),
    total = v.reduce((a, l) => a + (l.passes ?? 1), 0)
  let i = total ? pass % total : 0
  for (const l of v) {
    if (i < (l.passes ?? 1)) return [{ id: l.id, into: i, loop: l }]
    i -= l.passes ?? 1
  }
  return []
}

// Tracks whose sounding notes must end when the arrangement changes.
export function changed(a, b) {
  const x = audible(a),
    y = audible(b),
    out = []
  if (x.take && (!y.take || a.take?.id !== b.take?.id)) out.push('take')
  for (const t of x.tracks) {
    const u = y.tracks.find((v) => v.id === t.id)
    if (!u || u.instrument !== t.instrument || JSON.stringify(u.notes) !== JSON.stringify(t.notes))
      out.push(t.id)
  }
  return out
}
