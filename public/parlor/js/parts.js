// The band parts. Drums, bass and keys come from the shared arranger. The rest are written here, from what you play or from the song you are singing.
import { generate } from '../../js/arranger.js'
import { INSTRUMENTS, DRUM } from '../../js/catalog.js'
import { mod } from '../../js/theory.js'

export const PARTS = {
  drums: {
    name: 'Drums',
    color: '#38b6ff',
    role: 'drums',
    instrument: 'studio_drums',
    gain: -3,
    pan: 0,
    style: 'pop',
  },
  keys: {
    name: 'Keys',
    color: '#3ddc97',
    role: 'piano',
    instrument: 'electric_piano',
    gain: -8.5,
    pan: 0.3,
    style: 'comp',
  },
  strings: {
    name: 'Low strings',
    color: '#ff5252',
    role: 'strings',
    instrument: 'low_strings',
    gain: -12.5,
    pan: -0.25,
  },
  bass: {
    name: 'Bass',
    color: '#6169ff',
    role: 'bass',
    instrument: 'electric_bass',
    gain: -4,
    pan: 0,
    style: 'roots',
  },
  voices: {
    name: 'Backing voices',
    color: '#ff9142',
    role: 'strings',
    instrument: 'choir',
    gain: -8,
    pan: 0.15,
  },
  flute: { name: 'Flute', color: '#8ee0ff', role: 'melody', instrument: 'flute', gain: -9, pan: 0.35 },
  bells: {
    name: 'Sleigh bells',
    color: '#ffd86b',
    role: 'drums',
    instrument: 'sleigh_bells',
    gain: -9,
    pan: -0.3,
  },
  horns: { name: 'Horns', color: '#ff8fc7', role: 'melody', instrument: 'horns', gain: -6.5, pan: 0.28 },
  guitar: {
    name: 'Guitar',
    color: '#e8b86a',
    role: 'guitar',
    instrument: 'steel_guitar',
    gain: -3.5,
    pan: -0.38,
  },
}
export const LAYER_COLORS = ['#e9e4da', '#c9b8ff', '#9fe3d6', '#ffd37a', '#f7a8c4', '#a8d1ff']
export const FEELS = {
  mellow: ['ballad', 0.3, 0.4],
  steady: ['pop', 0.5, 0.55],
  rolling: ['pop', 0.8, 0.6],
  driving: ['boom_bap', 0.7, 0.72],
  jazzy: ['jazz', 0.5, 0.5],
  waltz: ['ballad', 0.4, 0.45],
}

const near = (pc, ref, lo, hi) => {
  let best = null
  for (let p = lo; p <= hi; p++)
    if (mod(p, 12) === pc && (best === null || Math.abs(p - ref) < Math.abs(best - ref))) best = p
  return best ?? lo
}
// Bars with nothing heard carry on with the chord before them, so the band never drops a hole in the loop.
export function filled(chords) {
  const first = chords.find((c) => c.root !== null)
  if (!first) return []
  const out = []
  let last = first
  for (const c of chords) {
    const use = c.root === null ? last : c
    const p = out.at(-1)
    if (p && p.root === use.root && p.quality === use.quality) p.dur += c.dur
    else out.push({ ...use, start: c.start, dur: c.dur })
    last = use
  }
  return out
}
// The note your right hand leans on over a span: how long, how hard, and whether it belongs to the chord.
export function hook(notes, from, to, chord) {
  const w = new Map()
  for (const n of notes) {
    if (n.pitch < 60) continue
    const len = Math.min(to, n.start + (n.sus ?? n.dur)) - Math.max(from, n.start)
    if (len <= 0.05) continue
    const pc = mod(n.pitch, 12),
      fits = chord.pcs.includes(pc) ? 1.5 : 0.6
    const x = w.get(pc) ?? { pc, w: 0, pitch: n.pitch }
    x.w += Math.min(len, 2) * (0.4 + n.vel / 127) * fits * (n.pitch >= 67 ? 1.2 : 1)
    x.pitch = Math.max(x.pitch, n.pitch)
    w.set(pc, x)
  }
  return [...w.values()].sort((a, b) => b.w - a.w)[0] ?? null
}
const spans = (c) =>
  c.dur >= 4
    ? [
        [c.start, c.start + c.dur / 2],
        [c.start + c.dur / 2, c.start + c.dur],
      ]
    : [[c.start, c.start + c.dur]]

