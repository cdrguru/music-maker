// Memories someone kept: what is stored, what comes back, and how they are asked for.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../../public/js/session.js'
import '../../public/parlor/js/packs.js'
import { percent } from '../../public/parlor/js/song.js'
import { interpret, remix } from '../../public/parlor/js/memory.js'
import { hands, pack, unpack, findKept, add } from '../../public/parlor/js/kept.js'
import { read, TOOLS } from '../../public/parlor/js/mate.js'

const FESTIVAL = 'In the pit at a Chicago hip-hop festival'
const staged = (text, now = {}) => {
  const scene = interpret(text),
    plan = remix(scene, now).music,
    s = new Session(() => ({ beat: null, seconds: 0 }))
  s.edit([{ op: 'make', plan }])
  return {
    scene,
    now,
    plan,
    s,
    get arr() {
      return s.arr
    },
  }
}

test('a kept scene comes back the way it was left, players, levels, key and speed', () => {
  const x = staged(FESTIVAL, { mood: 'dreamy', light: 'blue' })
  x.s.edit([
    { op: 'level', part: 'drums', percent: 0 },
    { op: 'level', part: 'bass', percent: 60 },
    { op: 'transpose', by: 2 },
    { op: 'set_tempo', bpm: 88 },
  ])
  const r = JSON.parse(JSON.stringify(pack(x, 1000))),
    u = unpack(r)
  assert.equal(r.title, 'Down in the pit')
  assert.equal(r.text, FESTIVAL)
  assert.deepEqual(u.now, { mood: 'dreamy', light: 'blue' })
  assert.deepEqual(u.left.out, ['drums'])
  assert.equal(u.left.levels.bass, 60)
  assert.equal(u.left.shift, 2)
  assert.equal(u.left.bpm, 88)
  assert.deepEqual(remix(u.scene, u.now), remix(x.scene, x.now), 'the same music and the same lights')
  assert.deepEqual(hands(x.plan, x.arr), u.left)
})
test('a player added later is remembered too', () => {
  const x = staged(FESTIVAL)
  x.s.edit([{ op: 'band', part: 'flute', action: 'on' }])
  assert.equal(hands(x.plan, x.arr).levels.flute, 100)
})
test('a record that makes no sense is refused, so the words can be read again instead', () => {
  const r = pack(staged(FESTIVAL), 1)
  for (const bad of [
    null,
    {},
    { ...r, v: 9 },
    { ...r, scene: { ...r.scene, music: { style: 'nope' } } },
    { ...r, scene: null },
  ])
    assert.equal(unpack(bad), null)
})
test('a song on the program is kept as its words', () => {
  const scene = interpret('Silent Night'),
    r = pack({ scene, now: {}, plan: null, arr: null }, 5)
  assert.equal(r.left, null)
  assert.equal(JSON.stringify(r).includes('verses'), false)
  assert.equal(unpack(r).scene.guess.have.title, 'Silent Night')
})
test('keeping the same scene again replaces it, the newest comes first, and there is a most', () => {
  const r = (id) => ({ ...pack(staged(FESTIVAL), id), id: `m${id}` })
  let l = []
  for (let i = 1; i <= 3; i++) l = add(l, r(i))
  assert.deepEqual(
    l.map((x) => x.id),
    ['m3', 'm2', 'm1'],
  )
  l = add(l, { ...r(2), at: 9 })
  assert.deepEqual(
    l.map((x) => x.id),
    ['m2', 'm3', 'm1'],
  )
  assert.throws(
    () =>
      add(
        Array.from({ length: 40 }, (_, i) => r(i + 10)),
        r(99),
      ),
    /forty/i,
  )
})
test('the right one is found by a word or two', () => {
  const l = [
      pack(staged(FESTIVAL), 1),
      pack(staged('Christmas in my grandma\u2019s kitchen'), 2),
      pack(staged('prom night in 1986'), 3),
    ],
    got = (t) => findKept(l, t)?.at ?? null
  assert.equal(got('Chicago'), 1)
  assert.equal(got('my memory of prom'), 3)
  assert.equal(got("grandma's kitchen"), 2)
  assert.equal(got('grandma'), 2)
  assert.equal(got('the beach'), null)
  assert.equal(got(''), null)
})
test('asked for in plain words', () => {
  const on = {
      simple: true,
      scene: 'Down in the pit',
      playing: true,
      made: { style: 'beat' },
      playing_parts: ['drums'],
    },
    off = { simple: true, playing_parts: [] },
    c = (t, x) => {
      const r = read(t, x)
      assert.equal(r?.length, 1, `${t} ${JSON.stringify(r)}`)
      return r[0]
    }
  for (const t of [
    'keep this scene',
    'save this memory',
    'Kai, keep this one',
    'keep it',
    'save it',
    'remember this',
    'save this',
    'keep this memory please',
  ])
    assert.equal(c(t, on).name, 'keep_scene', t)
  assert.match(c('save this memory', off).args.reply, /Tell me a memory first/)
  for (const t of ['show my memories', 'open my memories', 'what memories did I keep'])
    assert.deepEqual(c(t, off), { name: 'open_memory', args: { name: '' } }, t)
  assert.deepEqual(c('open my memory of Chicago', off), {
    name: 'open_memory',
    args: { name: 'chicago' },
  })
  assert.deepEqual(c('go back to the prom memory', on), { name: 'open_memory', args: { name: 'prom' } })
  for (const [t, x, name] of [
    ['keep it going', on, 'say'],
    ['keep the drums off', on, 'band'],
    ['keep the choir', on, 'band'],
    ['play Memory from Cats', off, 'say'],
    ['take me back to prom night', off, 'scene'],
    ['how do I save this', off, 'say'],
  ])
    assert.equal(c(t, x).name, name, t)
  for (const n of ['keep_scene', 'open_memory']) {
    const t = TOOLS.find((q) => q.name === n)
    assert.ok(t, n)
  }
})
