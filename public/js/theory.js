// Harmony: note names, chord estimates with alternatives, key estimates with alternatives.
export const mod = (n, m) => ((n % m) + m) % m
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const SHARP_KEYS = new Set([7, 2, 9, 4, 11]) // major keys written with sharps

export const pcName = (pc, flats = true) => (flats ? FLAT : SHARP)[mod(pc, 12)]
export const noteName = (p, flats = true) => pcName(p, flats) + (Math.floor(p / 12) - 1)
export const freq = (p) => 440 * 2 ** ((p - 69) / 12)

export const QUALITIES = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  m7b5: [0, 3, 6, 10],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  aug: [0, 4, 8],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  '7sus4': [0, 5, 7, 10],
  6: [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  mMaj7: [0, 3, 7, 11],
  5: [0, 7],
}
// A small cost for rarer readings, so the plain name wins when the notes do not decide.
const PRIOR = {
  '': 0.04,
  m: 0.04,
  7: 0.02,
  maj7: 0.02,
  m7: 0.02,
  m7b5: -0.03,
  dim: -0.05,
  dim7: -0.04,
  aug: -0.08,
  sus4: -0.05,
  sus2: -0.09,
  '7sus4': -0.07,
  6: -0.05,
  m6: -0.06,
  mMaj7: -0.1,
  5: -0.08,
}
const DEGREE = [
  'root',
  'flat ninth',
  'ninth',
  'minor third',
  'major third',
  'fourth',
  'flat fifth',
  'fifth',
  'sharp fifth',
  'sixth',
  'flat seventh',
  'major seventh',
]

