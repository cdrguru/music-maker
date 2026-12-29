// Kai makes up a piece and plays it, for someone who only wants to listen. Styles, chords and a tune, written as a chart and two or three loops, so everything else in the room works on it.
import { OPS, EditError } from '../../js/session.js'
import { INSTRUMENTS } from '../../js/catalog.js'
import { analyse, parseChord, mod } from '../../js/theory.js'
import { generate } from '../../js/arranger.js'
import { listen, rewrite, reform } from './song.js'

const fail = (m) => {
  throw new EditError(m)
}
export const BARS = 16,
  LEADS = [
    'concert_grand',
    'electric_piano',
    'nylon_guitar',
    'steel_guitar',
    'electric_guitar',
    'flute',
    'clarinet',
    'trumpet',
    'horns',
    'strings',
    'organ',
    'choir',
    'unison_synth',
    'owl',
    'cat',
    'whale',
  ]
// One chord a bar, four lines of four: a line, the same line again, somewhere new, and home. Drums and bass name a pattern, how busy and how strong.
export const MADE = {
  cozy: {
    titles: ['By the Fire', 'Lamplight', 'Slippers and Tea'],
    bpm: 84,
    chords: 'Cmaj7 Am7 Fmaj7 G7 Cmaj7 Em7 Fmaj7 G7 Am7 Em7 Fmaj7 C Dm7 G7 C C',
    keys: [0, 5, -2],
    rhythm: 'lyrical',
    lead: 'concert_grand',
    second: 'clarinet',
    backing: 'nylon_guitar',
    pattern: 'arpeggio',
    band: { drums: ['brushes', 0.3, 0.35], bass: ['two_feel', 0.4, 0.45], strings: [null, 0.5, 0.4] },
  },
  jazzy: {
    titles: ['Corner Table', 'Blue Umbrella', 'Late Show'],
    bpm: 116,
    swing: true,
    chords: 'Dm7 G7 Cmaj7 A7 Dm7 G7 Em7 A7 Fmaj7 Bb7 Em7 A7 Dm7 G7 C6 C6',
    keys: [0, -2, 5],
    rhythm: 'bouncy',
    lead: 'clarinet',
    second: 'concert_grand',
    backing: 'electric_piano',
    pattern: 'comp',
    band: { drums: ['jazz', 0.5, 0.5], bass: ['walking', 0.6, 0.55] },
  },
  beat: {
    titles: ['Night Drive', 'Side Street', 'Low Lights'],
    bpm: 90,
    chords: 'Am7 Fmaj7 Dm7 Em7 Am7 Fmaj7 Dm7 E7 Fmaj7 G Em7 Am7 Dm7 E7 Am7 Am7',
    keys: [0, 2, -2],
    rhythm: 'beat',
    lead: 'flute',
    second: 'unison_synth',
    backing: 'electric_piano',
    pattern: 'comp',
    band: { drums: ['boom_bap', 0.7, 0.75], bass: ['pulse', 0.5, 0.65], voices: [null, 0.4, 0.4] },
  },
  upbeat: {
    titles: ['Open Windows', 'Good News', 'Saturday Morning'],
    bpm: 118,
    chords: 'C G Am F C G F G Am F C G F G C C',
    keys: [0, 2, -3],
    rhythm: 'bouncy',
    lead: 'concert_grand',
    second: 'flute',
    backing: 'steel_guitar',
    pattern: 'strum',
    band: { drums: ['pop', 0.6, 0.6], bass: ['pulse', 0.6, 0.55], voices: [null, 0.5, 0.45] },
  },
  christmas: {
    titles: ['Snow on the Porch', 'First Snow', 'Ribbons and Pine'],
    bpm: 104,
    chords: 'C Am F G7 C Am Dm G7 F C D7 G7 C F G7 C',
    keys: [0, 5, -2],
    rhythm: 'bouncy',
    lead: 'concert_grand',
    second: 'flute',
    backing: 'nylon_guitar',
    pattern: 'arpeggio',
    band: {
      bells: [null, 0.4, 0.5],
      drums: ['brushes', 0.35, 0.4],
      bass: ['two_feel', 0.4, 0.5],
      strings: [null, 0.5, 0.45],
      voices: [null, 0.4, 0.4],
    },
  },
  lullaby: {
    titles: ['Little Boat', 'Sleepy Moon', 'Soft Blanket'],
    bpm: 80,
    bpb: 3,
    chords: 'C F C G C F G C F C Dm G C G C C',
    keys: [0, 5, 2],
    rhythm: 'waltz',
    lead: 'flute',
    second: 'concert_grand',
    backing: 'nylon_guitar',
    pattern: 'arpeggio',
    band: { strings: [null, 0.3, 0.3] },
  },
  waltz: {
    titles: ['Paper Lanterns', 'The Long Hall', 'Once Around'],
    bpm: 126,
    bpb: 3,
    chords: 'C Am Dm G7 C Am D7 G7 F C E7 Am Dm G7 C C',
    keys: [0, 5, -2],
    rhythm: 'waltz',
    lead: 'clarinet',
    second: 'concert_grand',
    backing: 'steel_guitar',
    pattern: 'strum',
    band: { bass: ['roots', 0.4, 0.5], drums: ['ballad', 0.4, 0.4], strings: [null, 0.5, 0.45] },
  },
  folk: {
    titles: ['Gravel Road', 'Back Steps', 'Two Rivers'],
    bpm: 100,
    chords: 'C F C G C F G C Am F C G F G C C',
    keys: [0, 2, -5],
    rhythm: 'bouncy',
    lead: 'nylon_guitar',
    second: 'clarinet',
    backing: 'steel_guitar',
    pattern: 'strum',
    band: { bass: ['roots', 0.45, 0.5], drums: ['brushes', 0.4, 0.45] },
  },
  grand: {
    titles: ['Over the Ridge', 'The Far Shore', 'Morning Bells'],
    bpm: 74,
    chords: 'Am F C G Am F G E7 F G C Am F G Am Am',
    keys: [0, 2, -2],
    rhythm: 'lyrical',
    lead: 'strings',
    second: 'choir',
    backing: 'concert_grand',
    pattern: 'arpeggio',
    band: { strings: [null, 0.6, 0.6], bass: ['roots', 0.4, 0.5], drums: ['ballad', 0.45, 0.55] },
  },
  metal: {
    titles: ['Iron Weather', 'Black Mile', 'Hammer and Smoke'],
    bpm: 138,
    chords: 'Em Em C D Em Em G D Am Am C D Em C D Em',
    keys: [0, 1, 3],
    rhythm: 'lyrical',
    lead: 'electric_guitar',
    second: 'strings',
    backing: 'electric_guitar',
    pattern: 'riff',
    band: { drums: ['metal', 0.85, 0.95], bass: ['pulse', 0.9, 0.85] },
  },
  bossa: {
    titles: ['Warm Sand', 'Lemon Tree', 'Slow Tide'],
    bpm: 124,
    chords: 'Cmaj7 D7 Dm7 G7 Cmaj7 D7 Dm7 G7 Fmaj7 Fm6 Em7 A7 Dm7 G7 C6 C6',
    keys: [0, 5, -2],
    rhythm: 'beat',
    lead: 'flute',
    second: 'clarinet',
    backing: 'nylon_guitar',
    pattern: 'comp',
    band: { drums: ['bossa', 0.5, 0.4], bass: ['bossa', 0.5, 0.45] },
  },
}
export const STYLES = Object.keys(MADE)
// Rhythms for a bar of tune, in beats. A minus is a rest. The last list is how a line ends.
const RHYTHM = {
  lyrical: [
    [
      [1.5, 0.5, 1, 1],
      [2, 1, 1],
      [1, 1, 2],
      [1.5, 0.5, 2],
      [1, 0.5, 0.5, 2],
    ],
    [
      [3, -1],
      [2, -2],
    ],
  ],
  bouncy: [
    [
      [1, 0.5, 0.5, 1, 1],
      [0.5, 0.5, 1, 1, 1],
      [1.5, 0.5, 1, 1],
      [1, 1, 0.5, 0.5, 1],
      [1, 0.5, 0.5, 2],
    ],
    [
      [3, -1],
      [2, -2],
      [1, 2, -1],
    ],
  ],
  beat: [
    [
      [-0.5, 0.5, 0.5, 0.5, 1.5, 0.5],
      [1.5, 1.5, 1],
      [-0.5, 1, 0.5, 1, 1],
      [0.75, 0.75, 0.5, 2],
      [1.5, 0.5, 0.5, 1.5],
    ],
    [
      [1.5, 1.5, -1],
      [3, -1],
      [0.5, 2, -1.5],
    ],
  ],
  waltz: [
    [
      [2, 1],
      [1, 1, 1],
      [1.5, 0.5, 1],
      [1, 2],
    ],
    [[3], [2, -1]],
  ],
}
const rng = (seed) => {
  let a = (seed * 2654435761) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
// Measured on the same tune, so whoever plays it stands about as far above the band. In decibels.
const TRIM = {
  concert_grand: 4.5,
  flute: -5.5,
  clarinet: -4,
  trumpet: -4,
  horns: -2,
  electric_guitar: 2.5,
}
const CENTER = {
  owl: 66,
  cat: 66,
  whale: 63,
  flute: 76,
  clarinet: 70,
  trumpet: 70,
  horns: 65,
  strings: 71,
  choir: 70,
  nylon_guitar: 69,
  steel_guitar: 69,
  electric_guitar: 71,
  organ: 70,
}

// The notes that fit over one chord: the key, bent where the chord asks for something else.
function ladder(key, chord, lo, hi) {
  const pcs = new Set(key.scale)
  for (const c of chord.pcs)
    if (!pcs.has(c)) {
      for (const x of [mod(c - 1, 12), mod(c + 1, 12)])
        if (pcs.has(x) && !chord.pcs.includes(x)) {
          pcs.delete(x)
          break
        }
      pcs.add(c)
    }
  const out = []
  for (let p = lo; p <= hi; p++) if (pcs.has(mod(p, 12))) out.push(p)
  return out
}
// A tune in four lines. The first idea comes back, a little changed, so there is something to hum.
export function tune({
  chords,
  key,
  bpb,
  rhythm,
  lead,
  seed,
  swing = false,
  variation = false,
  bars = BARS,
}) {
  const rand = rng(seed + (variation ? 977 : 0)),
    one = (l) => l[Math.floor(rand() * l.length)],
    [cells, ends] = RHYTHM[bpb === 3 ? 'waltz' : rhythm === 'waltz' ? 'lyrical' : rhythm]
  const [low, high] = INSTRUMENTS[lead].range,
    mid = CENTER[lead] ?? 74,
    lo = Math.max(low, mid - 9),
    hi = Math.min(high, mid + 11)
  const idea = (busy) => {
    const a = one(cells),
      b = one(cells),
      walk = (n, up) => {
        let x = 0
        return Array.from({ length: n }, (_, i) => {
          const y = x
          x += (rand() < 0.72 ? 1 : 2) * (rand() < (i < n / 2 === up ? 0.7 : 0.32) ? 1 : -1)
          return y
        })
      }
    return {
      cells: [a, b, busy ? b : a],
      walks: [walk(a.length, true), walk(b.length, false)],
      end: one(ends),
    }
  }
  const A = idea(false),
    B = idea(true),
    lines =
      bars === 12
        ? [
            [A, 0, 0],
            [A, 0, 1],
            [B, 3, 2],
          ]
        : [
            [A, 0, 0],
            [A, 0, 1],
            [B, 3, 0],
            [A, 0, 2],
          ],
    out = []
  let last = mid
  lines.forEach(([x, lift, ending], line) => {
    for (let k = 0; k < 4; k++) {
      const bar = line * 4 + k,
        cell = k === 3 ? x.end : x.cells[k],
        walk = k === 3 ? [0, -1, 0] : x.walks[k === 1 ? 1 : 0],
        step = lift + (k === 2 ? 1 : 0)
      let at = bar * bpb,
        n = 0
      for (const len of cell) {
        const d = Math.abs(len)
        if (len > 0) {
          const c =
              chords.find((q) => at >= q.start - 1e-6 && at < q.start + q.dur - 1e-6) ?? chords.at(-1),
            rung = ladder(key, c, lo, hi),
            home = rung.reduce((p, q, i) => (Math.abs(q - mid) < Math.abs(rung[p] - mid) ? i : p), 0)
          let i = Math.max(0, Math.min(rung.length - 1, home + step + (walk[n] ?? 0))),
            strong = d >= 1 || (Math.abs(at - Math.round(at)) < 1e-6 && (at - bar * bpb) % 2 === 0)
          const near = (want) => {
            let best = null
            rung.forEach((p, j) => {
              if (
                want(mod(p, 12)) &&
                (best === null ||
                  Math.abs(j - i) + Math.abs(p - last) / 8 <
                    Math.abs(best - i) + Math.abs(rung[best] - last) / 8)
              )
                best = j
            })
            return best ?? i
          }
          if (k === 3) i = near((pc) => (ending === 2 ? pc === c.root : c.pcs.slice(0, 3).includes(pc)))
          else if (strong) i = near((pc) => c.pcs.includes(pc))
          // Never more than a sixth in one jump, and never the same note four times running.
          if (Math.abs(rung[i] - last) > 9 && out.length)
            i = rung.reduce(
              (p, q, j) =>
                c.pcs.includes(mod(q, 12)) &&
                (ending < 2 || k < 3 || mod(q, 12) === c.root) &&
                (p < 0 || Math.abs(q - last) < Math.abs(rung[p] - last))
                  ? j
                  : p,
              -1,
            )
          if (out.length > 2 && k < 3 && out.slice(-3).every((o) => o.pitch === rung[i])) {
            const stuck = mod(rung[i], 12)
            i = near((pc) => pc !== stuck && (!strong || c.pcs.includes(pc)))
          }
          out.push({
            start: at,
            dur: d,
            pitch: rung[i],
            vel: Math.round((strong ? 84 : 72) + rand() * 8 + (line === 2 ? 5 : 0)),
          })
          last = rung[i]
        }
        n++
        at += d
      }
    }
  })
  return out.map((o, i) => {
    const f = o.start - Math.floor(o.start + 1e-6),
      start = swing && Math.abs(f - 0.5) < 1e-6 ? Math.floor(o.start) + 2 / 3 : o.start
    return {
      id: `m${seed}-${i}`,
      start: +start.toFixed(4),
      dur: +(o.dur * 0.94 - (start - o.start)).toFixed(4),
      pitch: o.pitch,
      vel: o.vel,
    }
  })
}
// A heavy riff: short muted notes on the low string, broken by power chords. One idea for the first bars, a second for the third line, and big held chords to end each line.
const CHUG = {
  gallop: [
    [0, 0.5],
    [0.5, 0.25],
    [0.75, 0.25],
  ],
  eighths: [
    [0, 0.5],
    [0.5, 0.5],
  ],
  run: [
    [0, 0.25],
    [0.25, 0.25],
    [0.5, 0.25],
    [0.75, 0.25],
  ],
  push: [
    [0, 0.5],
    [0.5, 0.5, 1],
  ],
  hit: [[0, 1, 1]],
}
const RIFFS = [
  ['hit', 'gallop', 'gallop', 'push'],
  ['gallop', 'gallop', 'push', 'hit'],
  ['eighths', 'push', 'gallop', 'hit'],
  ['hit', 'push', 'eighths', 'run'],
  ['gallop', 'hit', 'gallop', 'push'],
  ['push', 'eighths', 'gallop', 'gallop'],
]
export function riff({ chords, bpb, seed, bars = BARS }) {
  const rand = rng(seed + 31),
    a = Math.floor(rand() * RIFFS.length),
    b = (a + 1 + Math.floor(rand() * (RIFFS.length - 1))) % RIFFS.length,
    out = []
  const note = (start, dur, pitch, vel) =>
      out.push({ id: `r${seed}-${out.length}`, start: +start.toFixed(4), dur, pitch, vel }),
    power = (at, dur, root, vel) => {
      for (const [i, up] of [0, 7, 12].entries()) note(at, dur, root + up, vel - i * 4)
    }
  for (let bar = 0; bar < bars; bar++) {
    const at = bar * bpb,
      c = chords.find((q) => at >= q.start - 1e-6 && at < q.start + q.dur - 1e-6) ?? chords.at(-1),
      root = 40 + mod(c.root - 4, 12),
      line = Math.floor(bar / 4)
    if (bar % 4 === 3) {
      power(at, bpb / 2 - 0.1, root, 108)
      power(at + bpb / 2, bpb / 2 - 0.15, root, 104)
      continue
    }
    RIFFS[line === 2 ? b : a].forEach((cell, k) => {
      for (const [o, d, open] of CHUG[cell])
        open || (k === 0 && o === 0)
          ? power(at + k + o, d * 0.9, root, 106)
          : note(at + k + o, 0.14, c.root === 4 || rand() < 0.75 ? root : root + 12, o ? 84 : 94)
    })
  }
  return out
}
// "Am7 F C G7", one chord a bar. Two chords in a bar are joined by a slash and a space is a bar line: a list works too.
export function readChords(x, bpb) {
  const list = (Array.isArray(x) ? x : String(x).split(/[\s,|]+/))
    .map((c) => String(c).trim())
    .filter(Boolean)
  if (![4, 8, 12, 16].includes(list.length)) fail('Give me 4, 8, 12 or 16 chords, one for each bar.')
  const good = list.map((c) => parseChord(c)?.name ?? fail(`I cannot read "${c}" as a chord.`))
  return Array.from({ length: good.length === 12 ? 12 : BARS }, (_, i) => ({
    name: good[i % good.length],
    beats: bpb,
  }))
}
export function plan(o = {}) {
  const style = MADE[o.style] ? o.style : 'cozy',
    m = MADE[style],
    seed = o.seed ?? 1,
    bpb = m.bpb ?? 4,
    lead = LEADS.includes(o.lead) ? o.lead : m.lead,
    second = m.second === lead ? (m.lead === lead ? 'concert_grand' : m.lead) : m.second
  return {
    style,
    seed,
    bpb,
    title:
      String(o.title ?? '')
        .trim()
        .slice(0, 40) || m.titles[seed % m.titles.length],
    bpm: Math.max(50, Math.min(180, Math.round(o.bpm || m.bpm + (seed % 3) * 2 - 2))),
    shift: o.chords ? 0 : m.keys[seed % m.keys.length],
    chords: o.chords ?? null,
    lead,
    second: second === lead ? 'flute' : second,
    backing: LEADS.includes(o.backing) ? o.backing : m.backing,
    band: o.band ?? null,
  }
}
const layer = (id, number, instrument, notes, gain, pan, bars) => ({
  id,
  kind: 'layer',
  number,
  role: INSTRUMENTS[instrument].role,
  instrument,
  params: { fromBar: 1, toBar: null },
  gain,
  pan,
  mute: false,
  solo: false,
  edited: true,
  raw: notes,
  bars,
  grid: 1 / 12,
  notes,
})
// Who plays when. It goes round until someone stops it. Anyone asked for later plays all the time, so a request is heard at once.
export function madeForm(d) {
  const all = d.tracks.map((t) => t.id),
    core = new Set(['made-lead', 'made-second', ...d.made.core]),
    pick = (...no) => all.filter((id) => !core.has(id) || !no.includes(id)),
    warm = ['strings', 'voices']
  return [
    ['Tune', pick('made-second', ...warm), 0.96],
    ['Fuller', pick('made-second'), 1.04],
    ['A new voice', pick('made-lead', 'voices'), 0.98],
    ['Everyone', pick('made-second'), 1.1],
    ...(d.song ? [['Ending', all.filter((id) => id === 'made-backing' || warm.includes(id)), 0.7]] : []),
  ]
    .filter(([, p]) => p.length)
    .map(([name, parts, level]) => ({ name, parts, vocal: null, level }))
}

OPS.make = (d, op) => {
  const p = op.plan,
    m = MADE[p.style],
    chart = p.chords
      ? readChords(p.chords, p.bpb)
      : m.chords.split(' ').map((name) => ({ name, beats: p.bpb }))
  d.tracks = []
  d.heard = []
  for (const k of ['intro', 'passes', 'triplet', 'song', 'together', 'vamp', 'jam']) delete d[k]
  const bars = chart.length
  Object.assign(d, {
    made: { ...p, core: ['made-backing', ...Object.keys(p.band ?? m.band)] },
    title: p.title,
    shift: 0,
    chart,
    tune: [],
    bpb: p.bpb,
    bars,
    bpm: p.bpm,
  })
  listen(d)
  const { key, chords } = d.harmony,
    sing = (lead, variation) =>
      tune({
        chords,
        key,
        bpb: p.bpb,
        rhythm: m.rhythm,
        lead,
        seed: p.seed,
        swing: m.swing,
        variation,
        bars,
      }),
    one = sing(p.lead, false)
  const back =
    m.pattern === 'riff'
      ? riff({ chords, bpb: p.bpb, seed: p.seed, bars }).map((n) => ({ ...n, id: `b-${n.id}` }))
      : generate({
          take: d.take,
          harmony: d.harmony,
          instrument: p.backing,
          params: {
            style: p.pattern ?? m.pattern,
            density: 0.5,
            dynamics: 0.45,
            leaveSpace: true,
            seed: p.seed,
          },
        })
  d.tune = one.map((n) => ({ ...n }))
  listen(d)
  d.tracks.push(
    layer('made-lead', 1, p.lead, one, TRIM[p.lead] ?? 0, 0.05, bars),
    layer('made-second', 2, p.second, sing(p.second, true), (TRIM[p.second] ?? 0) - 1, -0.2, bars),
  )
  if (back.length)
    d.tracks.push(
      layer(
        'made-backing',
        3,
        p.backing,
        back,
        m.pattern === 'strum' ? -6 : m.pattern === 'riff' ? -2.5 : -3,
        0.3,
        bars,
      ),
    )
  for (const [id, x] of Object.entries(p.band ?? m.band)) {
    const [style, density, dynamics] = Array.isArray(x) ? x : [null, 0.5, 0.5]
    OPS.band(d, { part: id, action: 'on' })
    const t = d.tracks.find((q) => q.id === id)
    Object.assign(t.params, { style: style ?? t.params.style, density, dynamics, seed: p.seed })
  }
  rewrite(d)
  if (p.shift) {
    OPS.transpose(d, { by: p.shift })
    d.shift = 0
  }
  reform(d)
  return { text: `${p.title}, a new piece` }
}