function voices({ chords, take, p }) {
  const out = [],
    vel = 0.34 + p.dynamics * 0.5
  let top = 72,
    low = null
  for (const c of chords) {
    let tune = null
    for (const [a, z] of spans(c)) {
      const h = hook(take.notes, a, z, c),
        pc = h && c.pcs.includes(h.pc) ? h.pc : h && h.w > 1.6 ? h.pc : (c.pcs[1] ?? c.pcs[0]),
        pitch = near(pc, h ? Math.min(79, Math.max(67, h.pitch)) : top, 65, 79)
      if (tune && tune.pitch === pitch) tune.dur += z - a
      else out.push((tune = { start: a, dur: z - a, pitch, vel: vel * 1.08 }))
      top = pitch
    }
    const under = c.pcs.filter((x) => x !== mod(top, 12)).slice(0, p.density < 0.35 ? 1 : 2)
    low = under.map((pc, i) => near(pc, low?.[i] ?? [62, 57][i], 53, 66))
    for (const pitch of new Set(low)) out.push({ start: c.start, dur: c.dur, pitch, vel: vel * 0.86 })
  }
  return out
}
function lowStrings({ chords, take, p }) {
  const out = [],
    vel = 0.4 + p.dynamics * 0.5
  let line = 55
  for (const c of chords) {
    const root = near(c.root, 43, 38, 50),
      third = c.pcs[1] ?? c.pcs[0],
      fifth = c.pcs[2] ?? c.pcs[0]
    out.push({ start: c.start, dur: c.dur, pitch: root, vel })
    const parts =
      c.dur >= 4 && p.density >= 0.35
        ? [
            [0, 0.5, third],
            [0.5, 0.25, fifth],
            [0.75, 0.25, hook(take.notes, c.start, c.start + c.dur, c)?.pc ?? fifth],
          ]
        : [[0, 1, third]]
    for (const [a, d, pc] of parts) {
      const pitch = near(c.pcs.includes(pc) ? pc : fifth, line, 50, 65)
      const prev = out.at(-1)
      if (a && prev.pitch === pitch) prev.dur += d * c.dur
      else out.push({ start: c.start + a * c.dur, dur: d * c.dur, pitch, vel: vel * 0.92 })
      line = pitch
    }
  }
  return out
}

