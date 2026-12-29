// Calliope's edits, added to the shared session so every change is still one draft, one commit and one undo step.
import { OPS, EditError } from '../../js/session.js'
import { INSTRUMENTS } from '../../js/catalog.js'
import { analyse, parseChord } from '../../js/theory.js'
import { NAMES } from './lessons.js'
import { withSustain } from '../../js/capture.js'
import { PARTS, FEELS, write } from './parts.js'
import { quantize, tile } from './loops.js'
import { madeForm } from './make.js'

// Behind a singer the piano leads and the drums sit back.
const SUNG = { keys: -1.5, drums: -8.5 }
const fail = (m) => {
  throw new EditError(m)
}
export const isLayer = (t) => t.kind === 'layer'
export const nameOf = (t) => (isLayer(t) ? `Loop ${t.number}` : PARTS[t.id].name)
// How loud a player is when nobody has touched it, and where it is now in percent of that.
// A song to sing has its own balance. Chords going round, named or from the jam book, do not.
const sung = (d) => !!d.chart && !d.vamp && !d.jam,
  normal = (d, t) => (isLayer(t) ? (t.norm ?? t.gain) : (sung(d) && SUNG[t.id]) || PARTS[t.id].gain)
export const percent = (d, t) => (t.mute ? 0 : Math.round(100 * 10 ** ((t.gain - normal(d, t)) / 20)))
export const titleOf = (t) =>
  ({ 'made-lead': 'The tune', 'made-second': 'The second tune', 'made-backing': 'The backing' })[t.id] ??
  nameOf(t)
const layers = (d) => d.tracks.filter(isLayer),
  parts = (d) => d.tracks.filter((t) => !isLayer(t))
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

// What the band follows: your live playing and your loops, or the chart of a song you are learning.
export function listen(d) {
  const L = d.bars * d.bpb,
    notes = d.tune
      ? d.tune
      : [
          ...(d.heard ?? []).filter((n) => n.start < L),
          ...layers(d)
            .filter((t) => !t.mute && INSTRUMENTS[t.instrument].role !== 'drums')
            .flatMap((t) => t.notes),
        ]
  if (d.chart)
    d.take = {
      id: 'chart',
      bars: d.bars,
      bpb: d.bpb,
      bpm: d.bpm,
      chart: d.chart,
      triplet: d.triplet,
      intro: d.intro,
      made: !!d.made,
      vamp: !!d.vamp,
      notes,
      pedal: [],
    }
  else d.take = withSustain({ id: 'heard', bars: d.bars, bpb: d.bpb, bpm: d.bpm, notes, pedal: [] })
  d.takeMute = true
  d.harmony = notes.length || d.chart ? analyse(d.take) : { chords: [], key: null }
}
// Leaving a song: the band listens to you again. Of a piece Kai made up, the tune and its backing stay as loops.
function unchart(d) {
  if (d.made) d.tracks = d.tracks.filter((t) => t.id !== 'made-second')
  for (const k of [
    'chart',
    'tune',
    'intro',
    'passes',
    'triplet',
    'title',
    'shift',
    'made',
    'vamp',
    'jam',
  ])
    delete d[k]
}
export function rewrite(d) {
  for (const t of parts(d)) t.notes = write(t.id, { take: d.take, harmony: d.harmony, params: t.params })
}
function relayer(d) {
  for (const t of layers(d))
    t.notes = tile(
      quantize(t.raw, { on: d.quantize.on, strength: d.quantize.strength, grid: t.grid ?? 0.5 }),
      t.bars,
      d.bars,
      d.bpb,
    )
}
// Who plays on each pass of the loop.
export function reform(d) {
  const has = (id) => d.tracks.some((t) => t.id === id),
    own = layers(d).map((t) => t.id),
    all = d.tracks.map((t) => t.id),
    pick = (...x) => [...own, ...x.filter(has)]
  // A song to sing has its verses, each a touch fuller than the last, and then a silent section where it ends.
  if (d.made) d.form = madeForm(d)
  else if (d.passes)
    d.form = [
      ...Array.from({ length: d.passes }, (_, i) => ({
        name: `Verse ${i + 1}`,
        parts: all,
        vocal: null,
        level: +(0.92 + (0.16 * i) / Math.max(1, d.passes - 1)).toFixed(3),
      })),
      { name: 'End', parts: [], vocal: null, level: 1 },
    ]
  else if (d.song) {
    const soft = has('voices') ? 'voices' : has('strings') ? 'strings' : 'keys'
    d.form = [
      ['Intro', pick(soft), 0.8],
      ['Verse', pick('drums', 'bass', 'keys'), 0.9],
      ['Verse', pick('drums', 'bass', 'keys', 'voices'), 0.95],
      ['Lift', all, 1.05],
      ['Lift', all, 1.1],
      ['Drop', pick('strings', 'voices'), 0.75],
      ['Lift', all, 1.15],
      ['Ending', pick('strings', 'voices'), 0.65],
    ]
      .filter(([, p]) => p.length)
      .map(([name, p, level]) => ({ name, parts: p, vocal: null, level }))
  } else if (has('voices') && has('strings') && !d.together)
    d.form = ['strings', 'voices'].map((rest) => ({
      name: rest === 'strings' ? 'Voices' : 'Low strings',
      parts: all.filter((x) => x !== rest),
      vocal: null,
      level: 1,
    }))
  else d.form = null
}

