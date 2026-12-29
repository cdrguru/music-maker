// The Animals pack: the recordings are there and credited, tunes stay in tune, and Kai knows a request for a wolf from a song about one.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { INSTRUMENTS } from '../../public/js/catalog.js'
import { PACKS, ABOUT, LEVEL, soundFor } from '../../public/parlor/js/packs.js'
import { ANIMALS, CALLS, FILES, Animal, speed } from '../../public/parlor/js/animals.js'
import { read, TOOLS } from '../../public/parlor/js/mate.js'
import '../../public/parlor/js/song.js'

const DIR = new URL('../../public/parlor/animals/', import.meta.url)
test('every animal is on the shelf with a recording, a level and a credit', () => {
  assert.deepEqual(PACKS.find((p) => p.id === 'animals').items, ANIMALS)
  for (const a of ANIMALS) {
    assert.equal(INSTRUMENTS[a].source, 'animal')
    assert.equal(ABOUT[a].length, 3, a)
    assert.match(ABOUT[a][2], /^Recordings?: /)
    assert.ok(Number.isFinite(LEVEL[a]), a)
    assert.equal(soundFor(a).hold, false, 'one tap is one whole call')
  }
  const readme = fs.readFileSync(new URL('README.md', DIR), 'utf8'),
    there = fs
      .readdirSync(DIR)
      .filter((f) => f.endsWith('.mp3'))
      .sort()
  assert.deepEqual(
    there,
    FILES.map((f) => f.split('/').at(-1)).sort(),
    'no recording is missing or left over',
  )
  for (const f of there) {
    const [name, n] = f.replace('.mp3', '').split('-')
    assert.ok(
      readme.includes(`\`${f.replace('.mp3', '')}\``) ||
        (new RegExp(`\`${name}-1\` to \`${name}-(\\d)\``).exec(readme)?.[1] ?? 0) >= +n,
      `${f} has a source`,
    )
  }
  assert.ok(
    there.reduce((s, f) => s + fs.statSync(new URL(f, DIR)).size, 0) < 800e3,
    'small enough for the one-file gift',
  )
})
test('a call that follows the keys stays in tune across the whole keyboard', () => {
  for (const [a, calls] of Object.entries(CALLS))
    for (const [, root, follow] of calls)
      for (let p = 21; p <= 108; p++) {
        const r = speed(p, root, follow)
        assert.ok(r > 0.35 && r < 2.9, `${a} ${p}`)
        if (follow === 1) {
          const off = (12 * Math.log2(r) + root - p) / 12
          assert.ok(
            Math.abs(off - Math.round(off)) < 1e-9,
            `${a} on ${p} is a whole number of octaves away`,
          )
        }
      }
})
// A stand-in for the sound card that writes down what each voice was told to do.
function stage(hold) {
  const made = [],
    P = () => ({
      value: 1,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      cancelScheduledValues() {},
      setTargetAtTime() {},
    }),
    N = () => ({ gain: P(), connect: (x) => x, disconnect() {} })
  const ctx = {
    currentTime: 0,
    createGain: N,
    createBufferSource: () => {
      const s = {
        ...N(),
        playbackRate: { value: 1 },
        start(t) {
          s.from = t
        },
        stop(t) {
          s.to = t ?? 0
        },
      }
      made.push(s)
      return s
    },
  }
  const zoo = {
      calls: new Map([
        [
          'owl',
          [
            { root: 60, follow: 1, buffer: 'a' },
            { root: 60, follow: 1, buffer: 'b' },
          ],
        ],
      ]),
      load: async () => {},
    },
    a = new Animal(ctx, zoo, 'owl', { hold, attack: 0.004, rings: 0 })
  return {
    ctx,
    made,
    a,
    on: (id, pitch, time = 0) => a.post({ type: 'at', kind: 'on', time, id, pitch, gain: 0.8 }),
    off: (id, time = 0) => a.post({ type: 'at', kind: 'off', time, id }),
  }
}
test('one tap is one whole call, the next note takes over, and held keys sing together', () => {
  const s = stage(false)
  s.on(1, 60)
  s.off(1)
  assert.equal(s.made[0].to, undefined, 'letting go does not cut it')
  assert.equal(s.made[0].loop, false)
  s.ctx.currentTime = 0.5
  s.on(2, 64)
  assert.ok(s.made[0].to < 1, 'the first makes room')
  assert.deepEqual(
    s.made.map((x) => x.buffer),
    ['a', 'b'],
    'calls take turns',
  )
  s.on(3, 67)
  assert.equal(s.made[1].to, undefined, 'a key still down keeps singing')
  s.a.post({ type: 'panic' })
  assert.equal(s.a.voices.size, 0)
})
test('a long note written under a short one is not cut off when the short one starts', () => {
  const s = stage(false)
  s.on(1, 48, 1)
  s.off(1, 5)
  s.on(2, 64, 2)
  s.off(2, 2.5)
  assert.equal(s.made[0].to, undefined)
  s.on(3, 65, 3)
  assert.ok(s.made[1].to > 3 && s.made[1].to < 3.6)
  assert.equal(s.made[0].to, undefined)
})
test('Keeps going calls until the key is let go', () => {
  const s = stage(true)
  s.on(1, 60)
  assert.equal(s.made[0].loop, true)
  s.ctx.currentTime = 3
  s.off(1)
  assert.ok(s.made[0].to > 3 && s.made[0].to < 4)
})

