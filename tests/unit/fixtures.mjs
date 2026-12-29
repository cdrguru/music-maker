import { withSustain } from '../../public/js/capture.js'
let k = 0
const n = (start, dur, pitch, vel = 76) => ({ id: `f${k++}`, start, dur, pitch, vel })
// F minor blues-ish in 3/4 at 132, broken chords, pushed: Fm7 Bbm7 Eb7 Abmaj7
export function waltz() {
  const ch = [
      [41, 56, 60, 63],
      [46, 56, 61, 65],
      [39, 55, 61, 65],
      [44, 55, 60, 63],
    ],
    notes = []
  ch.forEach((c, b) => {
    const at = b * 3
    notes.push(
      n(at + 0.01, 2.6, c[0], 84),
      n(at + 1.03, 0.8, c[1]),
      n(at + 1.02, 0.8, c[2]),
      n(at + 1.04, 0.8, c[3]),
      n(at + 2.02, 0.8, c[1], 60),
      n(at + 2.01, 0.8, c[3], 62),
    )
  })
  return withSustain({ id: 'waltz', bars: 4, bpb: 3, bpm: 132, notes, pedal: [] })
}
// E major, straight eighths, 72 BPM, two chords a bar for eight bars: E, C#m, A, B
export function pop() {
  const ch = [
      [40, 64, 68, 71],
      [37, 64, 68, 73],
      [45, 64, 69, 73],
      [47, 63, 66, 71],
    ],
    notes = []
  for (let i = 0; i < 16; i++) {
    const c = ch[i % 4],
      at = i * 2
    notes.push(n(at, 1.9, c[0], 90))
    for (let e = 0; e < 4; e++)
      for (const p of c.slice(1)) notes.push(n(at + e * 0.5 + 0.01, 0.4, p, e ? 60 : 80))
  }
  return withSustain({ id: 'pop', bars: 8, bpb: 4, bpm: 72, notes, pedal: [] })
}
export const BASS_AND_DRUMS = [
  { op: 'add_part', role: 'bass', instrument: 'upright_bass', dynamics: 0.45, leave_space: true },
  {
    op: 'add_part',
    role: 'drums',
    instrument: 'jazz_drums',
    style: 'jazz',
    density: 0.4,
    leave_space: true,
  },
]
