// A scene as a short video: its shape, its timing, its words, and how it is asked for. The picture and the sound are checked in the browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import { VIDEO, SHAPES, SECONDS, fades, wrap, even } from '../../public/parlor/js/film.js'
import '../../public/parlor/js/packs.js'
import { read, TOOLS } from '../../public/parlor/js/mate.js'

test('both shapes are full size and even, so any phone plays them', () => {
  assert.deepEqual(SHAPES.tall.size, [720, 1280])
  assert.deepEqual(SHAPES.wide.size, [1280, 720])
  assert.match(VIDEO[0], /avc1.*mp4a/)
  assert.ok(SECONDS >= 20 && SECONDS <= 40)
})
test('it opens on a closed curtain, so that is the picture a message shows, and it ends in the dark', () => {
  assert.equal(fades(0).curtain, 1)
  assert.equal(fades(0).picture, 1)
  assert.equal(fades(4).curtain, 0)
  assert.equal(fades(5).picture, 1)
  assert.equal(fades(SECONDS).picture, 0)
  assert.equal(fades(0.5).title, 0)
  assert.equal(fades(4).title, 1)
  assert.equal(fades(4).credit, 0)
  assert.equal(fades(SECONDS - 2.4).credit, 1)
  for (let t = 0; t <= SECONDS; t += 0.1)
    for (const v of Object.values(fades(t))) assert.ok(v >= 0 && v <= 1)
})
test('long words wrap, and never run off the picture', () => {
  const width = (s) => s.length * 10
  assert.deepEqual(wrap('Down in the pit', width, 400), ['Down in the pit'])
  const l = wrap('Dancing in the pit at a festival in Chicago with my friends', width, 200)
  assert.ok(l.length > 2 && l.every((x) => width(x) <= 200))
  assert.equal(l.join(' '), 'Dancing in the pit at a festival in Chicago with my friends')
  assert.ok(wrap('A'.repeat(60), width, 200).every((x) => width(x) <= 200))
  assert.deepEqual(wrap('  ', width, 200), [])
  assert.deepEqual(even('For Mom, with love', width, 150), ['For Mom,', 'with love'])
  assert.deepEqual(even('Down in the pit', width, 400), ['Down in the pit'])
  assert.ok(
    even('Dancing in the pit at a festival in Chicago', width, 200).every((x) => width(x) <= 200),
  )
  assert.ok(even('A'.repeat(60), width, 200).every((x) => width(x) <= 200))
})
test('asked for in plain words', () => {
  const on = {
      simple: true,
      scene: 'Down in the pit',
      playing: true,
      made: { style: 'beat' },
      playing_parts: ['drums'],
    },
    one = (t, x = on) => {
      const r = read(t, x)
      assert.equal(r?.length, 1, `${t} ${JSON.stringify(r)}`)
      return r[0]
    }
  for (const t of [
    'make a video of this',
    'save this as a video',
    'export this as a video',
    'Kai, make me a video',
    'can you make a movie of this scene',
    'turn this into a video',
  ])
    assert.deepEqual(one(t), { name: 'make_video', args: {} }, t)
  assert.match(
    one('make a video of this', { simple: true, playing_parts: [] }).args.reply,
    /Take me back/,
  )
  assert.match(one('how do I make a video').args.reply, /Video/)
  assert.notEqual(
    read('play video games music', { simple: true, playing_parts: [] })?.[0].name,
    'make_video',
  )
  assert.ok(TOOLS.find((t) => t.name === 'make_video'))
})