// The flute sings the tune an octave up when there is one. Otherwise it floats above the chords on long notes.
function flute({ chords, take, p }) {
  const vel = 0.42 + p.dynamics * 0.4,
    tune = take.chart ? take.notes : []
  if (tune.length) {
    const up = Math.max(...tune.map((n) => n.pitch)) <= 80 ? 12 : 0
    return tune.map((n) => ({ start: n.start, dur: n.dur, pitch: n.pitch + up, vel }))
  }
  let last = 79
  return chords.flatMap((c) =>
    spans(c).map(([a, z]) => {
      const h = hook(take.notes, a, z, c),
        pc = h && c.pcs.includes(h.pc) ? h.pc : (c.pcs[1] ?? c.pcs[0])
      last = near(pc, last, 72, 88)
      return { start: a, dur: z - a, pitch: last, vel }
    }),
  )
}
// Three horns. In a song's introduction they call the singer in, then leave a breath. Under the words they only hold the chords, below the tune, or play them short when the music is brisk.
function horns({ chords, take, p }) {
  const out = [],
    vel = 0.36 + p.dynamics * 0.42,
    { bpb } = take,
    lead = (take.intro ?? 0) * bpb,
    late = take.triplet ? 2 / 3 : 0.5,
    short = take.bpm >= 108 || p.density >= 0.75
  let hand = [65, 60, 55]
  const hold = (c, at, dur, v = 1, n = p.density < 0.35 ? 2 : 3) => {
    const pcs =
      c.pcs.length > 3 ? [c.pcs[3], c.pcs[1], c.root] : [c.pcs[2] ?? c.root, c.pcs[1] ?? c.root, c.root]
    if (at !== hand.at) {
      hand = Object.assign(
        pcs.map((pc, i) => near(pc, hand[i], [58, 54, 50][i], [69, 65, 61][i])),
        { at },
      )
    }
    for (const pitch of [...new Set(hand)].slice(0, n)) out.push({ start: at, dur, pitch, vel: vel * v })
  }
  for (const c of chords) {
    for (let bar = Math.floor(c.start / bpb + 1e-6); bar * bpb < c.start + c.dur - 1e-6; bar++) {
      const a = Math.max(c.start, bar * bpb),
        z = Math.min(c.start + c.dur, (bar + 1) * bpb),
        len = z - a
      if (a < lead) {
        if (bar === 0) {
          const low = near(c.pcs[2] ?? c.root, 55, 50, 61),
            mid = near(c.root, low + 5, low + 1, 67),
            top = near(c.pcs[1] ?? c.root, mid + 4, mid + 1, 71),
            end = bpb > 3 ? 2 : 1
          out.push(
            { start: 0, dur: end - 0.6, pitch: low, vel },
            { start: end - 1 + late, dur: 0.3, pitch: low, vel: vel * 0.9 },
            { start: end, dur: 0.9, pitch: mid, vel: vel * 1.05 },
            { start: end + 1, dur: bpb - end - 1.1, pitch: top, vel: vel * 1.12 },
          )
        } else hold(c, a, Math.max(1, len - 1), 0.9)
      } else if (!short) hold(c, a, Math.max(0.5, len - (len >= 2 ? 0.3 : 0.1)), 0.86)
      else if (take.chart && !take.made) {
        if (bar % 2) hold(c, a, Math.min(len, Math.max(0.4, len - 1.4)), 0.95)
        else
          for (const k of bpb === 3 ? [0, 1, 2] : [0, 1])
            if (k < len - 0.01) hold(c, a + k, 0.4, k ? 0.8 : 1)
      } else
        for (const [k, d] of bar % 2
          ? [
              [0, 0.35],
              [1 + late, 1.2],
            ]
          : [
              [1 + late, 0.3],
              [bpb - 1 + late, 0.3],
            ])
          if (k < len - 0.05) hold(c, a + k, Math.min(d, len - k), 1)
    }
  }
  return out
}
// A shake on every beat, a small one between, and the first beat of the bar a little stronger.
function bells({ take, p }) {
  const out = [],
    vel = 0.34 + p.dynamics * 0.4,
    mid = take.triplet ? 2 / 3 : 0.5
  for (let b = 0; b < take.bars * take.bpb; b++) {
    out.push({ start: b, dur: 0.2, pitch: 84, vel: vel * (b % take.bpb ? 0.85 : 1.1) })
    if (p.density >= 0.35) out.push({ start: b + mid, dur: 0.2, pitch: 84, vel: vel * 0.5 })
  }
  return out
}
// A pianist for singers: the left hand on the root, the right hand rolling through the chord, and the tune on top, softly.
function accompany({ chords, take, p }) {
  const out = [],
    vel = 0.34 + p.dynamics * 0.3,
    step = take.triplet ? 1 / 3 : 0.5,
    brisk = take.bpm >= 108
  let low = 45
  for (const c of chords) {
    const third = c.pcs[1] ?? c.pcs[0],
      hand = [
        near(third, 57, 53, 64),
        near(c.pcs[2] ?? c.root, 60, 55, 67),
        near(c.root, 63, 58, 69),
      ].sort((a, b) => a - b),
      end = c.start + c.dur
    for (let b = c.start; b < end; b = (Math.floor(b / take.bpb + 1e-6) + 1) * take.bpb) {
      const bar = Math.min(end, (Math.floor(b / take.bpb + 1e-6) + 1) * take.bpb)
      low = near(c.root, low, 38, 50)
      if (brisk)
        for (let k = b; k < bar - 0.01; k++) {
          const strong = take.bpb === 3 ? k === b : (k - b) % 2 === 0
          if (strong)
            out.push({
              start: k,
              dur: 0.9,
              pitch: (k - b) % 4 === 2 ? near(c.pcs[2] ?? c.root, low, 36, 50) : low,
              vel: vel * 1.1,
            })
          else for (const q of hand) out.push({ start: k, dur: 0.5, pitch: q, vel: vel * 0.75 })
        }
      else {
        out.push({ start: b, dur: bar - b, pitch: low, vel: vel * 1.1 })
        const roll = [hand[0], hand[1], hand[2], hand[1]]
        for (let i = 0, k = b + step; k < bar - 0.01; i++, k = b + step * (i + 1))
          out.push({
            start: k,
            dur: Math.min(1.4, bar - k),
            pitch: take.triplet
              ? [hand[0], hand[1], hand[2], hand[2], hand[1], hand[0]][i % 6]
              : roll[i % 4],
            vel: vel * (Math.abs(k - Math.round(k)) < 0.01 ? 0.8 : 0.68),
          })
      }
    }
  }
  for (const n of take.notes) out.push({ start: n.start, dur: n.dur, pitch: n.pitch, vel: vel * 1.05 })
  return out
}
// A folk guitarist: the thumb keeps the bass, the fingers pick through the chord, and the strings ring. Played harder or busier, it turns into a gentle strum.
function guitar({ chords, take, p }) {
  const out = [],
    vel = 0.4 + p.dynamics * 0.4,
    { bpb } = take,
    tri = take.triplet,
    step = tri ? 1 / 3 : p.density < 0.35 || take.bpm >= 152 ? 1 : 0.5,
    strum = p.density >= 0.7 || p.dynamics >= 0.68
  let top = 64
  for (const c of chords) {
    const end = c.start + c.dur,
      third = c.pcs[1] ?? c.pcs[0],
      fifth = c.pcs[2] ?? c.pcs[0],
      root = near(c.root, 45, 40, 51),
      low = near(fifth, root + 5, 42, 54)
    top = near(
      c.pcs.includes(mod(top, 12))
        ? mod(top, 12)
        : c.pcs.reduce((a, b) =>
            Math.abs(near(b, top, 60, 71) - top) < Math.abs(near(a, top, 60, 71) - top) ? b : a,
          ),
      top,
      60,
      71,
    )
    const under = [third, fifth, c.root, c.pcs[3] ?? third]
        .map((pc) => near(pc, 58, 53, 66))
        .filter((q, i, all) => q < top && all.indexOf(q) === i)
        .sort((a, b) => b - a),
      high = under[0] ?? top,
      mid = under[1] ?? high
    // Every bar starts again with the thumb, and so does a chord that comes in partway through one.
    for (let a = c.start; a < end - 0.01;) {
      const z = Math.min(end, (Math.floor(a / bpb + 1e-6) + 1) * bpb),
        thumb = (i) => (i % 2 ? low : root),
        add = (at, pitch, v) => {
          if (at < z - 0.05) out.push({ start: at, dur: Math.min(2.2, end - at), pitch, vel: vel * v })
        }
      if (strum) {
        const swing = tri ? 2 / 3 : 0.5
        for (let k = 0; a + k < z - 0.01; k++) {
          if (bpb === 3 ? k === 0 : k % 2 === 0) {
            add(a + k, thumb(bpb === 3 ? 0 : k / 2), 1)
            if (k) add(a + k + swing, top, 0.5)
          } else {
            ;[mid, high, top].forEach((q, i) => add(a + k + i * 0.02, q, 0.72 + i * 0.05))
            if (p.density >= 0.5) [top, high].forEach((q, i) => add(a + k + swing + i * 0.02, q, 0.46))
          }
        }
      } else {
        const pick = tri
          ? [null, mid, high, top, high, mid]
          : step === 1
            ? [null, high, null, top]
            : bpb === 3
              ? [null, mid, high, top, high, mid]
              : [null, mid, high, top, null, mid, top, high]
        for (let i = 0, beat = 0; a + i * step < z - 0.01; i++) {
          const q = pick[i % pick.length]
          add(a + i * step, q ?? thumb(beat++), q === null ? 1 : i % 2 ? 0.66 : 0.76)
        }
      }
      a = z
    }
  }
  // One string sounds one note at a time.
  const last = new Map()
  for (const n of out.sort((x, y) => x.start - y.start)) {
    const was = last.get(n.pitch)
    if (was) was.dur = Math.min(was.dur, n.start - was.start)
    last.set(n.pitch, n)
  }
  return out.filter((n) => n.dur > 0.04)
}
// The hat fills in the other two thirds of each beat, quietly, the way a slow song in 12/8 is felt.
const thirds = (take, p) =>
  Array.from({ length: take.bars * take.bpb * 2 }, (_, i) => ({
    id: `drums-t${i}`,
    start: +(Math.floor(i / 2) + (1 + (i % 2)) / 3).toFixed(4),
    dur: 0.1,
    pitch: DRUM.closed,
    vel: Math.round((i % 2 ? 40 : 30) * (0.7 + p.dynamics * 0.6)),
    w: 0.4,
  }))