const sing = {
    singing: true,
    simple: true,
    lesson: 'Silent Night',
    playing: true,
    playing_parts: ['keys'],
  },
  studio = { playing: false, playing_parts: [] },
  made = { playing: true, made: { style: 'cozy', lead: 'flute' }, playing_parts: ['drums'] }
const one = (t, ctx) => {
  const r = read(t, ctx)
  assert.equal(r?.length, 1, `${t}: ${JSON.stringify(r)}`)
  return r[0]
}
test('Kai knows what each animal says, and puts one on your keys', () => {
  for (const ctx of [sing, studio]) {
    for (const a of ANIMALS) {
      assert.deepEqual(one(`Kai, what does the ${a} say?`, ctx), { name: 'animal', args: { animal: a } })
      assert.deepEqual(one(`make me sound like a ${a}`, ctx), { name: 'sound', args: { instrument: a } })
    }
    for (const [t, a] of Object.entries({
      'play a bear sound': 'bear',
      'make an elephant noise': 'elephant',
      'what sound does a walrus make': 'walrus',
      'howl like a wolf': 'wolf',
      'can you do an owl hoot': 'owl',
      'let me hear the whale call': 'whale',
      'do the hedgehog': 'hedgehog',
      'elephant sound': 'elephant',
      'bird call': 'songbird',
      'What does a kitty say?': 'cat',
    }))
      assert.deepEqual(one(t, ctx), { name: 'animal', args: { animal: a } }, t)
    for (const [t, a] of Object.entries({
      'I want to play the owl': 'owl',
      'put a cat on my keys': 'cat',
      'make my keyboard sound like whales': 'whale',
      'I want to be a bear': 'bear',
      'turn me into a frog': 'frog',
    }))
      assert.deepEqual(one(t, ctx), { name: 'sound', args: { instrument: a } }, t)
  }
  assert.deepEqual(one('play that on owls', made), {
    name: 'make',
    args: { style: 'cozy', lead: 'owl', change: true },
  })
  assert.match(
    one('what animals do you have', sing).args.reply,
    /bear, a hedgehog, an owl, a walrus, an elephant.* and a cat/,
  )
  assert.match(one('play some animal sounds', studio).args.reply, /Which one/)
  assert.match(one('what does the cow say', sing).args.reply, /do not have a cow/)
  assert.deepEqual(TOOLS.find((t) => t.name === 'animal').parameters.properties.animal.enum, ANIMALS)
  assert.ok(
    ANIMALS.every((a) =>
      TOOLS.find((t) => t.name === 'sound').parameters.properties.instrument.enum.includes(a),
    ),
  )
})
test('a song with an animal in it is still a song', () => {
  for (const ctx of [sing, studio])
    for (const t of [
      'play Hungry Like the Wolf',
      'I am the walrus',
      'play Songbird',
      'play Blackbird',
      'play Free Bird',
      'the cat sat on my piano',
      'play Silent Night',
      'play Jingle Bells',
      'add sleigh bells',
      'I love my dog',
      'more trumpet',
      'my voice is too low',
      'what does this button do',
      'take me back to when my cat was a kitten and the radio was on',
    ])
      for (const c of read(t, ctx) ?? []) {
        assert.notEqual(c.name, 'animal', t)
        assert.ok(!ANIMALS.includes(c.args?.instrument), t)
      }
})
