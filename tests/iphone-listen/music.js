// Silent Night (Gruber, 1818, public domain), rendered to three loops of the same length: a soft band, and a flute and bells to bring in.
const RATE = 24000,
  BEAT = 0.6
const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const hz = (name) => 440 * 2 ** ((N[name[0]] + 12 * (Number(name[1]) + 1) - 69) / 12)
// [note, beats], three beats to the bar, 24 bars
export const TUNE = `G4 1.5 A4 .5 G4 1 E4 3 G4 1.5 A4 .5 G4 1 E4 3 D5 2 D5 1 B4 3 C5 2 C5 1 G4 3
A4 2 A4 1 C5 1.5 B4 .5 A4 1 G4 1.5 A4 .5 G4 1 E4 3 A4 2 A4 1 C5 1.5 B4 .5 A4 1 G4 1.5 A4 .5 G4 1 E4 3
D5 2 D5 1 F5 1.5 D5 .5 B4 1 C5 3 E5 3 C5 1.5 G4 .5 E4 1 G4 1.5 F4 .5 D4 1 C4 3 C4 3`
  .trim()
  .split(/\s+/)
export const BARS = 'C C C C G G C C F F C C F F C C G G C C C G C C'.split(' ')
const CHORD = { C: ['C3', 'G3', 'C4', 'E4'], F: ['F2', 'A3', 'C4', 'F4'], G: ['G2', 'G3', 'B3', 'D4'] }
const TAU = Math.PI * 2
let made = null

function add(
  out,
  at,
  secs,
  f,
  level,
  { attack = 0.02, release = 0.25, partials = [1], fade = 0, vibrato = 0 },
) {
  const from = Math.round(at * RATE),
    n = Math.round((secs + release) * RATE)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    let env = Math.min(1, t / attack) * (fade ? Math.exp(-t / fade) : 1)
    if (t > secs) env *= Math.max(0, 1 - (t - secs) / release)
    const phase = TAU * f * t + (vibrato ? vibrato * Math.min(1, t * 2) * Math.sin(TAU * 5 * t) : 0)
    let v = 0
    for (let p = 0; p < partials.length; p++) v += partials[p] * Math.sin(phase * (p + 1))
    out[(from + i) % out.length] += v * env * level
  }
}

export function render() {
  if (made) return made
  const size = Math.round(BARS.length * 3 * BEAT * RATE),
    band = new Float32Array(size),
    flute = new Float32Array(size),
    bells = new Float32Array(size)
  BARS.forEach((c, bar) => {
    const at = bar * 3 * BEAT,
      [root, ...rest] = CHORD[c]
    add(band, at, 2.6 * BEAT, hz(root), 0.2, { partials: [1, 0.5, 0.2], fade: 1.4 })
    for (const beat of [1, 2])
      for (const n of rest)
        add(band, at + beat * BEAT, 0.8 * BEAT, hz(n), 0.055, { partials: [1, 0.4, 0.15], fade: 0.7 })
    for (const n of rest)
      add(band, at, 3 * BEAT, hz(n), 0.03, { attack: 0.4, release: 0.5, partials: [1, 0.5, 0.33, 0.2] })
  })
  let beat = 0
  for (let i = 0; i < TUNE.length; i += 2) {
    const f = hz(TUNE[i]),
      len = Number(TUNE[i + 1])
    add(band, beat * BEAT, len * BEAT * 0.95, f, 0.16, { partials: [1, 0.35, 0.2, 0.08], fade: 1.6 })
    add(flute, beat * BEAT, len * BEAT * 0.96, f * 2, 0.2, {
      attack: 0.07,
      release: 0.12,
      partials: [1, 0.18, 0.05],
      vibrato: 0.25,
    })
    add(bells, beat * BEAT, 0.3, f * 4, 0.12, {
      attack: 0.003,
      release: 1.2,
      partials: [1, 0, 0.3, 0.15],
      fade: 0.45,
    })
    beat += len
  }
  return (made = { band, flute, bells, rate: RATE, beats: beat })
}