export function parseChord(name) {
  const m = /^([A-Ga-g])([#b♯♭]?)(.*)$/.exec(String(name).trim())
  if (!m) return null
  const root = mod(
    { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()] +
      (/[#♯]/.test(m[2]) ? 1 : /[b♭]/.test(m[2]) ? -1 : 0),
    12,
  )
  let q = m[3]
    .replace(/^(maj|major|M|Δ)7$/, 'maj7')
    .replace(/^(min|minor|-)(7?)$/, 'm$2')
    .replace(/^(maj|major)$/, '')
    .replace(/^(ø|min7b5|m7♭5)$/, 'm7b5')
    .replace(/^sus$/, 'sus4')
  // Colours above the seventh are read as the seventh chord underneath, and the name shown says so.
  if (!(q in QUALITIES))
    q = q
      .replace(/[()\s]/g, '')
      .replace(/\/([A-Ga-g][#b]?)$/, '')
      .replace(/^(?:maj|M|Δ)(?:7|9|11|13).*$/, 'maj7')
      .replace(/^(?:m|min|-)(?:7|9|11|13)(?!b5).*$/, 'm7')
      .replace(/^(?:7|9|11|13)sus.*$/, 'sus4')
      .replace(/^(?:7|9|11|13)(?:[#b]\d+|alt)*$/, '7')
      .replace(/^(?:6\/9|69)$/, '6')
      .replace(/^madd9$/, 'm')
      .replace(/^add9$/, '')
  if (!(q in QUALITIES)) return null
  return chordOf(root, q)
}
export function chordOf(root, quality, flats = true) {
  return {
    root,
    quality,
    pcs: QUALITIES[quality].map((i) => mod(root + i, 12)),
    name: pcName(root, flats) + quality,
  }
}
export function degreeOf(pitch, chord) {
  const i = mod(pitch - chord.root, 12)
  if (chord.quality === 'dim7' && i === 9) return 'diminished seventh'
  return DEGREE[i]
}

function scoreChord(h, bassPc, root, q) {
  const iv = QUALITIES[q]
  let s = 0
  for (let i = 0; i < 12; i++) {
    const w = h[mod(root + i, 12)]
    if (!w) continue
    if (iv.includes(i)) s += w * (i === 7 ? 0.85 : 1)
    else s -= w * (i === 2 || i === 9 ? 0.55 : 1.1)
  }
  for (const i of iv) if (h[mod(root + i, 12)] < 0.04) s -= i === 7 ? 0.1 : i === 0 ? 0.3 : 0.32
  if (bassPc === root) s += 0.28
  else if (bassPc >= 0 && iv.includes(mod(bassPc - root, 12))) s += 0.04
  return s + PRIOR[q]
}

// Weighted pitch classes sounding in [a, b). A note that began well before the span counts for less.
function histogram(notes, a, b) {
  const h = new Array(12).fill(0)
  let bass = Infinity,
    total = 0
  const lows = []
  for (const n of notes) {
    const len = n.sus ?? n.dur
    const ov = Math.min(b, n.start + len) - Math.max(a, n.start)
    if (ov <= 0.04) continue
    const carried = n.start < a - 0.3
    if (!carried && n.start > b - 0.2 && n.start + len > b + 0.1) continue // belongs to the next span
    const w =
      Math.min(ov, 4) ** 0.6 *
      (0.35 + n.vel / 127) *
      (carried ? 0.3 : 1) *
      (n.pitch >= 74 ? 0.6 : n.pitch < 55 ? 1.15 : 1)
    h[mod(n.pitch, 12)] += w
    total += w
    if (!carried) lows.push(n)
  }
  if (total) for (let i = 0; i < 12; i++) h[i] /= total
  // The bass is the lowest note struck as the span begins. A different low note later hints at another chord.
  const from = lows.length ? Math.min(...lows.map((n) => n.start)) : 0
  for (const n of lows) if (n.start < from + 0.3 && n.pitch < bass) bass = n.pitch
  const opening = new Set(lows.filter((n) => n.start < from + 0.3).map((n) => mod(n.pitch, 12)))
  const later = lows
    .filter(
      (n) =>
        n.start >= from + 0.3 &&
        !opening.has(mod(n.pitch, 12)) &&
        n.pitch < Math.min(56, bass + 6) &&
        mod(n.pitch - bass, 12) !== 0,
    )
    .map((n) => mod(n.pitch, 12))
  return { h, bass: Number.isFinite(bass) ? mod(bass, 12) : -1, later: [...new Set(later)], total }
}

export function rankChords(notes, a, b) {
  const { h, bass, later, total } = histogram(notes, a, b)
  if (!total) return []
  const out = []
  for (let r = 0; r < 12; r++)
    for (const q in QUALITIES)
      out.push({
        root: r,
        quality: q,
        s: scoreChord(h, bass, r, q) - later.filter((p) => p !== r && p !== mod(r + 7, 12)).length * 0.2,
      })
  return out.sort((x, y) => y.s - x.s)
}

// Best segmentation of the take into chords. Changes are cheap on bar lines, dearer mid-bar, dearest off the half bar.
export function detectChords(notes, beats, bpb) {
  const best = new Array(beats + 1).fill(null)
  best[0] = { s: 0 }
  for (let e = 1; e <= beats; e++) {
    for (let a = Math.max(0, e - bpb * 2); a < e; a++) {
      const ranked = rankChords(notes, a, e)
      const len = e - a
      const top = ranked[0] ?? null
      const pos = a % bpb
      const cost = pos === 0 ? 0.25 : bpb % 2 === 0 && pos === bpb / 2 ? 0.55 : 1.0
      const s = best[a].s + (top ? top.s * len : 0.05 * len) - cost
      if (!best[e] || s > best[e].s) best[e] = { s, a, ranked }
    }
  }
  const segs = []
  for (let e = beats; e > 0; e = best[e].a)
    segs.unshift({ start: best[e].a, end: e, ranked: best[e].ranked })
  const merged = []
  for (const g of segs) {
    const p = merged.at(-1)
    const same =
      p &&
      (g.ranked[0]
        ? p.ranked[0] &&
          p.ranked[0].root === g.ranked[0].root &&
          p.ranked[0].quality === g.ranked[0].quality
        : !p.ranked[0])
    if (same) {
      p.end = g.end
      if ((g.ranked[0]?.s ?? 0) > (p.ranked[0]?.s ?? 0)) p.ranked = g.ranked
    } else merged.push({ ...g })
  }
  return merged.map((g) => {
    if (!g.ranked[0])
      return {
        start: g.start,
        dur: g.end - g.start,
        name: 'N.C.',
        root: null,
        quality: null,
        pcs: [],
        confidence: 1,
        alternatives: [],
      }
    const [t, ...rest] = g.ranked
    const alt = rest.filter((r) => r.root !== t.root || r.quality !== t.quality).slice(0, 3)
    const margin = t.s - (alt[0]?.s ?? 0)
    const confidence =
      Math.max(0.15, Math.min(0.99, 0.45 + margin * 1.6)) * Math.max(0.4, Math.min(1, t.s + 0.1))
    return {
      start: g.start,
      dur: g.end - g.start,
      ...chordOf(t.root, t.quality),
      confidence: +Math.min(0.99, confidence).toFixed(2),
      alternatives: alt.filter((r) => t.s - r.s < 0.35).map((r) => chordOf(r.root, r.quality).name),
    }
  })
}

const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
const corr = (x, y) => {
  const mx = x.reduce((a, b) => a + b) / 12,
    my = y.reduce((a, b) => a + b) / 12
  let n = 0,
    dx = 0,
    dy = 0
  for (let i = 0; i < 12; i++) {
    n += (x[i] - mx) * (y[i] - my)
    dx += (x[i] - mx) ** 2
    dy += (y[i] - my) ** 2
  }
  return dx && dy ? n / Math.sqrt(dx * dy) : 0
}
export function estimateKey(notes, chords) {
  if (!notes.length) return null
  const h = new Array(12).fill(0)
  for (const n of notes) h[mod(n.pitch, 12)] += Math.min(n.dur, 4)
  const real = chords.filter((c) => c.root !== null)
  const scaleOf = (minor) => (minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11])
  const out = []
  for (let k = 0; k < 12; k++)
    for (const minor of [false, true]) {
      let s = corr(
        h,
        (minor ? MIN : MAJ).map((_, i) => (minor ? MIN : MAJ)[mod(i - k, 12)]),
      )
      const scale = scaleOf(minor).map((i) => mod(i + k, 12))
      if (real.length) {
        s +=
          (0.8 *
            real.reduce((a, c) => a + c.pcs.filter((p) => scale.includes(p)).length / c.pcs.length, 0)) /
          real.length
        if (real[0].root === k) s += 0.08
        if (real.at(-1).root === k) s += 0.05
        if (real.some((c) => c.root === mod(k + 7, 12) && ['7', '7sus4', ''].includes(c.quality)))
          s += 0.1
      }
      out.push({ tonic: k, minor, s })
    }
  out.sort((a, b) => b.s - a.s)
  const z = out.reduce((a, o) => a + Math.exp((o.s - out[0].s) * 6), 0)
  const flats = (o) => !SHARP_KEYS.has(o.minor ? mod(o.tonic + 3, 12) : o.tonic)
  const label = (o) => pcName(o.tonic, flats(o)) + (o.minor ? ' minor' : ' major')
  return {
    name: label(out[0]),
    flats: flats(out[0]),
    tonic: out[0].tonic,
    minor: out[0].minor,
    scale: scaleOf(out[0].minor).map((i) => mod(i + out[0].tonic, 12)),
    confidence: +(1 / z).toFixed(2),
    alternatives: out
      .slice(1, 3)
      .filter((o) => out[0].s - o.s < 0.35)
      .map(label),
  }
}

export const chordAt = (chords, beat) =>
  chords.find((c) => beat >= c.start - 1e-6 && beat < c.start + c.dur - 1e-6) ?? null

export function analyse(take, overrides = {}) {
  // A song started from a chord chart has no notes to listen to, so its chords are simply the chart.
  let at = 0
  const chords = take.chart
    ? take.chart.map((c) => {
        const start = at
        at += c.beats
        return { start, dur: c.beats, ...parseChord(c.name), confidence: 1, alternatives: [] }
      })
    : detectChords(take.notes, take.bars * take.bpb, take.bpb)
  chords.forEach((c, i) => {
    const o = overrides[i] && parseChord(overrides[i])
    if (o) Object.assign(c, o, { confidence: 1, alternatives: [], corrected: true })
  })
  const key = estimateKey(
    take.chart
      ? chords.flatMap((c) => c.pcs.map((p, i) => ({ pitch: 60 + p, dur: i ? c.dur : c.dur * 1.5 })))
      : take.notes,
    chords,
  )
  if (key && !key.flats)
    for (const c of chords)
      if (c.root !== null) {
        c.name = pcName(c.root, false) + c.quality
        c.alternatives = c.alternatives.map((n) => {
          const p = parseChord(n)
          return pcName(p.root, false) + p.quality
        })
      }
  return { chords, key }
}
