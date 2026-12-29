// Jamming on a named song, a key, a style or spoken chords: the book is readable, the band plays it, and plain requests find it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../../public/js/session.js'
import { mod } from '../../public/js/theory.js'
import '../../public/parlor/js/packs.js'
import '../../public/parlor/js/song.js'
import {
  SONGBOOK,
  FEELS_ON,
  inBook,
  planJam,
  readChart,
  chordsIn,
  keyIn,
  tellJam,
} from '../../public/parlor/js/jamon.js'
import { read } from '../../public/parlor/js/mate.js'

const on = (ask) => {
  const s = new Session(() => ({ beat: null, seconds: 0 }))
  s.edit([{ op: 'jam_on', plan: planJam(ask) }])
  return s
}
test('every song in the book fills whole bars, and every player follows its chords', () => {
  assert.ok(SONGBOOK.length >= 80)
  assert.equal(new Set(SONGBOOK.map((s) => s.t)).size, SONGBOOK.length)
  for (const s of SONGBOOK) {
    assert.ok(FEELS_ON[s.feel], `${s.title}: ${s.feel}`)
    const { arr } = on({ song: s.title }),
      L = arr.bars * arr.bpb
    assert.ok(Number.isInteger(arr.bars) && arr.bars >= 4, s.title)
    assert.equal(
      arr.chart.reduce((a, c) => a + c.beats, 0),
      L,
      s.title,
    )
    assert.equal(arr.bpm, s.bpm, s.title)
    for (const id of Object.keys(FEELS_ON[s.feel].band))
      assert.ok(arr.tracks.find((t) => t.id === id)?.notes.length > 3, `${s.title}: ${id} plays`)
    const bass = arr.tracks.find((t) => t.id === 'bass').notes
    for (const [i, c] of arr.harmony.chords.entries())
      if (arr.harmony.chords[i - 1]?.name !== c.name)
        assert.ok(
          bass.some((n) => Math.abs(n.start - c.start) < 0.05 && mod(n.pitch, 12) === c.root),
          `${s.title}: the bass lands on ${c.name} at ${c.start}`,
        )
  }
})
test('the same song in another key moves every chord', () => {
  assert.deepEqual(
    planJam({ song: 'Creep', key: 'A' }).chart.map((c) => c.name),
    ['A', 'C#', 'D', 'Dm'],
  )
  assert.equal(planJam({ song: 'Jolene', key: 'Am' }).chart[0].name, 'Am')
})
test('the book wins over a model, the player wins over both, and a song nobody knows is not guessed', () => {
  assert.equal(planJam({ song: 'Zombie', chords: 'C F' }).chart[0].name, 'Em')
  assert.equal(planJam({ song: 'Zombie', chords: 'C F', said: true }).chart[0].name, 'C')
  assert.equal(planJam({ song: 'A Song Nobody Wrote' }), null)
  const g = planJam({ song: 'A Song Nobody Wrote', chords: 'G D', feel: 'folk', bpm: 90 })
  assert.ok(g.guess && /from memory/.test(tellJam(g)))
  assert.throws(() => readChart('G H'), /cannot read "H"/)
  assert.throws(() => readChart(''), /1 to 32/)
})
test('a loop recorded over a jam keeps the chords', () => {
  const s = on({ song: 'Creep' })
  s.edit([
    {
      op: 'layer',
      layer: {
        id: 'L1',
        number: 1,
        instrument: 'concert_grand',
        bars: 2,
        raw: [{ id: 'a', start: 0, dur: 1, pitch: 60, vel: 80 }],
      },
    },
  ])
  assert.equal(s.arr.jam.title, 'Creep')
  assert.equal(s.arr.bars, 4)
  assert.equal(s.arr.tracks.find((t) => t.id === 'L1').notes.length, 2)
  s.edit([{ op: 'hear', notes: [] }])
  assert.ok(!s.arr.jam && !s.arr.chart)
})
test('chords and keys, typed or spoken', () => {
  for (const [t, want] of [
    ['play these chords: G D Em C', 'G D Em C'],
    ['G D Em C', 'G D Em C'],
    ['use the chords a minor, f, c and g at 100', 'Am F C G'],
    ['the chords are B flat, F, G minor and E flat', 'Bb F Gm Eb'],
    ['Give me a big hand', ''],
    ['A Day in the Life', ''],
    ['play Bad Romance', ''],
  ])
    assert.equal(chordsIn(t), want, t)
  for (const [t, want] of [
    ['jam in A minor at 90 bpm', 'Am'],
    ['a blues in E', 'E'],
    ['blues in b flat', 'Bb'],
    ['jam in F# minor', 'F#m'],
    ['jam in a funky way', ''],
    ['jam in the kitchen', ''],
  ])
    assert.equal(keyIn(t), want, t)
})
test('plain requests', () => {
  const said = (t, ctx = {}) =>
    (read(t, ctx) ?? [])
      .map((c) =>
        [
          c.name,
          c.args.song,
          c.args.key,
          c.args.chords,
          c.args.feel,
          c.args.bpm,
          c.args.action,
          c.args.change,
          c.args.style,
        ]
          .filter(Boolean)
          .join('|'),
      )
      .join(' + ')
  for (const [t, want, ctx] of [
    ['jam with me on Wonderwall', 'jam_on|Wonderwall'],
    ['let us jam on Superstition by Stevie Wonder', 'jam_on|Superstition'],
    ['Kai, jam to Hotel California in A minor', 'jam_on|Hotel California|Am'],
    ['play Hotel California', 'jam_on|Hotel California'],
    ["let's play Creep", 'jam_on|Creep'],
    ['jam on Wonderwall', 'jam_on|Wonderwall', { simple: true }],
    ['play Hotel California', 'scene', { simple: true }],
    ['jam on Some Tune Nobody Knows', 'jam_on|Some Tune Nobody Knows'],
    ['play Black Hole Sun', 'jam_on|Black Hole Sun'],
    ['jam in A minor at 90 bpm', 'jam_on|Am|90'],
    ['give me a 12 bar blues in E', 'chords|blues in E|easy'],
    ['play a bossa nova in G minor', 'jam_on|Gm|bossa'],
    ['play some reggae', 'jam_on|reggae'],
    ['play a country shuffle', 'jam_on|country'],
    ['play these chords: G D Em C', 'chords|G D Em C|easy'],
    ['play some reggae', 'jam_on|reggae', { simple: true }],
    ['change the key to G', 'say', { key: 'G major' }],
    ['play Uptown Funk', 'scene', { simple: true }],
    ['play Uptown Funk', 'jam_on|Uptown Funk'],
    ['play Soul Man', 'say'],
    ['jam at 90', 'tempo|90 + jam|start'],
    ['change the key to D', 'key|-5', { key: 'G' }],
    ['jam with me', 'jam|start'],
    ['stop jamming', 'jam|stop'],
    ['play some jazz', 'make|jazzy'],
    ['play Silent Night', 'sing|Silent Night'],
    ['jam on Silent Night', 'sing|Silent Night'],
    ['play something for me', 'make|cozy'],
    ['bring in the bass', 'band|on'],
    ['what key am I in', 'inspect'],
    ['play', 'transport|play'],
    ['play it again', 'transport|play'],
  ])
    assert.equal(said(t, ctx), want, t)
})
