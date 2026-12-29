// The one place the arrangement changes. Edits run on a draft and are committed whole or not at all.
import { analyse, parseChord } from './theory.js'
import { withSustain, newId } from './capture.js'
import { generate, thin, DEFAULTS } from './arranger.js'
import { INSTRUMENTS, ROLES, STYLES, COLORS } from './catalog.js'

export class EditError extends Error {}
export class StaleError extends Error {
  constructor() {
    super('That request was overtaken by a stop, an undo or a new take, so nothing was changed.')
  }
}
const fail = (m) => {
  throw new EditError(m)
}
const num = (v, lo, hi, what) => {
  const n = Number(v)
  if (v === null || v === '' || typeof v === 'boolean' || !Number.isFinite(n) || n < lo || n > hi)
    fail(`${what} must be a number from ${lo} to ${hi}.`)
  return n
}
const int = (v, lo, hi, what) => {
  const n = num(v, lo, hi, what)
  if (!Number.isInteger(n)) fail(`${what} must be a whole number.`)
  return n
}
const clone = (v) => structuredClone(v)

export const emptyArrangement = () => ({
  bpm: 90,
  bpb: 4,
  bars: 4,
  take: null,
  takeMute: false,
  takeSolo: false,
  takeGain: 0,
  quantize: { on: false, grid: 0.5, strength: 1 },
  overrides: {},
  harmony: { chords: [], key: null },
  tracks: [],
  loops: [],
  dropout: null,
  form: null,
})

const word = (v) => (v < 0.35 ? 'very light' : v < 0.5 ? 'light' : v < 0.7 ? 'medium' : 'busy')

