import test from 'node:test'
import assert from 'node:assert/strict'
import { analyse, detectChords, parseChord, chordAt, mod } from '../../public/js/theory.js'
import { Capture, withSustain, quantized, feel } from '../../public/js/capture.js'
import { generate, thin } from '../../public/js/arranger.js'
import { writeMidi, readMidi } from '../../public/js/midifile.js'
import { fingering, compare, passage, facts, explain, truthful } from '../../public/js/teach.js'
import { demoTake } from '../../public/js/demo.js'
import { waltz, pop } from './fixtures.mjs'

const names = (t) => analyse(t).chords.map((c) => c.name)

test('capture keeps timing, velocity, length, repeated notes and early notes', () => {
  const c = new Capture({ startBeat: 4, beats: 16, bpb: 4, bpm: 90 })
  c.noteOn('a:60', 60, 77, 3.93)
  c.noteOff('a:60', 5.217)
  c.noteOn('a:60', 60, 50, 5.31)
  c.noteOn('a:60', 60, 51, 5.8)
  c.noteOff('a:60', 6.1) // retrigger with no note-off between
  c.noteOn('a:64', 64, 90, 2) // in the count-in: not part of the take
  c.noteOn('a:67', 67, 90, 20.3) // after the end
  c.noteOn('a:65', 65, 80, 19.5)
  c.noteOff('a:65', 20.6) // held across the end
  const t = c.toTake(21)
  assert.deepEqual(
    t.notes.map((n) => [+n.start.toFixed(3), +n.dur.toFixed(3), n.pitch, n.vel]),
    [
      [-0.07, 1.287, 60, 77],
      [1.31, 0.49, 60, 50],
      [1.8, 0.3, 60, 51],
      [15.5, 1.1, 65, 80],
    ],
  )
})
test('pedal extends sound, not key length, and ends on pedal up, retrigger or loop end', () => {
  const c = new Capture({ startBeat: 0, beats: 8, bpb: 4, bpm: 100, pedalDown: true }) // pedal already down before the take
  c.noteOn('k60', 60, 80, 0)
  c.noteOff('k60', 0.5)
  c.setPedal(false, 2)
  c.setPedal(true, 4)
  c.noteOn('k62', 62, 80, 4.1)
  c.noteOff('k62', 4.4)
  c.noteOn('k62', 62, 80, 5)
  c.noteOff('k62', 5.2)
  c.noteOn('k64', 64, 80, 2.5)
  c.noteOff('k64', 3)
  const s = Object.fromEntries(
    c
      .toTake(9)
      .notes.map((n) => [`${n.pitch}@${n.start}`, [+n.dur.toFixed(2), +(n.start + n.sus).toFixed(2)]]),
  )
  assert.deepEqual(s, { '60@0': [0.5, 2], '64@2.5': [0.5, 3], '62@4.1': [0.3, 5], '62@5': [0.2, 8] })
})
test('quantize is a view: the take is untouched', () => {
  const t = demoTake(),
    before = structuredClone(t),
    q = quantized(t, { on: true, grid: 0.5, strength: 1 })
  assert.ok(q.every((n) => Number.isInteger(n.start * 2)))
  assert.deepEqual(t, before)
  assert.equal(quantized(t, { on: false }), t.notes)
})
test('chords and key: demo, 3/4 in A flat, E major with two chords a bar', () => {
  assert.deepEqual(names(demoTake()), ['Cmaj7', 'Am7', 'Dm7', 'G7'])
  assert.equal(analyse(demoTake()).key.name, 'C major')
  assert.deepEqual(names(waltz()), ['Fm7', 'Bbm7', 'Eb7', 'Abmaj7'])
  const p = analyse(pop())
  assert.deepEqual(
    p.chords.map((c) => c.name),
    Array(4).fill(['E', 'C#m', 'A', 'B']).flat(),
  )
  assert.equal(p.key.name, 'E major')
  assert.deepEqual(
    p.chords.map((c) => c.start),
    Array.from({ length: 16 }, (_, i) => i * 2),
  )
})
test('every root and common quality is recognised in all keys', () => {
  let bad = []
  for (let r = 0; r < 12; r++)
    for (const q of ['', 'm', '7', 'maj7', 'm7', 'm7b5']) {
      const c = parseChord(['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][r] + q)
      const notes = [
        { start: 0, dur: 4, pitch: 36 + r, vel: 80 },
        ...c.pcs.map((p) => ({ start: 0.02, dur: 3.8, pitch: 60 + p, vel: 70 })),
      ]
      const got = detectChords(notes, 4, 4)
      if (got.length !== 1 || got[0].name !== c.name) bad.push([c.name, got.map((g) => g.name).join()])
    }
  assert.deepEqual(bad, [])
})
test('ambiguity is reported, silence is not a chord', () => {
  const rootless = detectChords(
    [57, 60, 64]
      .map((pitch) => ({ start: 0, dur: 4, pitch: pitch + 3, vel: 70 }))
      .concat({ start: 0, dur: 4, pitch: 70, vel: 70 }),
    4,
    4,
  )[0]
  const clear = analyse(demoTake()).chords[0]
  const bare = detectChords(
    [
      { start: 0, dur: 4, pitch: 60, vel: 70 },
      { start: 0, dur: 4, pitch: 67, vel: 70 },
    ],
    4,
    4,
  )[0]
  assert.ok(rootless.name)
  assert.ok(bare.confidence < clear.confidence)
  assert.ok(bare.alternatives.length > 0)
  assert.equal(detectChords([], 4, 4)[0].name, 'N.C.')
})
for (const [name, take] of [
  ['demo', demoTake()],
  ['waltz', waltz()],
  ['pop', pop()],
])
  test(`band follows the player: ${name}`, () => {
    const harmony = analyse(take),
      L = take.bars * take.bpb,
      g = (instrument, params = {}) => generate({ take, harmony, instrument, params })
    const bass = g('upright_bass'),
      f = feel(take)
    for (const c of harmony.chords)
      assert.equal(
        mod(bass.find((n) => Math.abs(n.start - c.start) < 0.01)?.pitch, 12),
        c.root,
        `root under ${c.name}`,
      )
    assert.ok(Math.max(...bass.map((n) => n.pitch)) < f.rightHand[0], 'bass stays under the right hand')
    const inChord = (ns) =>
      ns.filter((n) => chordAt(harmony.chords, n.start).pcs.includes(mod(n.pitch, 12))).length /
      ns.length
    assert.ok(inChord(bass) >= 0.6)
    for (const i of ['strings', 'nylon_guitar', 'electric_piano']) {
      const p = g(i)
      assert.ok(p.length, i)
      assert.ok(inChord(p) > 0.98, i)
    }
    const last2 = g('strings', { fromBar: take.bars - 1, toBar: take.bars })
    assert.ok(
      last2.length &&
        last2.every((n) => n.start >= (take.bars - 2) * take.bpb && n.start + n.dur <= L + 1e-6),
    )
    for (const i of ['upright_bass', 'jazz_drums', 'studio_drums', 'strings', 'nylon_guitar'])
      for (const n of g(i))
        assert.ok(n.start >= 0 && n.start < L && n.dur > 0 && n.vel > 0 && n.vel < 128)
    const drums = g('jazz_drums', { style: 'jazz' })
    assert.deepEqual([...new Set(drums.map((n) => Math.floor(n.start / take.bpb)))].length, take.bars)
  })
test('different performances give different parts, and the same request repeats exactly', () => {
  const m = (t) =>
    generate({ take: t, harmony: analyse(t), instrument: 'upright_bass', params: {} }).map((n) => [
      n.start,
      n.pitch,
    ])
  assert.deepEqual(m(demoTake()), m(demoTake()))
  assert.notDeepEqual(m(demoTake()), m(waltz()))
  const quiet = demoTake()
  quiet.notes.forEach((n) => (n.vel = 30))
  const v = (t) =>
    generate({ take: t, harmony: analyse(t), instrument: 'upright_bass', params: {} }).reduce(
      (a, n) => a + n.vel,
      0,
    )
  assert.ok(v(quiet) < v(demoTake()), 'a softer player gets a softer band')
})
test('thin halves a part evenly and keeps the strong beats', () => {
  const t = demoTake(),
    d = generate({ take: t, harmony: analyse(t), instrument: 'jazz_drums', params: { density: 0.5 } }),
    h = thin(d, 0.5, 4)
  assert.ok(Math.abs(h.length - d.length / 2) <= 1)
  assert.ok(h.every((n) => d.includes(n)))
  for (let b = 0; b < 4; b++) {
    const a = d.filter((n) => Math.floor(n.start / 4) === b).length,
      z = h.filter((n) => Math.floor(n.start / 4) === b).length
    assert.ok(Math.abs(z - a / 2) <= 1)
  }
})
test('MIDI export round trip', () => {
  const t = demoTake(),
    m = readMidi(
      writeMidi(
        [
          { name: 'Piano', instrument: 'piano', notes: t.notes, pedal: t.pedal },
          { name: 'Drums', drums: true, notes: [{ start: 1, dur: 0.2, pitch: 40, vel: 50 }] },
        ],
        { bpm: 90, bpb: 4 },
      ),
    )
  assert.equal(Math.round(m.bpm), 90)
  assert.deepEqual(
    m.tracks.map((x) => x.name),
    ['Tempo', 'Piano', 'Drums'],
  )
  assert.equal(m.tracks[1].notes.length, t.notes.length)
  assert.equal(m.tracks[1].pedal.length, 8)
  assert.equal(m.tracks[2].channel, 9)
  assert.equal(m.tracks[2].notes[0].pitch, 38)
  const by = (a, b) => Math.round(a.start * 480) - Math.round(b.start * 480) || a.pitch - b.pitch
  const a = [...t.notes].sort(by),
    b = [...m.tracks[1].notes].sort(by)
  a.forEach((n, i) => {
    assert.equal(b[i].pitch, n.pitch)
    assert.equal(b[i].vel, n.vel)
    assert.ok(Math.abs(b[i].start - n.start) < 0.002 && Math.abs(b[i].dur - n.dur) < 0.004)
  })
})
test('lesson facts come from the real notes, fingering is playable, compare is honest', () => {
  const take = demoTake(),
    harmony = analyse(take),
    arr = {
      bars: 4,
      bpb: 4,
      take,
      harmony,
      tracks: [
        {
          id: 'bass',
          role: 'bass',
          instrument: 'upright_bass',
          notes: generate({ take, harmony, instrument: 'upright_bass', params: {} }),
          params: {},
        },
      ],
    }
  const p = passage(arr, { chord_number: 2 }),
    f = facts(arr, p)
  assert.equal(f.chord, 'Am7')
  assert.ok(p.notes.every((n) => n.start >= 4 && n.start < 8))
  assert.match(f.notes[0].role, /root of Am7/)
  assert.ok(truthful(explain(f), f), explain(f))
  assert.ok(!truthful('It goes from F to B flat.', f))
  const fing = fingering(p.notes, 'left')
  assert.equal(fing.size, p.notes.length)
  for (const v of fing.values()) assert.ok(v >= 1 && v <= 5)
  const scale = [48, 50, 52, 53, 55].map((pitch, i) => ({ id: i, start: i, pitch }))
  const order = (h) => {
    const f = fingering(scale, h)
    return scale.map((n) => f.get(n.id))
  }
  assert.deepEqual(order('left'), [5, 4, 3, 2, 1])
  assert.deepEqual(order('right'), [1, 2, 3, 4, 5])
  const good = compare(
    p.notes,
    p.notes.map((n) => ({ ...n, start: n.start - 4 + 0.02 })),
    { from: 4, bpm: 45 },
  )
  assert.equal(good.hits, p.notes.length)
  assert.equal(good.extra, 0)
  assert.ok(good.averageMs > 0 && good.averageMs < 40)
  const poor = compare(
    p.notes,
    [
      { pitch: p.notes[0].pitch, start: 0.2 },
      { pitch: p.notes[0].pitch + 1, start: 1 },
    ],
    { from: 4, bpm: 45 },
  )
  assert.equal(poor.hits, 1)
  assert.equal(poor.extra, 1)
  assert.match(poor.text, /late/)
  assert.match(compare(p.notes, [], { from: 4, bpm: 45 }).text, /did not hear/)
  assert.throws(() => passage(arr, { chord_number: 9 }), /4 chords/)
})
