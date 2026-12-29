// Trumpet and horns: the sound itself, the part the horns play, and how they are asked for.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Session } from '../../public/js/session.js'
import { INSTRUMENTS } from '../../public/js/catalog.js'
import { PACKS, ABOUT, LEVEL } from '../../public/parlor/js/packs.js'
import { PARTS } from '../../public/parlor/js/parts.js'
import '../../public/parlor/js/song.js'
import { LEADS } from '../../public/parlor/js/make.js'
import { SONGS, find, arranged } from '../../public/parlor/js/lessons.js'
import { interpret } from '../../public/parlor/js/memory.js'
import { read, TOOLS } from '../../public/parlor/js/mate.js'

// The worklet, run here with the clock turned by hand.
globalThis.sampleRate = 48000
globalThis.currentTime = 0
let Voices
globalThis.AudioWorkletProcessor = class {
  constructor() {
    this.port = {}
  }
}
globalThis.registerProcessor = (_, k) => (Voices = k)
new Function(
  fs.readFileSync(new URL('../../public/parlor/js/voices-worklet.js', import.meta.url), 'utf8'),
)()
function sound(voice, notes, seconds) {
  const p = new Voices({ processorOptions: { voice } }),
    send = (m) => p.port.onmessage({ data: m }),
    out = [new Float32Array(seconds * 48000), new Float32Array(seconds * 48000)]
  send({ type: 'set', values: { attack: 0.004, release: 0.18 } })
  notes.forEach(([at, dur, pitch, gain], i) => {
    send({ type: 'at', kind: 'on', time: at, id: i, freq: 440 * 2 ** ((pitch - 69) / 12), gain })
    send({ type: 'at', kind: 'off', time: at + dur, id: i })
  })
  for (let i = 0; i + 128 <= out[0].length; i += 128) {
    currentTime = i / 48000
    p.process(null, [out.map((x) => x.subarray(i, i + 128))])
  }
  return { L: out[0], R: out[1], left: p.voices.length }
}
const cut = (x, a, b) => x.subarray(Math.round(a * 48000), Math.round(b * 48000)),
  rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length),
  edge = (x) => {
    let d = 0
    for (let i = 1; i < x.length; i++) d += (x[i] - x[i - 1]) ** 2
    return Math.sqrt(d / x.length) / rms(x)
  }
const hz = (x) => {
  let best = 0,
    at = 0
  for (let lag = 40; lag < 400; lag++) {
    let s = 0
    for (let i = 0; i < 4000; i++) s += x[i] * x[i + lag]
    if (s > best * 1.02) {
      best = s
      at = lag
    }
  }
  return 48000 / at
}

test('a trumpet is in tune, starts and stops cleanly, and gets brighter when it is played harder', () => {
  const { L, left } = sound(
    'trumpet',
    [
      [0, 0.9, 70, 0.9],
      [1.5, 0.9, 70, 0.3],
    ],
    3,
  )
  assert.ok(L.every(Number.isFinite))
  assert.ok(L.every((v) => Math.abs(v) < 1))
  assert.ok(Math.abs(1200 * Math.log2(hz(cut(L, 0.2, 0.4)) / 466.16)) < 20, 'in tune')
  assert.ok(edge(cut(L, 0.3, 0.8)) > edge(cut(L, 1.8, 2.3)) * 1.25, 'brighter')
  assert.ok(edge(cut(L, 0.3, 0.8)) > edge(cut(L, 0, 0.012)), 'the edge comes just after the note')
  assert.ok(rms(cut(L, 0.3, 0.8)) > rms(cut(L, 1.8, 2.3)) * 1.6, 'louder')
  assert.ok(rms(cut(L, 1.35, 1.5)) < 0.001 && rms(cut(L, 2.85, 3)) < 0.001, 'silent after')
  assert.equal(left, 0)
})
test('the horns are three players across the room', () => {
  const { L, R } = sound('horns', [[0, 1.4, 60, 0.7]], 2),
    a = cut(L, 0.3, 1.3),
    b = cut(R, 0.3, 1.3)
  let ab = 0
  for (let i = 0; i < a.length; i++) ab += a[i] * b[i]
  const same = ab / a.length / rms(a) / rms(b)
  assert.ok(same > 0.05 && same < 0.9, `${same}`)
  assert.ok(Math.abs(20 * Math.log10(rms(a) / rms(b))) < 2.5)
})
test('both are on the shelf, for your keys and for a tune Kai makes up', () => {
  for (const id of ['trumpet', 'horns']) {
    assert.ok(INSTRUMENTS[id] && ABOUT[id] && Number.isFinite(LEVEL[id]) && LEADS.includes(id), id)
    assert.equal(PACKS.filter((p) => p.items.includes(id)).length, 1)
  }
  assert.equal(PACKS.flatMap((p) => p.items).length, 29)
})