export const OPS = {
  // Starts a song from chords when the player has not recorded anything.
  start_song(d, op) {
    if (d.take && !d.take.chart)
      fail('The player already has a take. Follow it, or use set_chord to correct one chord.')
    const list = (
      Array.isArray(op.chords) ? op.chords : fail('chords must be a list such as ["Am7","Dm7"].')
    ).map((c) => (typeof c === 'string' ? { name: c } : (c ?? {})))
    if (!list.length || list.length > 32) fail('Give 1 to 32 chords.')
    const bpb = op.beats_per_bar === undefined ? 4 : int(op.beats_per_bar, 3, 6, 'beats_per_bar'),
      chart = list.map((c) => {
        const p = parseChord(c.name)
        if (!p) fail(`I cannot read "${c.name}" as a chord.`)
        return { name: p.name, beats: c.beats === undefined ? bpb : int(c.beats, 1, 32, 'beats') }
      })
    const beats = chart.reduce((a, c) => a + c.beats, 0)
    if (beats % bpb || beats / bpb > 16) fail('The chords must fill whole bars, 16 at most.')
    const bpm = op.bpm === undefined ? d.bpm : num(op.bpm, 50, 200, 'bpm')
    Object.assign(d, {
      bpb,
      bpm,
      bars: beats / bpb,
      overrides: {},
      dropout: null,
      loops: [],
      form: null,
    })
    d.take = {
      id: newId('chart'),
      name: 'Chord chart',
      source: 'chart',
      chart,
      bars: d.bars,
      bpb,
      bpm,
      notes: [],
      pedal: [],
    }
    d.harmony = analyse(d.take)
    d.tracks.forEach((t) => {
      t.params = { ...t.params, fromBar: 1, toBar: null }
      t.edited = false
      regen(d, t)
    })
    return { text: `New song: ${d.harmony.chords.map((c) => c.name).join(', ')} at ${bpm} BPM` }
  },
  // Internal: a rendered voice. Only the controller makes these.
  add_vocal(d, op) {
    if (!op.loop || !op.trusted) fail('Use the rap tool for vocals.')
    d.loops = [...d.loops.filter((l) => l.vocal !== op.loop.vocal), op.loop]
    return {
      track: op.loop.id,
      text: `${op.loop.name} added, ${op.loop.lines.filter(Boolean).length} lines`,
    }
  },
  add_part(d, op) {
    const role = op.role ?? INSTRUMENTS[op.instrument]?.role
    if (!ROLES[role])
      fail(`Unknown role "${op.role ?? op.instrument}". Use one of: ${Object.keys(ROLES).join(', ')}.`)
    if (!d.take) fail('There is no take to follow yet. Record one or load the demo take first.')
    const instrument = op.instrument ?? ROLES[role]
    if (!INSTRUMENTS[instrument])
      fail(`Unknown instrument "${instrument}". Use one of: ${Object.keys(INSTRUMENTS).join(', ')}.`)
    if (INSTRUMENTS[instrument].role !== role)
      fail(`${INSTRUMENTS[instrument].name} cannot play the ${role} role.`)
    if (d.tracks.length >= 8) fail('The band is full at eight parts. Remove one first.')
    // Asking again for a part that is already there restyles it, so "give me a warm upright bass" always works.
    const already = !op.another && d.tracks.find((t) => t.role === role)
    if (already) {
      if (op.instrument) already.instrument = op.instrument
      already.params = readParams(d, role, op, { ...already.params })
      regen(d, already)
      already.edited = false
      if (d.dropout && !d.dropout.keep.includes(already.id)) d.dropout.keep.push(already.id)
      already.mute = false
      return {
        track: already.id,
        text: `${INSTRUMENTS[already.instrument].name} rewritten${range(d, already.params)}`,
      }
    }
    const params = readParams(d, role, op, { ...DEFAULTS, seed: 1 })
    let id = role,
      n = 2
    while (d.tracks.some((t) => t.id === id)) id = `${role}${n++}`
    const t = {
      id,
      role,
      instrument,
      params,
      gain: op.gain_db === undefined ? 0 : num(op.gain_db, -30, 9, 'gain_db'),
      pan: { guitar: -0.3, strings: 0.25, piano: 0.3 }[role] ?? 0,
      mute: false,
      solo: false,
      edited: false,
      notes: generate({ take: d.take, harmony: d.harmony, instrument, params }),
    }
    if (!t.notes.length) fail(`No notes fit for ${role} in that range.`)
    d.tracks.push(t)
    if (d.dropout) d.dropout.keep.push(id)
    d.form?.forEach((s) => s.parts.push(t.id))
    return { track: id, text: `${INSTRUMENTS[instrument].name} added${range(d, params)}` }
  },
  update_part(d, op) {
    const t = find(d, op.track),
      said = []
    if (op.instrument !== undefined && op.instrument !== t.instrument) {
      const ins = INSTRUMENTS[op.instrument]
      if (!ins) fail(`Unknown instrument "${op.instrument}".`)
      if ((ins.role === 'drums') !== (t.role === 'drums'))
        fail('Drum parts and pitched parts cannot swap instruments.')
      t.instrument = op.instrument
      t.notes = t.notes.map((n) => {
        let p = n.pitch
        while (p < ins.range[0]) p += 12
        while (p > ins.range[1]) p -= 12
        return { ...n, pitch: p }
      })
      said.push(`now ${ins.name}`)
    }
    if (op.density_scale !== undefined) {
      const f = num(op.density_scale, 0.05, 3, 'density_scale'),
        before = t.notes.length
      if (f <= 1) t.notes = thin(t.notes, f, d.bpb)
      else {
        t.params.density = Math.min(1, t.params.density * f)
        regen(d, t)
      }
      if (f <= 1) t.params.density *= f
      said.push(`${before} to ${t.notes.length} notes`)
    }
    const next = readParams(d, t.role, op, t.params)
    const remake =
      ['density', 'style', 'leaveSpace', 'fromBar', 'toBar'].some((k) => next[k] !== t.params[k]) ||
      op.regenerate
    if (op.regenerate) next.seed = t.params.seed + 1
    const previousDynamics = t.params.dynamics
    t.params = next
    if (remake) {
      regen(d, t)
      t.edited = false
      said.push(
        op.regenerate
          ? 'new version'
          : `${t.params.style ? t.params.style.replace('_', ' ') + ', ' : ''}${word(t.params.density)}${range(d, next)}`,
      )
    } else if (next.dynamics !== previousDynamics) {
      t.notes = t.notes.map((n) => ({
        ...n,
        vel: Math.max(
          5,
          Math.min(
            124,
            Math.round((n.vel * (0.55 + next.dynamics * 0.8)) / (0.55 + previousDynamics * 0.8)),
          ),
        ),
      }))
      said.push(next.dynamics < previousDynamics ? 'softer' : 'stronger')
    }
    if (!said.length) fail(`Nothing to change on ${t.id}. Give at least one setting.`)
    if (!t.notes.length) fail(`That would leave ${t.id} with no notes. Mute or remove it instead.`)
    return { track: t.id, text: `${label(t)}: ${said.join(', ')}` }
  },
  mix(d, op) {
    const isTake = op.track === 'take'
    const t = isTake ? null : (d.loops.find((l) => l.id === op.track) ?? find(d, op.track)),
      said = []
    const get = (k) => (isTake ? d['take' + k[0].toUpperCase() + k.slice(1)] : t[k])
    const set = (k, v) => {
      if (isTake) d['take' + k[0].toUpperCase() + k.slice(1)] = v
      else t[k] = v
    }
    if (op.gain_db !== undefined) {
      set('gain', num(op.gain_db, -40, 9, 'gain_db'))
      said.push(`level ${get('gain')} dB`)
    }
    if (op.gain_change_db !== undefined) {
      set(
        'gain',
        Math.max(-40, Math.min(9, get('gain') + num(op.gain_change_db, -30, 30, 'gain_change_db'))),
      )
      said.push(op.gain_change_db < 0 ? 'softer' : 'louder')
    }
    if (op.pan !== undefined && !isTake) {
      t.pan = num(op.pan, -1, 1, 'pan')
      said.push('panned')
    }
    for (const k of ['mute', 'solo'])
      if (op[k] !== undefined) {
        if (typeof op[k] !== 'boolean') fail(`${k} must be true or false.`)
        set(k, op[k])
        said.push(op[k] ? (k === 'mute' ? 'muted' : 'soloed') : k === 'mute' ? 'unmuted' : 'solo off')
      }
    if (!said.length) fail('mix needs gain_db, gain_change_db, pan, mute or solo.')
    return { track: op.track, text: `${isTake ? 'Your take' : label(t)}: ${said.join(', ')}` }
  },
  remove_part(d, op) {
    const l = d.loops.findIndex((x) => x.id === op.track)
    if (l >= 0) {
      d.loops.splice(l, 1)
      return { track: op.track, text: 'Mic loop removed' }
    }
    const t = find(d, op.track)
    d.tracks = d.tracks.filter((x) => x !== t)
    return { track: t.id, text: `${label(t)} removed` }
  },
  drop_out(d, op) {
    const keep = op.keep ?? ['take']
    if (!Array.isArray(keep)) fail('keep must be a list of track ids.')
    keep.forEach((k) => k === 'take' || find(d, k))
    d.dropout = { keep: [...keep] }
    return {
      track: 'take',
      text:
        keep.length === 1 && keep[0] === 'take'
          ? 'Everyone out except you'
          : `Only ${keep.join(', ')} playing`,
    }
  },
  bring_back(d) {
    if (!d.dropout) fail('Nobody has dropped out.')
    d.dropout = null
    return { text: 'Everyone back in' }
  },
  edit_notes(d, op) {
    const t = find(d, op.track),
      ins = INSTRUMENTS[t.instrument],
      L = d.bars * d.bpb
    const read = (n) => ({
      id: newId('e'),
      start: num(n.start, 0, L - 0.01, 'start (beats from the top)'),
      dur: Math.min(num(n.dur, 0.02, L, 'dur (beats)'), L - Number(n.start)),
      pitch: int(n.pitch, ins.range[0], ins.range[1], `pitch for ${ins.name}`),
      vel: int(n.vel ?? 80, 1, 127, 'vel'),
      w: 1,
    })
    const ids = op.note_ids ? new Set(op.note_ids) : null
    if (ids && [...ids].some((i) => !t.notes.some((n) => n.id === i)))
      fail('One of those note ids is not in this part.')
    const a = op.from_bar === undefined ? 0 : (int(op.from_bar, 1, d.bars, 'from_bar') - 1) * d.bpb
    const z =
      op.to_bar === undefined
        ? op.from_bar === undefined
          ? L
          : a + d.bpb
        : int(op.to_bar, 1, d.bars, 'to_bar') * d.bpb
    const hit = (n) => (ids ? ids.has(n.id) : n.start >= a && n.start < z)
    const kind = op.action
    if (kind === 'add' || kind === 'replace') {
      if (!Array.isArray(op.notes) || !op.notes.length || op.notes.length > 256)
        fail('notes must hold 1 to 256 notes.')
      const fresh = op.notes.map(read)
      t.notes = [...(kind === 'replace' ? t.notes.filter((n) => !hit(n)) : t.notes), ...fresh]
    } else if (kind === 'delete') {
      if (!t.notes.some(hit)) fail('There are no notes there to delete.')
      t.notes = t.notes.filter((n) => !hit(n))
    } else if (kind === 'transpose') {
      if (t.role === 'drums') fail('Drums cannot be transposed.')
      const s = int(op.semitones, -24, 24, 'semitones')
      t.notes = t.notes.map((n) => {
        if (!hit(n)) return n
        const p = n.pitch + s
        if (p < ins.range[0] || p > ins.range[1]) fail(`That would leave the range of the ${ins.name}.`)
        return { ...n, pitch: p }
      })
    } else if (kind === 'move') {
      const by = num(op.beats ?? 0, -L, L, 'beats'),
        s = int(op.semitones ?? 0, -48, 48, 'semitones')
      t.notes = t.notes.map((n) =>
        hit(n)
          ? { ...n, ...read({ ...n, start: n.start + by, pitch: n.pitch + s }), id: n.id, w: n.w }
          : n,
      )
    } else fail('action must be add, replace, delete, transpose or move.')
    t.notes.sort((x, y) => x.start - y.start || x.pitch - y.pitch)
    t.edited = true
    return { track: t.id, text: `${label(t)}: notes edited` }
  },
  // The shape of the whole song. Each section is one pass of the loop.
  set_form(d, op) {
    if (op.sections === null || (Array.isArray(op.sections) && !op.sections.length)) {
      d.form = null
      return { text: 'Back to one loop, everyone playing' }
    }
    if (!Array.isArray(op.sections) || op.sections.length > 16)
      fail('sections must be a list of 1 to 16.')
    d.form = op.sections.map((s, i) => {
      const parts = Array.isArray(s?.parts)
        ? s.parts
        : fail(`Section ${i + 1} needs parts, a list of part ids.`)
      parts.forEach((p) => d.loops.some((l) => l.id === p && !l.vocal) || find(d, p))
      if (s.vocal && !d.loops.some((l) => l.vocal === s.vocal))
        fail(
          `There is no ${s.vocal} vocal. Use one of: ${
            d.loops
              .filter((l) => l.vocal)
              .map((l) => l.vocal)
              .join(', ') || 'none'
          }.`,
        )
      return {
        name: String(s.name ?? `Section ${i + 1}`).slice(0, 24),
        parts: [...new Set(parts)],
        vocal: s.vocal || null,
        level: s.level === undefined ? 1 : num(s.level, 0.4, 1.3, 'level'),
      }
    })
    return { text: `Song shape: ${d.form.map((s) => s.name).join(', ')}` }
  },
  set_quantize(d, op) {
    if (!d.take) fail('There is no take yet.')
    if (typeof op.on !== 'boolean') fail('on must be true or false.')
    const grid = op.grid === undefined ? d.quantize.grid : num(op.grid, 0.125, 1, 'grid (beats)')
    d.quantize = {
      on: op.on,
      grid,
      strength: op.strength === undefined ? 1 : num(op.strength, 0, 1, 'strength'),
    }
    return {
      track: 'take',
      text: op.on ? 'Your timing is tightened (reversible)' : 'Your original timing is back',
    }
  },
  set_tempo(d, op) {
    d.bpm = num(op.bpm, 30, 260, 'bpm')
    return {
      text: `Tempo ${d.bpm} BPM${d.loops.some((l) => l.bpm !== d.bpm) ? '. Mic loops recorded at another tempo are silent until it matches' : ''}`,
    }
  },
  set_chord(d, op) {
    const i = int(op.chord_number, 1, d.harmony.chords.length || 1, 'chord_number') - 1
    const c = parseChord(op.name)
    if (!d.harmony.chords[i] || !c) fail(`I cannot read "${op.name}" as a chord.`)
    d.overrides[i] = c.name
    d.harmony = analyse(d.take, d.overrides)
    d.tracks.filter((t) => t.role !== 'drums' && !t.edited).forEach((t) => regen(d, t))
    return { text: `Chord ${i + 1} is ${c.name}, and the parts follow it` }
  },
}
const find = (d, id) =>
  d.tracks.find((t) => t.id === id) ??
  fail(
    d.tracks.length
      ? `There is no part "${id}". Parts: ${d.tracks.map((t) => t.id).join(', ')}.`
      : 'There are no band parts yet.',
  )