// Straight eighths become the long and short of a song in 12/8.
const lilt = (x) => {
  const b = Math.floor(x + 1e-6),
    f = x - b
  return b + Math.round(6 * (f < 0.5 ? (f * 4) / 3 : 2 / 3 + ((f - 0.5) * 2) / 3)) / 6
}

export function write(id, { take, harmony, params }) {
  const part = PARTS[id],
    chords = filled(harmony.chords)
  if (id !== 'drums' && id !== 'bells' && !chords.length) return []
  const own = { flute, bells, horns, guitar, ...(take.chart && !take.vamp ? { keys: accompany } : {}) }[
    id
  ]
  if (own) {
    const [lo, hi] = INSTRUMENTS[id === 'keys' ? 'concert_grand' : part.instrument].range
    return own({ chords, take, p: params })
      .filter((n) => n.pitch >= lo && n.pitch <= hi)
      .sort((a, b) => a.start - b.start || a.pitch - b.pitch)
      .map((n, i) => ({
        id: `${id}${params.seed}-${i}`,
        start: +n.start.toFixed(4),
        dur: +(n.dur * 0.97).toFixed(4),
        pitch: n.pitch,
        vel: Math.max(8, Math.min(120, Math.round(n.vel * 127))),
        w: 1,
      }))
  }
  if (id === 'voices' || id === 'strings') {
    const [lo, hi] = INSTRUMENTS[part.instrument].range
    return (id === 'voices' ? voices : lowStrings)({ chords, take, p: params })
      .filter((n) => n.pitch >= lo && n.pitch <= hi)
      .sort((a, b) => a.start - b.start || a.pitch - b.pitch)
      .map((n, i) => ({
        id: `${id}${params.seed}-${i}`,
        start: +n.start.toFixed(4),
        dur: +(n.dur * 0.985).toFixed(4),
        pitch: n.pitch,
        vel: Math.max(12, Math.min(120, Math.round(n.vel * 127))),
        w: 1,
      }))
  }
  return generate({
    take,
    harmony: { ...harmony, chords },
    instrument: part.instrument,
    params: { ...params, style: params.style ?? part.style },
  })
    .map((n) => ({
      ...n,
      id: `${id}-${n.id}`,
      start: take.triplet ? +lilt(n.start).toFixed(4) : n.start,
    }))
    .concat(id === 'drums' && take.triplet ? thirds(take, params) : [])
}