Object.assign(OPS, {
  // What Kai heard you play, bar by bar.
  hear(d, op) {
    const sang = d.passes
    d.heard = op.notes
    unchart(d)
    listen(d)
    rewrite(d)
    if (sang) reform(d)
    return { text: 'Following you' }
  },
  chart(d, op) {
    if (d.tracks.some(isLayer)) fail('Start a new empty loop before bringing the band into a lesson.')
    d.chart = op.chords.map((c) => {
      const p = parseChord(c.name)
      if (!p) fail(`I cannot read "${c.name}" as a chord.`)
      return { name: p.name, beats: c.beats }
    })
    delete d.made
    delete d.vamp
    delete d.jam
    for (const k of ['tune', 'intro', 'passes', 'triplet'])
      if (op[k]) d[k] = op[k]
      else delete d[k]
    d.title = op.name
    d.shift = 0
    d.bpb = op.bpb
    d.bars = d.chart.reduce((a, c) => a + c.beats, 0) / op.bpb
    if (op.bpm) d.bpm = op.bpm
    d.heard = []
    listen(d)
    rewrite(d)
    reform(d)
    return { text: `Playing along with ${op.name}` }
  },
  // A band on the chords of a named song, a key or a style, for someone to play over. It goes round until they stop it.
  jam_on(d, op) {
    const p = op.plan
    d.tracks = []
    d.heard = []
    for (const k of ['tune', 'intro', 'passes', 'triplet', 'song', 'together', 'made', 'vamp'])
      delete d[k]
    Object.assign(d, {
      jam: { title: p.title, key: p.key, feel: p.feel },
      title: p.title || `${p.feel} jam`,
      shift: 0,
      chart: p.chart,
      bpb: p.bpb,
      bars: p.bars,
      bpm: p.bpm,
    })
    if (p.triplet) d.triplet = true
    listen(d)
    for (const [id, [style, density, dynamics]] of Object.entries(p.band)) {
      OPS.band(d, { part: id, action: 'on' })
      Object.assign(d.tracks.find((t) => t.id === id).params, { style, density, dynamics })
    }
    rewrite(d)
    reform(d)
    return { text: `Jamming on ${d.title}` }
  },
  // Chords somebody named, going round with drums, bass and keys. There is no tune, because that is theirs.
  vamp(d, op) {
    const b = op.band
    d.tracks = []
    d.heard = []
    unchart(d)
    for (const k of ['song', 'together']) delete d[k]
    Object.assign(d, {
      vamp: b.blues ? 'blues' : 'chords',
      title: b.blues ? 'Twelve bar blues' : 'Your chords',
      shift: 0,
      bpb: b.bpb,
      bpm: b.bpm,
      bars: b.chords.length,
      chart: b.chords.map((c) => ({
        name: (parseChord(c) ?? fail(`I cannot read "${c}" as a chord.`)).name,
        beats: b.bpb,
      })),
      ...(b.triplet ? { triplet: true } : {}),
    })
    listen(d)
    for (const id of ['drums', 'bass', 'keys']) {
      OPS.band(d, { part: id, action: 'on' })
      const [style, density, dynamics] = b[id]
      Object.assign(d.tracks.find((t) => t.id === id).params, { style, density, dynamics })
    }
    rewrite(d)
    reform(d)
    return { text: b.title }
  },
  band(d, op) {
    const said = []
    const list =
      op.part === 'everyone'
        ? op.action === 'on'
          ? Object.keys(PARTS).filter(
              (p) => (d.chart && !d.jam) || !['keys', 'flute', 'bells', 'horns'].includes(p),
            )
          : parts(d).map((t) => t.id)
        : [op.part]
    if (!list.length) fail('Nobody in the band is playing yet.')
    if (!d.take) listen(d)
    for (const id of list) {
      const part =
          PARTS[id] ??
          fail(
            `There is no part called ${id}. The band is ${Object.values(PARTS)
              .map((p) => p.name.toLowerCase())
              .join(', ')}.`,
          ),
        t = d.tracks.find((x) => x.id === id),
        name = part.name
      if (op.action === 'off') {
        if (!t) {
          if (list.length === 1) fail(`${name} is not playing.`)
          continue
        }
        d.tracks = d.tracks.filter((x) => x !== t)
        said.push(`${name} out`)
        continue
      }
      const params = t?.params ?? {
        style: null,
        density: 0.5,
        dynamics: 0.5,
        leaveSpace: true,
        fromBar: 1,
        toBar: null,
        seed: 1,
      }
      const feel = op.feel && FEELS[op.feel]
      if (feel && id === 'drums')
        Object.assign(params, { style: feel[0], density: feel[1], dynamics: feel[2] })
      if (op.action === 'on' && !t) {
        if ((d.bpb === 3 || (d.chart && !d.vamp && d.bpm <= 104)) && id === 'drums' && !feel)
          Object.assign(params, { style: 'ballad', density: 0.4 })
        const n = {
          id,
          kind: 'part',
          role: part.role,
          instrument: d.chart && !d.vamp && id === 'keys' ? 'concert_grand' : part.instrument,
          params,
          gain: (sung(d) && SUNG[id]) || part.gain,
          pan: part.pan,
          mute: false,
          solo: false,
          edited: false,
          notes: write(id, { take: d.take, harmony: d.harmony, params }),
        }
        if (!n.notes.length)
          fail(`${name} cannot come in yet. Play me a few bars first so I can hear your chords.`)
        d.tracks.push(n)
        said.push(`${name} in`)
        continue
      }
      if (!t) {
        if (list.length === 1) fail(`${name} is not playing yet.`)
        continue
      }
      const step = {
        softer: ['gain', -4, 'softer'],
        louder: ['gain', 3, 'louder'],
        simpler: ['density', -0.2, 'simpler'],
        busier: ['density', 0.2, 'busier'],
      }[op.action]
      if (step) {
        if (step[0] === 'gain') t.gain = clamp(t.gain + step[1], -30, 9)
        else params.density = clamp(params.density + step[1], 0.1, 1)
        said.push(`${name} ${step[2]}`)
      } else if (op.action === 'again') {
        params.seed++
        said.push(`${name} rewritten`)
      } else if (op.action === 'solo') {
        t.solo = !t.solo
        said.push(t.solo ? `Only ${name.toLowerCase()}` : 'Everyone back')
      } else if (feel || op.action === 'on')
        said.push(feel ? `${name} ${op.feel}` : `${name} already in`)
      else fail(`I do not know how to make the band ${op.action}.`)
      t.notes = write(id, { take: d.take, harmony: d.harmony, params })
    }
    reform(d)
    return { text: said.join(', ') || 'No change' }
  },
  layer(d, op) {
    const l = op.layer
    if (!l?.raw?.length) fail('Nothing was played, so there is no loop.')
    const t = {
      id: l.id,
      kind: 'layer',
      number: l.number,
      role: INSTRUMENTS[l.instrument].role,
      instrument: l.instrument,
      params: { fromBar: 1, toBar: null },
      gain: 0,
      pan: 0,
      mute: false,
      solo: false,
      edited: true,
      raw: l.raw,
      bars: l.bars,
      grid: l.grid,
      notes: [],
    }
    const i = d.tracks.findIndex((x) => x.id === l.id)
    if (i >= 0) d.tracks[i] = { ...t, gain: d.tracks[i].gain, mute: d.tracks[i].mute }
    else {
      if (layers(d).length >= 12) fail('Twelve loops is the most. Remove one first.')
      d.tracks.push(t)
    }
    // The first loop sets the length. Later ones can only make it longer.
    const others = layers(d)
        .filter((x) => x.id !== l.id)
        .map((x) => x.bars),
      was = d.bars
    // Over a jam, the chords stay and the loop goes round on top of them.
    const over =
      (d.jam || d.vamp) && d.chart && d.bars % l.bars === 0 && others.every((n) => d.bars % n === 0)
    d.bars = over ? d.bars : Math.max(l.bars, ...others)
    if (d.bars !== was) d.heard = (d.heard ?? []).filter((n) => n.start < d.bars * d.bpb)
    if (!over) unchart(d)
    relayer(d)
    listen(d)
    rewrite(d)
    reform(d)
    return {
      text: `Loop ${l.number}: ${l.bars} bar${l.bars === 1 ? '' : 's'} of ${INSTRUMENTS[l.instrument].name.toLowerCase()}`,
    }
  },
  layer_set(d, op) {
    const t = d.tracks.find((x) => x.id === op.id && isLayer(x)) ?? fail('That loop is gone.')
    if (op.remove) d.tracks = d.tracks.filter((x) => x !== t)
    else if (op.mute !== undefined) t.mute = !!op.mute
    else if (op.gain !== undefined) t.gain = clamp(op.gain, -30, 9)
    if (!d.tracks.some(isLayer) && op.remove) d.heard = []
    listen(d)
    rewrite(d)
    reform(d)
    return {
      text: `Loop ${t.number} ${op.remove ? 'removed' : op.mute ? 'off' : op.mute === false ? 'on' : 'level changed'}`,
    }
  },
  // One player at an exact loudness, in percent of normal. Asking twice changes nothing the second time. Zero is out.
  level(d, op) {
    const id = op.part,
      pct = Math.round(clamp(+op.percent, 0, 150))
    if (!Number.isFinite(pct)) fail('Tell me how loud, from 0 to 150 percent.')
    let t = d.tracks.find((x) => x.id === id)
    if (!t && !PARTS[id]) fail(`There is no part called ${id}.`)
    if (!pct) {
      if (t && isLayer(t)) t.mute = true
      else d.tracks = d.tracks.filter((x) => x.id !== id)
    } else {
      if (!t) {
        OPS.band(d, { part: id, action: 'on' })
        t = d.tracks.find((x) => x.id === id)
      }
      t.norm = normal(d, t)
      t.mute = false
      t.gain = clamp(t.norm + 20 * Math.log10(pct / 100), -30, 9)
    }
    reform(d)
    return { text: pct ? `${titleOf(t)} at ${pct}%` : `${t ? titleOf(t) : PARTS[id].name} off` }
  },
  tighten(d, op) {
    d.quantize = { on: op.on ?? d.quantize.on, strength: op.strength ?? d.quantize.strength, grid: 0.5 }
    relayer(d)
    return {
      text: d.quantize.on
        ? `Timing tightened ${Math.round(d.quantize.strength * 100)}%`
        : 'Your own timing',
    }
  },
  whole_song(d, op) {
    if (op.on && !d.tracks.length)
      fail('There is nothing to make a song from yet. Record a loop or bring in the band.')
    d.song = !!op.on
    reform(d)
    return { text: op.on ? `Whole song: ${d.form.map((s) => s.name).join(', ')}` : 'Back to one loop' }
  },
  // Everything moves together: the tune, the chords, your loops and the band.
  transpose(d, op) {
    const by = Math.round(op.by),
      to = (d.shift ?? 0) + by
    if (!by) fail('Tell me higher or lower.')
    if (Math.abs(to) > 7) fail(`That is as ${by > 0 ? 'high' : 'low'} as I can take it.`)
    if (!d.chart && !d.tracks.length) fail('Start a song first, and then I can move it.')
    d.shift = to
    if (d.jam?.key) {
      const k = parseChord(d.jam.key)
      d.jam = { ...d.jam, key: NAMES[(k.root + by + 12) % 12] + k.quality }
    }
    const up = (n) => ({ ...n, pitch: n.pitch + by })
    if (d.chart)
      d.chart = d.chart.map((c) => {
        const p = parseChord(c.name)
        return { ...c, name: NAMES[(p.root + by + 12) % 12] + p.quality }
      })
    if (d.tune) d.tune = d.tune.map(up)
    if (d.heard) d.heard = d.heard.map(up)
    for (const t of layers(d)) if (INSTRUMENTS[t.instrument].role !== 'drums') t.raw = t.raw.map(up)
    relayer(d)
    listen(d)
    rewrite(d)
    return { text: `${by > 0 ? 'Up' : 'Down'} to ${d.harmony.key?.name ?? 'a new key'}` }
  },
  meter(d, op) {
    if (d.tracks.length) fail('Start a new empty loop to change the beats in a bar.')
    d.bpb = op.bpb
    return { text: `${op.bpb} beats in a bar` }
  },
})