export const label = (t) => (t.kind === 'audio' ? t.name : INSTRUMENTS[t.instrument].name)
const range = (d, p) =>
  p.fromBar > 1 || (p.toBar && p.toBar < d.bars) ? `, bars ${p.fromBar} to ${p.toBar ?? d.bars}` : ''
const regen = (d, t) => {
  t.notes = generate({ take: d.take, harmony: d.harmony, instrument: t.instrument, params: t.params })
}

function readParams(d, role, op, base) {
  const p = { ...base }
  if (op.style !== undefined && op.style !== null) {
    if (!STYLES[role].includes(op.style)) fail(`Styles for ${role}: ${STYLES[role].join(', ')}.`)
    p.style = op.style
  }
  if (op.density !== undefined) p.density = num(op.density, 0, 1, 'density')
  if (op.dynamics !== undefined) p.dynamics = num(op.dynamics, 0, 1, 'dynamics')
  if (op.dynamics_change !== undefined)
    p.dynamics = Math.max(
      0.05,
      Math.min(1, p.dynamics + num(op.dynamics_change, -1, 1, 'dynamics_change')),
    )
  if (op.leave_space !== undefined) p.leaveSpace = !!op.leave_space
  if (op.from_bar !== undefined) p.fromBar = int(op.from_bar, 1, d.bars, 'from_bar')
  if (op.to_bar !== undefined) p.toBar = int(op.to_bar, 1, d.bars, 'to_bar')
  if ((p.toBar ?? d.bars) < p.fromBar) fail('to_bar is before from_bar.')
  return p
}

