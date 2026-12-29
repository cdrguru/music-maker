// Two ways to get a band on chords: the chords somebody names (chords.js) and a song, key or style by name (jamon.js). Each request has one home, and neither leaves anything behind for the other.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../../public/js/session.js'
import '../../public/parlor/js/packs.js'
import '../../public/parlor/js/song.js'
import { planJam } from '../../public/parlor/js/jamon.js'
import { band } from '../../public/parlor/js/chords.js'
import { plan } from '../../public/parlor/js/make.js'
import { read } from '../../public/parlor/js/mate.js'

const fresh = () => new Session(() => ({ beat: null, seconds: 0 })),
  jam = (ask) => [{ op: 'jam_on', plan: planJam(ask) }],
  vamp = (ask) => [{ op: 'vamp', band: band(ask) }]
const loop = [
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
]
const first = (t, ctx = {}) => {
  const c = read(t, ctx)?.[0]
  return (
    c &&
    [c.name, c.args.song || c.args.chords || c.args.name || c.args.key || c.args.feel || c.args.part]
      .filter(Boolean)
      .join('|')
  )
}

test('each request goes to one band, on both screens', () => {
  for (const ctx of [{ simple: true }, { simple: false }])
    for (const [t, want] of [
      ['play G D Em C', 'chords|G D Em C'],
      ['jam on G D Em C', 'chords|G D Em C'],
      ['use the chords Am F C G at 100', 'chords|Am F C G'],
      ['12 bar blues in E', 'chords|blues in E'],
      ['jam on a blues in A', 'chords|blues in A'],
      ['jam on Wonderwall', 'jam_on|Wonderwall'],
      ['jam in A minor at 90 bpm', 'jam_on|Am'],
      ['play some reggae', 'jam_on|reggae'],
      ['jam on Creep in A', 'jam_on|Creep'],
      ['play Happy Birthday for Rose', 'birthday|Rose'],
      ['play Happy Birthday', 'sing|Happy Birthday to You'],
      ['jam on Happy Birthday', 'sing|Happy Birthday to You'],
      ['jam on Silent Night', 'sing|Silent Night'],
    ])
      assert.equal(first(t, ctx), want, `${t} ${JSON.stringify(ctx)}`)
  assert.deepEqual(read('use the chords Am F C G at 100', {})[1], { name: 'tempo', args: { bpm: 100 } })
})
test('a feel or a length the chord band does not have still gets a band', () => {
  assert.equal(first('play reggae with the chords A D E'), 'jam_on|A D E')
  assert.equal(read('play reggae with the chords A D E', {})[0].args.feel, 'reggae')
  const long = Array(5).fill('G D Em C').join(' ')
  assert.equal(first(`play ${long}`), `jam_on|${long}`)
  assert.equal(planJam(read(`play ${long}`, {})[0].args).bars, 20)
})
test('starting one kind of music clears the other', () => {
  const s = fresh()
  s.edit(jam({ song: 'Hallelujah' }))
  assert.ok(s.arr.jam && s.arr.triplet)
  s.edit(vamp({ chords: 'G D Em C' }))
  assert.ok(s.arr.vamp && !s.arr.jam && !s.arr.triplet)
  assert.deepEqual(s.arr.tracks.map((t) => t.id).sort(), ['bass', 'drums', 'keys'])
  s.edit(jam({ song: 'Creep' }))
  assert.ok(s.arr.jam && !s.arr.vamp && !s.arr.take.vamp)
  assert.equal(s.arr.title, 'Creep')
  for (const start of [jam({ song: 'Creep' }), vamp({ blues: 'E' })]) {
    const x = fresh()
    x.edit(start)
    x.edit([{ op: 'make', plan: plan({ style: 'cozy', seed: 3 }) }])
    assert.ok(x.arr.made && !x.arr.jam && !x.arr.vamp)
    const y = fresh()
    y.edit(start)
    y.edit([{ op: 'hear', notes: [] }])
    assert.ok(!y.arr.chart && !y.arr.jam && !y.arr.vamp)
    const z = fresh()
    z.edit(start)
    z.edit([{ op: 'chart', name: 'A song', bpb: 4, chords: [{ name: 'C', beats: 4 }] }])
    assert.ok(z.arr.chart && !z.arr.jam && !z.arr.vamp)
  }
})
test('a loop recorded over either one keeps the chords under it', () => {
  for (const start of [jam({ song: 'Creep' }), vamp({ chords: 'G D Em C' })]) {
    const s = fresh()
    s.edit(start)
    s.edit(loop)
    assert.ok(s.arr.chart && s.arr.bars === 4)
    assert.equal(s.arr.tracks.find((t) => t.id === 'L1').notes.length, 2)
  }
})
