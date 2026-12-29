// Music Kai makes up: the notes hold together, the parts fit, and plain requests find it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../../public/js/session.js'
import { INSTRUMENTS } from '../../public/js/catalog.js'
import { mod } from '../../public/js/theory.js'
import '../../public/parlor/js/packs.js'
import '../../public/parlor/js/song.js'
import { plan, STYLES, MADE, BARS, LEADS } from '../../public/parlor/js/make.js'
import { read } from '../../public/parlor/js/mate.js'

const make = (o) => {
  const s = new Session(() => ({ beat: null, seconds: 0 }))
  s.edit([{ op: 'make', plan: plan(o) }])
  return s
}
const at = (chords, b) => chords.find((c) => b >= c.start - 1e-6 && b < c.start + c.dur - 1e-6)

test('every style makes a whole piece, and the tune belongs to the chords', () => {
  for (const style of STYLES)
    for (let seed = 1; seed <= 25; seed++) {
      const { arr } = make({ style, seed }),
        L = BARS * arr.bpb,
        name = `${style} ${seed}`,
        lead = arr.tracks.find((t) => t.id === 'made-lead'),
        [lo, hi] = INSTRUMENTS[lead.instrument].range
      assert.equal(arr.bars, BARS, name)
      for (const id of ['made-lead', 'made-second', 'made-backing', ...Object.keys(MADE[style].band)])
        assert.ok(arr.tracks.find((t) => t.id === id)?.notes.length, `${name} has ${id}`)
      for (const id of ['made-lead', 'made-second']) {
        const n = arr.tracks.find((t) => t.id === id).notes
        assert.ok(n.length >= 24 && n.length <= 100, `${name} ${id}: ${n.length} notes`)
        n.forEach((x, i) => {
          assert.ok(x.start >= 0 && x.start + x.dur <= L + 0.01 && x.dur > 0, `${name} stays inside`)
          assert.ok(Number.isInteger(x.pitch))
          if (i) {
            assert.ok(
              x.start >= n[i - 1].start + n[i - 1].dur - 0.02,
              `${name} ${id}: one note at a time`,
            )
            assert.ok(
              Math.abs(x.pitch - n[i - 1].pitch) <= 12,
              `${name} ${id}: no wild leaps, ${n[i - 1].pitch} to ${x.pitch}`,
            )
          }
        })
        const long = n.filter((x) => x.dur > 0.9)
        assert.ok(
          long.filter((x) => at(arr.harmony.chords, x.start + 0.01).pcs.includes(mod(x.pitch, 12)))
            .length /
            long.length >
            0.97,
          `${name} ${id}: long notes fit the chord`,
        )
        assert.equal(
          mod(n.at(-1).pitch, 12),
          arr.harmony.chords.at(-1).root,
          `${name} ${id} ends at home`,
        )
      }
      for (const n of lead.notes)
        assert.ok(n.pitch >= lo && n.pitch <= hi, `${name}: ${lead.instrument} can play ${n.pitch}`)
    }
})
test('any lead can take the tune, and the tune stays the same shape', () => {
  for (const lead of LEADS) {
    const a = make({ style: 'folk', seed: 7, lead }).arr,
      t = a.tracks.find((x) => x.id === 'made-lead'),
      [lo, hi] = INSTRUMENTS[lead].range
    assert.equal(t.instrument, lead)
    assert.notEqual(a.tracks.find((x) => x.id === 'made-second').instrument, lead)
    assert.ok(
      t.notes.every((n) => n.pitch >= lo && n.pitch <= hi),
      lead,
    )
  }
  const rhythm = (lead) =>
    make({ style: 'folk', seed: 7, lead })
      .arr.tracks[0].notes.map((n) => n.start)
      .join()
  assert.equal(rhythm('flute'), rhythm('steel_guitar'))
})
test('two pieces differ, and someone asked for later is heard in every section', () => {
  const tune = (seed) =>
    make({ style: 'beat', seed })
      .arr.tracks[0].notes.map((n) => n.pitch)
      .join()
  assert.notEqual(tune(3), tune(4))
  const s = make({ style: 'jazzy', seed: 2 })
  s.edit([{ op: 'band', part: 'bells', action: 'on' }])
  assert.ok(s.arr.form.every((x) => x.parts.includes('bells')))
  assert.ok(
    s.arr.form.every((x) => !(x.parts.includes('made-lead') && x.parts.includes('made-second'))),
    'the two tunes never talk over each other',
  )
  s.edit([{ op: 'whole_song', on: true }])
  assert.equal(s.arr.form.at(-1).name, 'Ending')
})
test('chords can be chosen, and bad ones are turned down whole', () => {
  assert.deepEqual(
    make({ style: 'folk', chords: 'G D Em C' })
      .arr.chart.slice(0, 5)
      .map((c) => c.name),
    ['G', 'D', 'Em', 'C', 'G'],
  )
  assert.throws(() => make({ chords: 'G D Em' }), /4, 8, 12 or 16/)
  assert.throws(() => make({ chords: 'G D Em Q' }), /cannot read/)
})
test('playing along or recording leaves the made piece without a clash', () => {
  const s = make({ style: 'cozy' })
  s.edit([{ op: 'hear', notes: [] }])
  assert.ok(
    !s.arr.made && !s.arr.tracks.some((t) => t.id === 'made-second') && s.arr.harmony.chords.length,
  )
})
test('plain requests to listen', () => {
  const said = (t, ctx) => {
    const c = read(t, ctx)
    return c
      ? c
          .map((x) =>
            [x.name, x.args.style, x.args.lead, x.args.part, x.args.action].filter(Boolean).join(' '),
          )
          .join(', ')
      : null
  }
  const quiet = {},
    made = {
      playing: true,
      made: { style: 'jazzy', lead: 'clarinet' },
      playing_parts: ['drums', 'bass'],
    }
  for (const [t, want, ctx = quiet] of [
    ['Play something for me', 'make cozy'],
    ['Kai, play something original with a good beat', 'make beat'],
    ['play some jazz', 'make jazzy'],
    ['make me a song', 'make cozy'],
    ['make up something happy', 'make upbeat'],
    ['surprise me', 'make cozy'],
    ['play a lullaby', 'make lullaby'],
    ['I just want to listen', 'make cozy'],
    ['play something relaxing', 'make cozy'],
    ['play another one', 'make jazzy', made],
    ['play something different', 'make jazzy', made],
    ['play that on guitar', 'make jazzy steel_guitar', made],
    ['bring in the flute', 'band flute on', made],
    ['stop', 'transport stop', made],
    ['Kai, could you bring in some guitar?', 'band guitar on', made],
    ['could you play some guitar in this beat', 'band guitar on', made],
    ['play some guitar', 'make folk steel_guitar'],
    ['Kai, can you just create a loop for me?', 'make beat'],
    ['design a song for me', 'make cozy'],
    ['no guitar', 'band guitar off', { ...made, playing_parts: ['guitar'] }],
    ['something jazzy', 'band drums on', { playing: true, playing_parts: ['drums'] }],
    ['play Silent Night', 'sing'],
    ['jam with me', 'jam start'],
    ['play something for me', 'make christmas', { simple: true }],
  ])
    assert.equal(said(t, ctx), want, t)
})

test('a heavy riff stays on the low strings, mutes the short notes, and lands each line on held chords', () => {
  const seen = new Set()
  for (let seed = 1; seed <= 25; seed++) {
    const { arr } = make({ style: 'metal', seed }),
      r = arr.tracks.find((t) => t.id === 'made-backing').notes,
      [lo, hi] = INSTRUMENTS.electric_guitar.range
    assert.ok(r.every((n) => n.pitch >= lo && n.pitch <= hi))
    assert.ok(r.filter((n) => n.dur < 0.2).length > 40, 'muted notes')
    for (const bar of [3, 7, 11, 15])
      assert.equal(
        r.filter((n) => Math.abs(n.start - bar * 4) < 1e-3).length,
        3,
        `bar ${bar + 1} opens with a power chord`,
      )
    seen.add(
      r
        .slice(0, 30)
        .map((n) => n.start)
        .join(),
    )
  }
  assert.ok(seen.size > 3, 'not always the same riff')
})