const play = (title, bpm) => {
  const g = find(title),
    s = new Session(() => ({ beat: null, seconds: 0 }))
  s.edit([
    { op: 'chart', name: g.title, bpb: g.bpb, bpm: bpm ?? g.bpm, ...arranged(g) },
    { op: 'band', part: 'horns', action: 'on' },
  ])
  return [s.arr, s.arr.tracks.find((t) => t.id === 'horns'), g]
}
test('in every song they call the singer in, stay under the tune, and only play the chords', () => {
  for (const { title } of SONGS) {
    const [a, t, g] = play(title),
      start = a.intro * a.bpb
    assert.ok(
      t.notes.some((n) => n.start < start),
      `${title}: a call in the introduction`,
    )
    assert.ok(
      t.notes.every((n) => n.start >= start || n.start + n.dur <= start),
      `${title}: a breath before the words`,
    )
    for (const n of t.notes) {
      const c = a.harmony.chords.find(
        (q) => n.start >= q.start - 1e-6 && n.start < q.start + q.dur - 1e-6,
      )
      assert.ok(c.pcs.includes(n.pitch % 12), `${title} ${n.start}`)
      assert.ok(n.pitch >= 48 && n.pitch <= 72)
    }
    const under = t.notes.filter((n) => n.start >= start)
    assert.ok(under.length >= g.chords.split(' ').length / 2, title)
    for (const p of new Set(t.notes.map((n) => n.pitch))) {
      const l = t.notes.filter((n) => n.pitch === p)
      for (let i = 1; i < l.length; i++)
        assert.ok(l[i - 1].start + l[i - 1].dur <= l[i].start + 1e-3, `${title}: one breath at a time`)
    }
  }
})
test('slow songs are held, brisk ones are short', () => {
  const len = (t) => t.notes.reduce((s, n) => s + n.dur, 0) / t.notes.length
  assert.ok(len(play('Silent Night')[1]) > len(play('Jingle Bells')[1]) * 1.4)
})
test('Everyone in a song has the horns. A jam only has them when they are asked for', () => {
  const all = play('Silent Night')[0]
  assert.ok(all.tracks.length === 1)
  const s = new Session(() => ({ beat: null, seconds: 0 })),
    g = find('Silent Night')
  s.edit([
    { op: 'chart', name: g.title, bpb: g.bpb, bpm: g.bpm, ...arranged(g) },
    { op: 'band', part: 'everyone', action: 'on' },
  ])
  assert.equal(s.arr.tracks.length, Object.keys(PARTS).length)
  assert.ok(s.arr.tracks.some((t) => t.id === 'horns'))
  const j = new Session(() => ({ beat: null, seconds: 0 })),
    heard = [48, 53, 55, 48].flatMap((r, b) =>
      [0, 4, 7].map((i) => ({ id: `${b}${i}`, start: b * 4, dur: 3.9, pitch: r + 12 + i, vel: 80 })),
    )
  j.edit([
    { op: 'hear', notes: heard },
    { op: 'band', part: 'everyone', action: 'on' },
  ])
  assert.ok(!j.arr.tracks.some((t) => t.id === 'horns'))
  j.edit([{ op: 'band', part: 'horns', action: 'on' }])
  assert.ok(j.arr.tracks.find((t) => t.id === 'horns').notes.length > 3)
})
test('asked for in plain words', () => {
  const song = {
      singing: true,
      simple: true,
      lesson: 'Silent Night',
      playing: true,
      playing_parts: ['keys', 'drums'],
    },
    made = {
      playing: true,
      made: { style: 'jazzy', lead: 'clarinet' },
      playing_parts: ['drums', 'bass'],
    },
    one = (t, x) => {
      const r = read(t, x)
      assert.equal(r?.length, 1, `${t} ${JSON.stringify(r)}`)
      return r[0]
    }
  for (const t of [
    'bring in the horns',
    'add a trumpet',
    'add some brass',
    'bring in a horn section',
    'add trombones',
    'add a french horn',
  ])
    assert.deepEqual(one(t, song), { name: 'band', args: { part: 'horns', action: 'on' } }, t)
  assert.deepEqual(one('no horns', { ...song, playing_parts: ['horns'] }).args, {
    part: 'horns',
    action: 'off',
  })
  assert.deepEqual(one('horns at 40 percent', song).args, { part: 'horns', percent: 40 })
  assert.deepEqual(one('more brass', { ...song, playing_parts: ['horns'] }).args, {
    part: 'horns',
    action: 'louder',
  })
  assert.deepEqual(one('make me sound like a trumpet', song), {
    name: 'sound',
    args: { instrument: 'trumpet' },
  })
  assert.deepEqual(one('I want to play the trumpet', song), {
    name: 'sound',
    args: { instrument: 'trumpet' },
  })
  assert.deepEqual(one('make my keys sound like a brass section', song), {
    name: 'sound',
    args: { instrument: 'horns' },
  })
  assert.deepEqual(one('play that on trumpet', made), {
    name: 'make',
    args: { style: 'jazzy', lead: 'trumpet', change: true },
  })
  const sax = read('add a saxophone', song)
  assert.equal(sax[0].args.part, 'horns')
  assert.match(sax[1].args.reply, /no saxophone.*horns are/)
  assert.match(
    read('make me sound like a saxophone', song)[1].args.reply,
    /do not have a saxophone.*clarinet/,
  )
  assert.ok(TOOLS.find((t) => t.name === 'band').parameters.properties.part.enum.includes('horns'))
  assert.ok(
    TOOLS.find((t) => t.name === 'sound').parameters.properties.instrument.enum.includes('trumpet'),
  )
})
test('a Broadway memory has a pit band with horns in it', () => {
  assert.ok(interpret('I loved Broadway in my college years').music.band.horns)
})