export class Session extends EventTarget {
  // `accept(arr, opts)` is the engine: it returns when the change will be heard, or throws and nothing is changed.
  constructor(accept = () => ({ beat: null, bar: null })) {
    super()
    this.accept = accept
    this.id = newId('song')
    this.name = 'Untitled jam'
    this.arr = emptyArrangement()
    this.past = []
    this.future = []
    this.epoch = 0
    this.touched = []
    this.log = []
  }
  emit(type, detail) {
    this.dispatchEvent(Object.assign(new Event(type), { detail }))
  }
  bump() {
    this.epoch++
  }
  check(epoch) {
    if (epoch !== undefined && epoch !== this.epoch) throw new StaleError()
  }

  edit(ops, { epoch, group = newId('g'), label: name, by, opts } = {}) {
    this.check(epoch)
    if (!Array.isArray(ops) || !ops.length || ops.length > 24)
      fail('operations must hold 1 to 24 edits.')
    const draft = clone(this.arr),
      done = []
    ops.forEach((op, i) => {
      const f = op && Object.hasOwn(OPS, op.op) ? OPS[op.op] : null
      if (!f)
        fail(`Edit ${i + 1}: unknown operation "${op?.op}". Use one of: ${Object.keys(OPS).join(', ')}.`)
      try {
        done.push(f(draft, op))
      } catch (e) {
        if (e instanceof EditError)
          fail(
            ops.length > 1 ? `Edit ${i + 1} (${op.op}): ${e.message} Nothing was changed.` : e.message,
          )
        throw e
      }
    })
    if (by) for (const t of draft.tracks) if (done.some((x) => x.track === t.id)) t.by ??= by
    const when = this.commit(draft, { group, label: name ?? done.map((x) => x.text).join('. '), opts })
    const t = [...new Set(done.map((x) => x.track).filter(Boolean))]
    if (t.length) this.touched = t
    return { changes: done.map((x) => x.text), when, touched: t }
  }
  commit(next, { group = newId('g'), label = 'Change', opts } = {}) {
    const when = this.accept(next, opts) // throws: the arrangement stays as it was
    if (this.past.at(-1)?.group !== group) this.past.push({ arr: this.arr, group, label })
    if (this.past.length > 100) this.past.shift()
    this.future = []
    this.arr = next
    this.log.push({ label })
    this.log = this.log.slice(-12)
    this.emit('change', { label, when })
    return when
  }
  // A change the player did not ask for, such as the band following new chords. It is not a step to undo.
  amend(ops, opts) {
    const draft = clone(this.arr)
    ops.forEach((op) =>
      (Object.hasOwn(OPS, op.op) ? OPS[op.op] : fail(`Unknown operation "${op.op}".`))(draft, op),
    )
    const when = this.accept(draft, opts)
    this.arr = draft
    this.emit('change', { label: null, when })
    return when
  }
  undo() {
    const p = this.past.at(-1)
    if (!p) return null
    const when = this.accept(p.arr)
    this.past.pop()
    this.future.push({ arr: this.arr, group: p.group, label: p.label })
    this.arr = p.arr
    this.bump()
    this.emit('change', { label: `Undid: ${p.label}`, when })
    return { label: p.label, when }
  }
  redo() {
    const p = this.future.at(-1)
    if (!p) return null
    const when = this.accept(p.arr)
    this.future.pop()
    this.past.push({ arr: this.arr, group: p.group, label: p.label })
    this.arr = p.arr
    this.bump()
    this.emit('change', { label: `Redid: ${p.label}`, when })
    return { label: p.label, when }
  }
  // A new take. The band's generated parts are rewritten to follow it, because the old notes fit the old chords.
  setTake(take, opts) {
    const d = clone(this.arr)
    d.take = take
    d.bars = take.bars
    d.bpb = take.bpb
    d.bpm = take.bpm
    d.takeMute = false
    d.dropout = null
    d.overrides = {}
    d.quantize = { ...d.quantize, on: false }
    d.harmony = analyse(take)
    d.loops = []
    d.form = null
    d.tracks = d.tracks.map((t) => ({
      ...t,
      edited: false,
      params: {
        ...t.params,
        fromBar: Math.min(t.params.fromBar, d.bars),
        toBar: t.params.toBar && Math.min(t.params.toBar, d.bars),
      },
    }))
    d.tracks.forEach((t) => regen(d, t))
    d.tracks = d.tracks.filter((t) => t.notes.length)
    this.bump()
    this.touched = ['take']
    return this.commit(d, { label: take.name ?? 'New take', opts })
  }
  // A clean page. Undo brings the last song back.
  reset() {
    const kept = this.arr
    this.commit(emptyArrangement(), { label: 'New song' })
    void kept
    this.id = newId('song')
    this.name = 'Untitled jam'
    this.touched = []
    this.bump()
  }
  serialize() {
    return {
      format: 'musicmaker-session',
      version: 1,
      id: this.id,
      name: this.name,
      savedAt: new Date().toISOString(),
      arr: this.arr,
    }
  }
  load(data) {
    if (data?.format !== 'musicmaker-session' || data.version !== 1 || !data.arr)
      fail('This file is not a MusicMaker session.')
    const arr = { ...emptyArrangement(), ...clone(data.arr) }
    if (arr.tracks.some((t) => !INSTRUMENTS[t.instrument] || !Array.isArray(t.notes)))
      fail('This session uses an instrument this version does not have.')
    if (arr.take) arr.take = withSustain(arr.take)
    this.accept(arr)
    this.arr = arr
    this.id = data.id
    this.name = data.name
    this.past = []
    this.future = []
    this.touched = []
    this.bump()
    this.emit('change', { label: `Opened ${data.name}` })
  }
}
export const colorOf = (t) => COLORS[t.vocal ?? (t.kind === 'audio' ? 'audio' : t.role)]
export const audible = (arr) => {
  const solo = arr.takeSolo || [...arr.tracks, ...arr.loops].some((t) => t.solo)
  const ok = (id, m, s) => !m && (!solo || s) && (!arr.dropout || arr.dropout.keep.includes(id))
  return {
    take: !!arr.take && ok('take', arr.takeMute, arr.takeSolo),
    tracks: arr.tracks.filter((t) => ok(t.id, t.mute, t.solo)),
    loops: arr.loops.filter((l) => ok(l.id, l.mute, l.solo) && l.bpm === arr.bpm),
  }
}
