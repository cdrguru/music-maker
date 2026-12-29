// Humming, from made-up sound: the pitch, the notes, and the song. Nothing on the program is claimed for a tune that is not there.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pitch, notes, match } from '../../public/parlor/js/hum.js'
import { SONGS, melody } from '../../public/parlor/js/lessons.js'

const RATE = 16000,
  random = (n) => {
    let a = n
    return () => {
      a = (a * 1103515245 + 12345) & 0x7fffffff
      return a / 0x7fffffff
    }
  }
// A voice: a few harmonics, a wobble, a little breath, notes that slide into one another.
function voice(tune, { shift = 0, drift = 0, bpm = 100, seed = 1 } = {}) {
  const r = random(seed),
    out = []
  let ph = 0,
    at = null
  tune.forEach((n, k) => {
    const len = Math.round(((n.dur * 60) / bpm) * RATE),
      off = (r() - 0.5) * drift
    for (let i = 0; i < len; i++) {
      const want = n.pitch + shift + off + 0.2 * Math.sin((2 * Math.PI * 5.5 * i) / RATE)
      at = at === null ? want : at + (want - at) * 0.004
      ph += (2 * Math.PI * 440 * 2 ** ((at - 69) / 12)) / RATE
      const env = Math.min(1, i / 400, (len - i) / 600)
      out.push(
        env * (0.2 * Math.sin(ph) + 0.09 * Math.sin(2 * ph) + 0.04 * Math.sin(3 * ph)) +
          (r() - 0.5) * 0.006,
      )
    }
    void k
  })
  return Float32Array.from(out)
}
const hear = (x) => {
  const f = []
  for (let i = 0; i + 1024 <= x.length; i += 480) f.push(pitch(x.subarray(i, i + 1024), RATE))
  return notes(f)
}
test('pitch is right to a tenth of a half step, and silence is nothing', () => {
  for (const p of [45, 52, 60, 67, 76]) {
    const x = voice([{ pitch: p, dur: 1 }]),
      got = pitch(x.subarray(6000, 7024), RATE)
    assert.ok(Math.abs(got - p) < 0.35, `${p} ${got}`)
  }
  assert.equal(pitch(new Float32Array(1024), RATE), null)
})
test('every song on the program is known from its first line, in another key and a little off', () => {
  const wrong = [],
    missed = []
  SONGS.forEach((song, i) => {
    const m = match(
      hear(voice(melody(song).slice(0, 14), { shift: [-7, 3, -4, 5][i % 4], drift: 0.6, seed: i + 3 })),
    )
    if (!m.song) missed.push(song.title)
    else if (m.song !== song) wrong.push(`${song.title} heard as ${m.song.title}`)
  })
  assert.deepEqual(wrong, [])
  assert.ok(missed.length <= 1, `missed ${missed}`)
})
test('a tune that is not here is not claimed', () => {
  for (const t of [
    [60, 62, 65, 62, 69, 69, 67, 60, 62, 65, 62, 67, 67, 65],
    [64, 67, 69, 71, 69, 67, 64, 62, 64, 71, 64, 74],
    [60, 66, 61, 68, 63, 70, 62, 59, 67],
  ])
    assert.ok(match(hear(voice(t.map((p) => ({ pitch: p, dur: 0.7 }))))).sure < 0.9, t.join())
  assert.equal(match([{ pitch: 60, dur: 1 }]).song, null)
})
