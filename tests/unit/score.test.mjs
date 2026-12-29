import test from 'node:test'
import assert from 'node:assert/strict'
import { SONGS, melody } from '../../public/parlor/js/lessons.js'
import { engrave, keyOf, plan, readChord, spell, split } from '../../public/parlor/js/score.js'
const sum = (l) => l.reduce((a, n) => a + n.dur, 0),
  near = (a, b) => Math.abs(a - b) < 0.02
const VALUES = [6, 4, 3, 2, 1.5, 1, 0.75, 2 / 3, 0.5, 0.25],
  SHIFTS = [-7, -5, -3, -2, -1, 0, 1, 2, 3, 4, 6]

test('every bar of every song adds up, in both hands', () => {
  for (const s of SONGS) {
    const p = plan(s)
    p.bars.forEach((b, i) => {
      const last = i === p.bars.length - 1,
        want = b.to - b.from
      if (!last) assert.ok(near(sum(b.tune), want), `${s.title}, bar ${i}: ${sum(b.tune)} of ${want}`)
      if (!b.pickup && !last) assert.ok(near(sum(b.hand), want), `${s.title}, left hand, bar ${i}`)
    })
  }
})
test('every length is one a single note can show', () => {
  for (const s of SONGS)
    for (const b of plan(s).bars)
      for (const n of [...b.tune, ...b.hand])
        assert.ok(
          VALUES.some((v) => near(v, n.dur)),
          `${s.title}: ${n.dur}`,
        )
})
test('the page sounds the same as the band, in every key', () => {
  const natural = [0, 2, 4, 5, 7, 9, 11]
  for (const s of SONGS)
    for (const shift of SHIFTS) {
      const want = melody(s, 0, shift),
        got = []
      for (const b of plan(s, { shift }).bars)
        for (const n of b.tune)
          if (!n.rest)
            got[n.i] = 12 * (Math.floor(n.step / 7) + 1) + natural[((n.step % 7) + 7) % 7] + n.acc
      assert.deepEqual(
        got,
        want.map((n) => n.pitch),
        `${s.title} ${shift}`,
      )
    }
})
test('every note can be lit, and every word is on the page', () => {
  for (const s of SONGS)
    s.verses.forEach((_, verse) => {
      const e = engrave(s, { verse }),
        want = melody(s, verse)
      assert.equal(e.where.length, want.length)
      for (let i = 0; i < want.length; i++) assert.ok(e.svg.includes(`data-i="${i}"`))
      assert.equal(
        e.svg.match(/class="word"/g).length - (e.svg.match(/class="word">-</g)?.length ?? 0),
        want.filter((n) => n.word).length,
        s.title,
      )
    })
})
test('keys and spelling', () => {
  assert.equal(keyOf(SONGS[0]), 0)
  assert.equal(keyOf(SONGS[0], 2), 2)
  assert.equal(keyOf(SONGS[0], -2), -2)
  assert.deepEqual(
    [spell(66, 0, readChord('B7', 0, 0)).l, spell(66, 0, readChord('B7', 0, 0)).acc],
    ['F', 1],
  )
  assert.deepEqual(
    [spell(63, 0, readChord('B7', 0, 0)).l, spell(63, 0, readChord('B7', 0, 0)).acc],
    ['D', 1],
  )
  assert.equal(readChord('Eb7', 0, 1).name, 'E\u266D7')
  assert.equal(readChord('Eb7', -5, 2).name, 'B\u266D7')
  assert.equal(readChord('D#dim7', 0, 1).name, 'D\u266F\u00B07')
  assert.equal(readChord('Cm6', 0, 1).tones[0], 0)
  assert.deepEqual([spell(70, -1).l, spell(70, -1).acc], ['B', -1])
  assert.equal(readChord('Bb', 2, 1).name, 'C')
  assert.equal(readChord('F', 1, -6).name, 'G\u266D')
})
test('five thirds of a beat are a dotted quarter tied to a quarter', () => {
  assert.deepEqual(
    split(0, 2.5, 6, true).map((x) => x.dur),
    [1.5, 1],
  )
})
test('no sign depends on a glyph that Safari lacks', () => {
  for (const s of SONGS) assert.ok(!/[\u{1D13B}-\u{1D141}]/u.test(engrave(s).svg))
})
test('diminished, augmented and suspended chords are drawn with their own notes', () => {
  for (const [name, pcs] of [
    ['C#dim7', [1, 4, 7, 10]],
    ['Bbaug', [10, 2, 6]],
    ['Am7b5', [9, 0, 3, 7]],
    ['D7sus4', [2, 7, 9, 0]],
    ['Bbm6', [10, 1, 5]],
  ])
    assert.deepEqual(readChord(name, 0, 1).pcs, pcs, name)
})
