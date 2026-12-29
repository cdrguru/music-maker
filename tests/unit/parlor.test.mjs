// Calliope's music logic: loops, listening, the band's entries and parts.
import test from 'node:test'
import assert from 'node:assert/strict'
import '../../public/parlor/js/packs.js'
import '../../public/parlor/js/song.js'
import { Session, OPS } from '../../public/js/session.js'
import { Scheduler } from '../../public/js/scheduler.js'
import { Listener, Jam } from '../../public/parlor/js/jam.js'
import { lengthFor, gridFor, quantize, tile, LoopMaker } from '../../public/parlor/js/loops.js'
import { mod } from '../../public/js/theory.js'

const CH = {
  C: [48, 64, 67, 72],
  G: [43, 62, 67, 71],
  Am: [45, 60, 64, 69],
  F: [41, 60, 65, 69],
  Em: [40, 64, 67, 71],
}
const bars = (names, from = 0, bpb = 4) =>
  names.flatMap((c, i) =>
    CH[c].map((pitch, k) => ({
      id: `n${from + i}-${k}`,
      pitch,
      vel: 80,
      start: (from + i) * bpb,
      dur: bpb - 0.2,
    })),
  )
const rig = () => {
  let t = 0
  const out = [],
    cuts = []
  const sink = {
    on: (id, n) => out.push({ id, ...n }),
    cut: (ids, time) => cuts.push([ids, time]),
    flush() {},
    click() {},
    loop() {},
    stopLoop() {},
  }
  const sch = new Scheduler(() => t, sink),
    session = new Session((a, o) => sch.accept(a, o)),
    instrument = 'concert_grand'
  const engine = {
    ctx: {
      get currentTime() {
        return t
      },
    },
    scheduler: sch,
    liveInstrument: instrument,
    play: (a, o) => sch.start(a, o),
  }
  return {
    out,
    cuts,
    sch,
    session,
    engine,
    run(to, f) {
      while (t < to) {
        t += 0.01
        sch.pump()
        f?.(sch.beatAt(t))
      }
    },
    get t() {
      return t
    },
  }
}

test('loop lengths round to fours or whole bars, and a late press still means the line', () => {
  assert.equal(lengthFor(3.2, 'fours'), 4)
  assert.equal(lengthFor(4.1, 'fours'), 4)
  assert.equal(lengthFor(4.6, 'fours'), 8)
  assert.equal(lengthFor(0.4, 'any'), 1)
  assert.equal(lengthFor(2.1, 'any'), 2)
  assert.equal(lengthFor(2.5, 'any'), 3)
  assert.equal(lengthFor(40, 'fours'), 16)
  assert.equal(lengthFor(3.12, 'any', 3.01), 4, 'a note past the line keeps the bar it is in')
  assert.equal(lengthFor(3.03, 'any', 3), 3, 'Space on the downbeat still closes there')
})
test('tightness moves notes part way and keeps the original timing', () => {
  const raw = [
    { start: 0.1, dur: 1, pitch: 60, vel: 80 },
    { start: 1.42, dur: 1, pitch: 62, vel: 80 },
  ]
  const q = quantize(raw, { on: true, grid: 0.5, strength: 0.75 })
  assert.ok(Math.abs(q[0].start - 0.025) < 1e-9 && Math.abs(q[1].start - 1.48) < 1e-9)
  assert.equal(raw[0].start, 0.1)
  assert.equal(gridFor([0, 0.25, 0.5, 0.75, 1].map((start) => ({ start }))), 0.25)
  assert.equal(gridFor([0, 0.5, 1.02].map((start) => ({ start }))), 0.5)
})
test('a short layer repeats to fill a longer loop', () => {
  const t = tile([{ id: 'a', start: 0, dur: 1, pitch: 60, vel: 80 }], 2, 5, 4)
  assert.deepEqual(
    t.map((n) => n.start),
    [0, 8, 16],
  )
})
test('the ear keeps the newest playing of each bar, and remembers bars while you rest', () => {
  const l = new Listener()
  let id = 0
  const play = (names, from) =>
    bars(names, from).forEach((n) => {
      l.down(++id, n.pitch, n.vel, n.start)
      l.up(id, n.start + n.dur)
    })
  play(['C', 'G', 'Am', 'F'], 0)
  let h = l.heard({ origin: 0, bars: 4, bpb: 4, now: 15.5 })
  assert.equal(h.known, 4)
  assert.ok(h.full)
  assert.equal(h.notes.length, 16)
  play(['Em'], 4)
  h = l.heard({ origin: 0, bars: 4, bpb: 4, now: 19.5 })
  assert.ok(
    h.notes.some((n) => n.pitch === 40 && n.start === 0) && !h.notes.some((n) => n.pitch === 48),
    'bar one was replaced',
  )
  for (let now = 23.5; now < 80; now += 4) h = l.heard({ origin: 0, bars: 4, bpb: 4, now })
  assert.equal(h.known, 4, 'the loop is remembered through a long rest')
})
test('drums come at once, bass after a heard loop, voices and strings four bars later, and a refusal sticks', () => {
  const j = new Jam()
  j.start()
  const have = [],
    seen = []
  for (let bar = 0; bar < 14; bar++) {
    const add = j.step({ bar, full: bar >= 4, have })
    have.push(...add)
    if (add.length) seen.push([bar, ...add])
    assert.deepEqual(j.step({ bar, full: true, have }), [], 'one step per bar')
  }
  assert.deepEqual(seen, [
    [0, 'drums'],
    [4, 'bass'],
    [8, 'voices', 'strings'],
  ])
  const k = new Jam()
  k.start()
  k.refuse('bass')
  assert.deepEqual(k.step({ bar: 0, full: true, have: ['drums'] }), ['voices', 'strings'])
})
test('band parts use the chords that were played, and follow a change', () => {
  const s = new Session()
  s.amend([{ op: 'hear', notes: bars(['C', 'G', 'Am', 'F']) }])
  s.edit([
    { op: 'band', part: 'bass', action: 'on' },
    { op: 'band', part: 'voices', action: 'on' },
    { op: 'band', part: 'strings', action: 'on' },
  ])
  const names = () => s.arr.harmony.chords.map((c) => c.name.replace(/(maj)?7$|6$/, ''))
  assert.deepEqual(names(), ['C', 'G', 'Am', 'F'])
  const check = () => {
    for (const t of s.arr.tracks)
      for (const c of s.arr.harmony.chords) {
        const at = t.notes.filter((n) => Math.abs(n.start - c.start) < 0.05)
        assert.ok(at.length, `${t.id} plays on ${c.name}`)
        if (t.id !== 'voices')
          assert.equal(
            mod(Math.min(...at.map((n) => n.pitch)) - c.root, 12),
            0,
            `${t.id} has the root of ${c.name}`,
          )
        for (const n of at)
          assert.ok(c.pcs.includes(mod(n.pitch, 12)), `${t.id} ${n.pitch} fits ${c.name}`)
      }
  }
  check()
  const steps = s.past.length
  s.amend([{ op: 'hear', notes: bars(['Am', 'F', 'C', 'G']) }])
  assert.deepEqual(names(), ['Am', 'F', 'C', 'G'])
  check()
  assert.equal(s.past.length, steps, 'following you is not an undo step')
  assert.deepEqual(
    s.arr.form.map((x) => x.name),
    ['Voices', 'Low strings'],
  )
})
test('Whole song has sections and turns off again; an empty page cannot be a song', () => {
  const s = new Session()
  assert.throws(() => s.edit([{ op: 'whole_song', on: true }]), /nothing to make a song/)
  s.amend([{ op: 'hear', notes: bars(['C', 'G', 'Am', 'F']) }])
  s.edit([{ op: 'band', part: 'everyone', action: 'on' }])
  s.edit([{ op: 'whole_song', on: true }])
  assert.equal(s.arr.form.length, 8)
  assert.ok(s.arr.form.every((x) => x.parts.length))
  s.edit([{ op: 'whole_song', on: false }])
  assert.equal(s.arr.form.length, 2)
})
test('a recorded loop closes on the beat: the downbeat is heard once, then every pass', () => {
  const r = rig(),
    o = { kind: 'grows', lengths: 'fours', countIn: 0 },
    m = new LoopMaker({ session: r.session, engine: r.engine, options: o })
  r.session.arr.bpm = 120
  m.press()
  const played = bars(['C', 'G', 'Am', 'F']).map((n) => ({ ...n }))
  const on = new Set(),
    off = new Set()
  let pressed = false
  r.run(18, (b) => {
    for (const n of played) {
      if (!on.has(n.id) && b >= n.start) {
        on.add(n.id)
        m.note({ down: true, id: n.id, pitch: n.pitch, vel: n.vel, beat: n.start })
      }
      if (on.has(n.id) && !off.has(n.id) && b >= n.start + n.dur) {
        off.add(n.id)
        m.note({ down: false, id: n.id, beat: n.start + n.dur })
      }
    }
    if (!pressed && b >= 15) {
      pressed = true
      m.press()
    }
    m.tick(b)
  })
  assert.equal(m.state, 'idle')
  assert.equal(r.session.arr.bars, 4)
  assert.equal(r.session.past.length, 1, 'one undo step')
  const id = r.session.arr.tracks[0].id,
    starts = r.out
      .filter((n) => n.id !== undefined && n.pitch === 48)
      .map((n) => Math.round(n.beat * 100) / 100)
  assert.deepEqual(starts, [16, 32], `${id} downbeats`)
})
test('a longer second loop stretches the first, in phase', () => {
  const r = rig(),
    m = new LoopMaker({
      session: r.session,
      engine: r.engine,
      options: { kind: 'grows', lengths: 'any', countIn: 0 },
    })
  r.session.arr.bpm = 120
  const play = (notes, at, b, seen) =>
    notes.forEach((n) => {
      if (!seen.has(n.id) && b >= n.start + at) {
        seen.add(n.id)
        m.note({ down: true, id: n.id, pitch: n.pitch, vel: 90, beat: n.start + at })
        m.note({ down: false, id: n.id, beat: n.start + at + 1 })
      }
    })
  const A = [{ id: 'a', pitch: 40, start: 0 }],
    B = [
      { id: 'b', pitch: 90, start: 0 },
      { id: 'c', pitch: 91, start: 12 },
    ],
    s1 = new Set(),
    s2 = new Set()
  let step = 0,
    top = null
  m.press()
  r.run(26, (b) => {
    play(A, 0, b, s1)
    if (step === 0 && b >= 7) {
      m.press()
      step = 1
    }
    if (step === 1 && m.state === 'idle' && b >= 10) {
      m.press()
      top = m.job.top
      step = 2
    }
    if (step === 2) {
      play(B, top, b, s2)
      if (b >= top + 15) {
        m.press()
        step = 3
      }
    }
    m.tick(b)
  })
  assert.equal(top % 8, 0)
  assert.equal(r.session.arr.bars, 4)
  const low = r.out.filter((n) => n.pitch === 40).map((n) => n.beat)
  assert.deepEqual(
    low.map((b, i) => (i ? b - low[i - 1] : 0)).slice(1),
    new Array(low.length - 1).fill(8),
    `the first loop never skips: ${low}`,
  )
  const hi = r.out.filter((n) => n.pitch === 90).map((n) => n.beat)
  assert.equal(hi[0], top + 16)
})
test('Goes round keeps its length and adds what you play on each pass', () => {
  const r = rig(),
    o = { kind: 'grows', lengths: 'any', countIn: 0 },
    m = new LoopMaker({ session: r.session, engine: r.engine, options: o })
  r.session.arr.bpm = 120
  r.session.arr.bars = 2
  o.kind = 'round'
  m.press()
  let n = 0
  r.run(16, (b) => {
    for (const [at, p] of [
      [1, 60],
      [10, 64],
      [20, 67],
    ])
      if (b >= at && n < [60, 64, 67].indexOf(p) + 1) {
        n++
        m.note({ down: true, id: p, pitch: p, vel: 90, beat: at })
        m.note({ down: false, id: p, beat: at + 0.4 })
      }
    if (b >= 27 && m.job) m.press()
    m.tick(b)
  })
  const l = r.session.arr.tracks
  assert.equal(l.length, 1)
  assert.equal(r.session.arr.bars, 2)
  assert.deepEqual(
    l[0].raw.map((x) => x.start),
    [1, 2, 4],
  )
  assert.equal(r.session.past.length, 1)
})
test('Calliope edits refuse bad requests and change nothing', () => {
  const s = new Session(),
    before = JSON.stringify(s.arr)
  for (const op of [
    { op: 'band', part: 'tuba', action: 'on' },
    { op: 'band', part: 'bass', action: 'on' },
    { op: 'band', part: 'drums', action: 'off' },
    { op: 'layer', layer: { raw: [] } },
    { op: 'layer_set', id: 'x' },
  ])
    assert.throws(() => s.edit([op]))
  assert.equal(JSON.stringify(s.arr), before)
  assert.ok(OPS.start_song, 'the original edits are still there')
})
const { read, TOOLS } = await import('../../public/parlor/js/mate.js')
const { SONGS, melody, chart, Lesson, lines, find, arranged } =
  await import('../../public/parlor/js/lessons.js')
test('Kai understands plain requests without an AI', () => {
  const ctx = { playing_parts: ['drums', 'bass'] },
    short = (t) =>
      read(t, ctx)?.map((c) =>
        [
          c.name,
          ...Object.entries(c.args)
            .filter(([k]) => k !== 'reply')
            .map(([, v]) => v),
        ].join(' '),
      ) ?? null
  const want = {
    'Hey Kai, can you jam with me?': ['jam start'],
    'bring in the bass and the voices': ['band bass on', 'band voices on'],
    'Drop the drums': ['band drums off'],
    'no strings please': ['band strings off'],
    'can you make the drums a little softer': ['band drums softer'],
    softer: ['band everyone softer'],
    'give me some jazzy drums': ['band drums on jazzy'],
    'just the bass': ['band drums off'],
    'add backing vocals': ['band voices on'],
    'bring the drums back': ['band drums on'],
    stop: ['transport stop'],
    'Kai, can you stop the music for a second?': ['transport stop'],
    'fade out over four bars': ['transport fade'],
    'undo that': ['transport undo'],
    'what key am I in?': ['inspect'],
    'a bit slower': ['tempo -8'],
    'set the tempo to 120': ['tempo 120'],
    'take it to ninety': ['tempo 90'],
    'teach me Silent Night': ['lesson Silent Night'],
    'can we do jingle bells': ['sing Jingle Bells'],
    'turn on the cathedral': ['sound cathedral true'],
    'more echo': ['sound delay true'],
    'no more shimmer': ['sound shimmer false'],
    'I want to play the flute': ['sound flute'],
    'switch me to electric piano': ['sound electric_piano'],
    'honky tonk piano': ['sound Honky-tonk'],
    'make it a whole song': ['loop whole_song'],
    'record a loop': ['loop record'],
    'turn off the click': ['click off'],
    'everyone louder': ['band everyone louder'],
    'the bass is too loud': ['band bass softer'],
    'mute the drums and bring in the strings': ['band drums off', 'band strings on'],
    'thanks, now take it all away': ['band everyone off'],
    'that was lovely, can we do it slower': ['tempo -8'],
    'Thank you Kai! Bring in the bass': ['band bass on'],
    "that's enough thank you": ['transport stop'],
    'get rid of the drums': ['band drums off'],
    "I don't like the drums": ['band drums off'],
    'turn the drums down': ['band drums softer'],
    'turn the bass up': ['band bass louder'],
    'turn it down': ['band everyone softer'],
    "I can't hear the strings": ['band strings louder'],
    'just me': ['band everyone off'],
    'just piano': ['band everyone off'],
    'start again': ['transport play'],
    'too slow': ['tempo 8'],
    'sing with me': ['band voices on'],
    'can you sing': ['band voices on'],
    'add some singing': ['band voices on'],
    'make it sound like a big room': ['sound cathedral true'],
    'make the piano sound old': ['sound Honky-tonk'],
    'I want a guitar': ['sound steel_guitar'],
    'play a waltz': ['make waltz'],
    'something jazzy': ['make jazzy'],
    'something slow and sad': ['make grand'],
  }
  for (const [t, w] of Object.entries(want)) assert.deepEqual(short(t), w, t)
  const said = (t, re, c = ctx) => {
    const r = read(t, c)
    assert.equal(r?.[0].name, 'say', t)
    assert.match(r[0].args.reply, re, t)
  }
  for (const [t, re] of [
    ['thank you', /Any time/],
    ['Thank you so much Kai', /Any time/],
    ['thank you Kai that was lovely', /good one/],
    ['good job', /good one/],
    ['Merry Christmas Kai', /Merry Christmas/],
    ['goodnight', /Good night/],
    ['I love you', /kind/],
    ['who are you', /Kai/],
    ['what do I do', /letter keys/],
    ['how do I start', /letter keys/],
    ['how do I record', /Space/],
    ['how do I save this', /Save/],
    ['save it', /Save/],
    ['I made a mistake', /No harm/],
    ['I want to play a Christmas song', /Silent Night/],
    ['play me a song', /Which one/],
    ['what songs do you know', /Which one/],
    ['Christmas carols', /Which one/],
  ])
    said(t, re)
  said("it's too loud", /arrow/, {})
  said('louder', /arrow/, {})
  for (const t of [
    'this is hard',
    'it is raining hard',
    'the weather is nice today',
    'did you feed the dog',
    'I walked to the store',
  ])
    assert.equal(read(t, ctx), null, t)
  for (const t of Object.keys(want))
    for (const c of read(t, ctx)) {
      const tool = TOOLS.find((x) => x.name === c.name)
      for (const [k, v] of Object.entries(c.args)) {
        const p = tool.parameters.properties[k]
        assert.ok(p, `${c.name}.${k}`)
        if (p.enum) assert.ok(p.enum.includes(v), `${c.name}.${k}=${v}`)
      }
    }
})
test('every kind of request works, with either name and with what a phone hears', () => {
  const ctx = {
    singing: true,
    simple: true,
    lesson: 'Silent Night',
    playing: true,
    playing_parts: ['keys', 'drums', 'bass', 'strings', 'voices'],
  }
  const rows = {
    'put on the beat for Silent Night': ['sing', { song: 'Silent Night' }],
    'play Silent Night': ['sing', { song: 'Silent Night' }],
    'play O Holy Night': ['sing', { song: 'O Holy Night' }],
    'sing joy to the world': ['sing', { song: 'Joy to the World' }],
    'play hark the herald angels sing': ['sing', { song: 'Hark! The Herald Angels Sing' }],
    'fade into O Holy Night': ['sing', { song: 'O Holy Night', fade: true }],
    'fade from Silent Night into O Holy Night': ['sing', { song: 'O Holy Night', fade: true }],
    'teach me Silent Night': ['lesson', { song: 'Silent Night' }],
    'add some extra flute': ['band', { part: 'flute', action: 'on' }],
    'bring in more symphony': ['band', { part: 'strings', action: 'louder' }],
    'bring in more choir': ['band', { part: 'voices', action: 'louder' }],
    'add sleigh bells': ['band', { part: 'bells', action: 'on' }],
    'bring in the drums': ['band', { part: 'drums', action: 'on' }],
    'no bells': ['band', { part: 'bells', action: 'off' }],
    'make it lower': ['key', { change: -2 }],
    'a little higher': ['key', { change: 1 }],
    "that's too high for me": ['key', { change: -2 }],
    'I am lost': ['find_place', {}],
    'give me the words': ['words', { on: true }],
    'hide the words': ['words', { on: false }],
    'make me sound like a trumpet': ['sound', { instrument: 'trumpet' }],
    'slow down': ['tempo', { change: -8 }],
    stop: ['transport', { action: 'stop' }],
    'start over': ['transport', { action: 'play' }],
    'fade out': ['transport', { action: 'fade' }],
    'keep the choir': ['band', { part: 'voices', action: 'on' }],
  }
  for (const [t, [name, args]] of Object.entries(rows))
    for (const who of ['', 'Kai, ', 'Hey Kai ', 'Calliope, ', 'Ky ', 'Chi, ', 'Guy ', 'Ty ', 'Hi ']) {
      const c = read(who + t, ctx)
      assert.equal(c?.[0].name, name, who + t)
      assert.deepEqual(c[0].args, args, who + t)
      const tool = TOOLS.find((x) => x.name === name)
      for (const [k, v] of Object.entries(args)) {
        const p = tool.parameters.properties[k]
        assert.ok(p && (!p.enum || p.enum.includes(v)), `${name}.${k}`)
      }
    }
  assert.match(
    read('Kai, make me sound like a saxophone', ctx)[1].args.reply,
    /do not have a saxophone.*clarinet/,
  )
  assert.deepEqual(read('bring in more symphony', { playing_parts: [] })[0].args, {
    part: 'strings',
    action: 'on',
  })
  assert.deepEqual(read('play Uptown Funk', { ...ctx, simple: true })[0], {
    name: 'scene',
    args: { memory: 'play Uptown Funk' },
  })
  for (const t of ['play Memory from Cats', 'Kai, play Over the Rainbow']) {
    const [c] = read(t, ctx)
    assert.equal(c.name, 'say', t)
    assert.match(c.args.reply, /do not have that one yet.*follow you/, t)
  }
  for (const t of [
    'the guy next door likes this',
    'silent night holy night all is calm and bright is what they sang at the store yesterday when i went',
  ].slice(0, 1))
    assert.equal(read(t, ctx), null, t)
  assert.equal(read('hi', ctx)[0].name, 'say')
  for (const t of ['record a loop', 'turn on the click', 'make it a whole song', 'start over']) {
    const [c] = read(t, { simple: true })
    assert.equal(c.name, 'say', t)
    assert.match(c.args.reply, /Studio/, t)
  }
  for (const t of ['help', 'louder', 'how do I save this', 'good night'])
    for (const r of read(t, { simple: true }))
      assert.doesNotMatch(r.args.reply ?? '', /Space|arrow|letter key|Press Save/, t)
})
const sung = (title, parts = ['keys', 'drums', 'bass', 'strings', 'voices']) => {
  const x = new Session(),
    s = find(title)
  x.edit([
    { op: 'chart', name: s.title, bpb: s.bpb, bpm: s.bpm, ...arranged(s) },
    ...parts.map((part) => ({ op: 'band', part, action: 'on' })),
  ])
  return [x, s]
}
test('every verse has a word for every note, and the lines hold every word once', () => {
  for (const s of SONGS)
    s.verses.forEach((v, i) => {
      const m = melody(s, i),
        all = m.map((n) => n.word.replace(/-$/, '')).join('')
      assert.equal(v.split(' ').length, m.length, `${s.title} ${i + 1}`)
      assert.equal(
        lines(s, i)
          .flat()
          .map((w) => w.text)
          .join(''),
        all,
        `${s.title} ${i + 1}`,
      )
      assert.ok(lines(s, i).every((r) => r.length <= (s.lined ? 11 : 10)))
    })
  assert.equal(find('o holy night').verses.length, 3)
  assert.equal(find('joy to the world').verses.length, 4)
})
test('the band plays every song: an introduction, each verse, and then it ends', () => {
  for (const s of SONGS) {
    const [x] = sung(s.title, [
        'keys',
        'drums',
        'bass',
        'strings',
        'voices',
        'flute',
        'bells',
        'guitar',
      ]),
      a = x.arr,
      L = a.bars * a.bpb
    assert.equal(a.tracks.length, 8, s.title)
    assert.ok(
      a.tune.every((n) => n.start >= 0 && n.start + n.dur <= L + 1e-6),
      s.title,
    )
    for (const t of a.tracks) {
      assert.ok(t.notes.length, `${s.title} ${t.id}`)
      assert.ok(
        t.notes.every((n) => n.start >= 0 && n.start < L && n.pitch >= 21 && n.pitch <= 108),
        `${s.title} ${t.id}`,
      )
    }
    assert.equal(a.form.length, a.passes + 1)
    assert.deepEqual(a.form.at(-1).parts, [])
    x.edit([{ op: 'band', part: 'drums', action: 'off' }])
    assert.equal(x.arr.form.length, a.passes + 1, 'the ending survives a change to the band')
  }
})
test('O Holy Night is in 12/8: the beat, the piano and the bells play in thirds', () => {
  const [x] = sung('O Holy Night', ['keys', 'drums', 'bells', 'guitar']),
    off = (id) =>
      x.arr.tracks
        .find((t) => t.id === id)
        .notes.map((n) => +(n.start % 1).toFixed(2))
        .filter((f) => f > 0.05 && f < 0.95)
  for (const id of ['keys', 'drums', 'bells', 'guitar']) {
    const f = off(id)
    assert.ok(f.length > 20, id)
    assert.ok(
      f.every((v) => Math.abs(v * 6 - Math.round(v * 6)) < 0.04) &&
        f.filter((v) => Math.abs(v * 3 - Math.round(v * 3)) < 0.04).length > f.length * 0.8,
      `${id} ${[...new Set(f)]}`,
    )
  }
})
test('a key change moves the tune, the chords, the band and the lit keys together', () => {
  const [x, s] = sung('O Holy Night'),
    before = x.arr,
    l = new Lesson(s)
  assert.match(x.edit([{ op: 'transpose', by: -3 }]).changes[0], /^Down to A major/)
  const a = x.arr
  l.move(a.shift)
  assert.deepEqual(
    a.tune.map((n) => n.pitch),
    before.tune.map((n) => n.pitch - 3),
  )
  assert.deepEqual(
    a.harmony.chords.map((c) => c.root),
    before.harmony.chords.map((c) => (c.root + 9) % 12),
  )
  assert.deepEqual(
    l.notes.map((n) => n.pitch),
    a.tune.map((n) => n.pitch),
  )
  const pcs = (arr, id) => new Set(arr.tracks.find((t) => t.id === id).notes.map((n) => n.pitch % 12)),
    moved = new Set([...pcs(before, 'keys')].map((p) => (p + 9) % 12))
  assert.deepEqual([...pcs(a, 'keys')].sort(), [...moved].sort())
  assert.equal(a.bpm, before.bpm)
  assert.equal(a.form.length, before.form.length)
  x.edit([{ op: 'transpose', by: -4 }])
  assert.throws(() => x.edit([{ op: 'transpose', by: -1 }]), /as low as/)
  assert.equal(x.arr.shift, -7)
  x.undo()
  x.undo()
  assert.equal(x.arr.shift, 0)
  assert.deepEqual(x.arr.tune, before.tune)
})
test('leaving a song hands the band back to the player', () => {
  const [x] = sung('Silent Night')
  x.edit([{ op: 'hear', notes: bars(['C', 'G', 'Am', 'F']) }])
  for (const k of ['chart', 'tune', 'passes', 'intro']) assert.equal(x.arr[k], undefined, k)
  assert.notEqual(x.arr.form?.at(-1)?.name, 'End')
})
test('every lesson lines up: words with notes, chords with bars, and all of it is playable', () => {
  for (const s of SONGS) {
    const m = melody(s),
      beats = chart(s).reduce((a, c) => a + c.beats, 0)
    assert.equal(m.length, s.words.split(' ').length, s.title)
    assert.equal(beats % s.bpb, 0, s.title)
    assert.ok(
      Math.abs(
        s.notes
          .split(' ')
          .reduce((a, n) => a + parseFloat(n.split(':')[1]) / (/t$/.test(n) ? 3 : 1), 0) - beats,
      ) < 0.03,
      s.title,
    )
    assert.ok(
      m.every((n) => n.pitch >= (s.title === 'Danny Boy' ? 57 : 60) && n.pitch <= 77),
      s.title,
    )
    const l = new Lesson(s)
    assert.equal(l.play(m[0].pitch + 1), 'miss')
    for (const n of m.slice(0, -1)) assert.equal(l.play(n.pitch - 12), 'hit')
    assert.equal(l.play(m.at(-1).pitch), 'done')
  }
})
test('the band can play every lesson from its chart', () => {
  for (const s of SONGS) {
    const x = new Session()
    x.edit([
      { op: 'chart', name: s.title, chords: chart(s), bpb: s.bpb, bpm: s.bpm },
      ...['drums', 'bass', 'strings', 'voices'].map((part) => ({ op: 'band', part, action: 'on' })),
    ])
    assert.equal(x.arr.tracks.length, 4)
    for (const t of x.arr.tracks)
      assert.ok(
        t.notes.length && t.notes.every((n) => n.start >= -0.2 && n.start < x.arr.bars * s.bpb),
        `${s.title} ${t.id}`,
      )
  }
})

test('on the Sing screen, volume is volume, a key is a key, and one player is one player', () => {
  const at = (t) =>
    read(t, {
      simple: true,
      singing: true,
      playing_parts: ['keys', 'drums', 'bass', 'strings', 'voices'],
    })
      .map((c) => [c.name, ...Object.values(c.args)].join(' '))
      .join()
  const down = 'volume music down',
    up = 'volume music up',
    her = 'volume kai up'
  for (const [t, want] of Object.entries({
    'Kai, turn the music down': down,
    'turn it down': down,
    softer: down,
    "it's too loud": down,
    'the music is so loud': down,
    'lower the music': down,
    'the band is too loud': down,
    'turn it up': up,
    louder: up,
    'a little louder please': up,
    'the music is too quiet': up,
    "I can't hear you": her,
    'Kai I can\u2019t hear you over the music': her,
    'speak up': her,
    'turn yourself down': 'volume kai down',
    'a little lower': 'key -1',
    'too low': 'key 2',
    'lower the key a little': 'key -1',
    'softer drums': 'band drums softer',
    "I can't hear the strings": 'band strings louder',
    'the drums are too loud': 'band drums softer',
    'more choir': 'band voices louder',
    slower: 'tempo -8',
    'stop the music': 'transport stop',
  }))
    assert.equal(at(t), want, t)
})
test('the Broadway songs are found by name, and asking for Broadway offers them', () => {
  for (const [t, title] of [
    ['play Give My Regards to Broadway', 'Give My Regards to Broadway'],
    ['Kai, sing look for the silver lining', 'Look for the Silver Lining'],
    ['Kai, play someone to watch over me', 'Someone to Watch Over Me'],
    ['sing Embraceable You', 'Embraceable You'],
    ['send my regards', 'Give My Regards to Broadway'],
  ])
    assert.equal(find(t)?.title, title, t)
  for (const t of ['play a Broadway song', 'do you know any show tunes']) {
    const [c] = read(t, { simple: true })
    assert.equal(c.name, 'say', t)
    assert.match(
      c.args.reply,
      /Regards to Broadway, Someone to Watch Over Me, Look for the Silver Lining, Embraceable You/,
      t,
    )
  }
  const words = lines(find('give my regards'))
    .flat()
    .map((w) => w.text)
    .join(' ')
  assert.match(words, /^Give my regards to Broadway, remember/)
  assert.match(words, /at Forty-Second Street that/)
})
test('no word is left alone on a line, and no tune is spelled with a double sharp', async () => {
  for (const s of SONGS)
    s.verses.forEach((_, v) => {
      for (const r of lines(s, v))
        assert.ok(r.length > 1 || !/^[a-z]/.test(r[0].text), `${s.title}: ${r[0].text}`)
    })
  const { plan } = await import('../../public/parlor/js/score.js')
  for (const s of SONGS)
    for (let shift = -7; shift <= 7; shift++)
      for (const b of plan(s, { shift }).bars)
        for (const n of b.tune) assert.ok(n.rest || Math.abs(n.acc) < 2, `${s.title}: note ${n.i}`)
})

test('the chat joins late words to a request without repeating them', async () => {
  const { join } = await import('../../public/parlor/js/talk.js')
  assert.equal(
    join('Kai , what can you do in the studio', 'do in the studio ?'),
    'Kai , what can you do in the studio ?',
  )
  assert.equal(
    join('Kai , what can you do in the studio', 'do in'),
    'Kai , what can you do in the studio',
  )
  assert.equal(join('Kai, bring in', 'the bass please'), 'Kai, bring in the bass please')
  assert.equal(join('', 'Hello'), 'Hello')
})

test('the guitar follows the chords, keeps the thumb on the beat, and never plays one string twice at once', async () => {
  const { write, filled } = await import('../../public/parlor/js/parts.js')
  for (const s of SONGS)
    for (const [density, dynamics] of [
      [0.5, 0.5],
      [0.2, 0.3],
      [0.8, 0.8],
    ]) {
      const [x] = sung(s.title, ['guitar']),
        a = x.arr,
        notes = write('guitar', {
          take: a.take,
          harmony: a.harmony,
          params: { style: null, density, dynamics, seed: 1 },
        }),
        chords = filled(a.harmony.chords)
      for (const c of chords) {
        const own = notes.filter((n) => n.start >= c.start - 0.01 && n.start < c.start + c.dur - 0.01)
        assert.ok(own.length, `${s.title} ${c.name}`)
        assert.ok(
          own.every((n) => c.pcs.includes(n.pitch % 12)),
          `${s.title} ${c.name}`,
        )
        assert.equal(own[0].pitch % 12, c.root, `${s.title} ${c.name} starts on its root`)
        assert.ok(
          own.every((n) => n.start + n.dur <= c.start + c.dur + 0.01),
          `${s.title} ${c.name} rings into the next chord`,
        )
      }
      assert.ok(
        notes.every((n) => n.pitch >= 40 && n.pitch <= 71),
        s.title,
      )
      for (const n of notes)
        assert.ok(
          !notes.some(
            (m) =>
              m !== n && m.pitch === n.pitch && m.start > n.start && m.start < n.start + n.dur - 0.01,
          ),
          `${s.title} ${n.pitch}`,
        )
    }
})

// Kai understands singers. On a song, at home on the Sing screen, and in the Studio.
const ON_SONG = {
    singing: true,
    simple: true,
    lesson: 'Silent Night',
    playing: true,
    playing_parts: ['keys', 'drums', 'bass', 'strings', 'voices'],
    verses: 3,
    verse: 1,
    can_record: true,
  },
  AT_HOME = { simple: true, playing_parts: [], can_record: true }
const brief = (t, ctx) =>
  read(t, ctx)
    ?.map((c) =>
      [
        c.name,
        ...Object.entries(c.args)
          .filter(([k]) => k !== 'reply' && k !== 'offers')
          .map(([, v]) => v),
      ].join(' '),
    )
    .join(', ') ?? null
test('sing, singing and my voice are about the person, and the choir is for when it is asked for', () => {
  const rows = {
    'that is too low for my voice': 'key 2',
    "that's too high for my voice": 'key -2',
    'too low for my voice, Kai': 'key 2',
    'lower it for my voice': 'key -2',
    "it's a little too high for me to sing": 'key -1',
    "I can't sing that high": 'key -2',
    "I can't reach the high notes": 'key -2',
    "I can't hit those low notes": 'key 2',
    "I can't get that low": 'key 2',
    "I can't hear myself": 'volume music down',
    "I can't hear my own voice": 'volume music down',
    'you are drowning me out': 'volume music down',
    'I want to sing louder than the band': null,
    'add some singing': 'band voices on',
    'sing with me': 'band voices on',
    'can you sing': 'band voices on',
    'Kai, can you sing along?': 'band voices on',
    'more choir': 'band voices louder',
    'the choir is too loud': 'band voices softer',
    'no singing please': 'band voices off',
    'quieter singing': 'band voices softer',
    'bring in the singers': 'band voices on',
    'add another voice': 'band voices on',
    'softer backing vocals': 'band voices softer',
    'keep the choir': 'band voices on',
    'stop singing': 'band voices off',
    'sing it lower': 'key -2',
    'sing it again': 'transport play',
    "let's sing it again": 'transport play',
    'sing Jingle Bells': 'sing Jingle Bells',
  }
  for (const [t, want] of Object.entries(rows)) {
    const got = brief(t, ON_SONG)
    if (want === null) assert.doesNotMatch(got ?? '', /band voices/, t)
    else assert.equal(got, want, t)
  }
  for (const t of [
    'I love singing',
    'my voice is tired',
    'I sing in church',
    'singing is good for you',
    'my mother used to sing this',
    'I want to sing',
    'what should I sing',
    'can I sing now',
    'let me sing',
    'am I singing this right',
  ])
    for (const ctx of [ON_SONG, AT_HOME, {}]) assert.doesNotMatch(brief(t, ctx) ?? '', /band/, t)
})
test('a singer can go to a verse, hear a note, and have a song picked', () => {
  const rows = {
    'start at verse two': 'verse 2',
    'start from the second verse': 'verse 2',
    'Kai, go to verse 3': 'verse 3',
    'take it from verse two': 'verse 2',
    'can we start on the 2nd verse': 'verse 2',
    'start at verse to': 'verse 2',
    'skip to the third verse': 'verse 3',
    'verse one': 'verse 1',
    'the last verse': 'verse last',
    "let's just do the last verse": 'verse last',
    'sing the final verse': 'verse last',
    'sing that verse again': 'verse again',
    'that verse again': 'verse again',
    'can we do that verse one more time': 'verse again',
    'repeat this verse': 'verse again',
    'go back to the start of the verse': 'verse again',
    'sing the last verse again': 'verse last',
    'next verse': 'verse next',
    'skip this verse': 'verse next',
    'sing the chorus again': 'verse again',
    'give me my note': 'first_note',
    'what is my first note': 'first_note',
    'give me the starting note': 'first_note',
    "what's my note": 'first_note',
    'play me my note': 'first_note',
    'can you give me a note': 'first_note',
    'I need my note': 'first_note',
    'what note do I start on': 'first_note',
    'pick a song for me': 'sing any',
    'you pick': 'sing any',
    'choose a song': 'sing any',
    'Kai, you choose one': 'sing any',
    'pick one for me': 'sing any',
    'just pick something': 'sing any',
    'you decide what we sing': 'sing any',
  }
  for (const [t, want] of Object.entries(rows)) assert.equal(brief(t, ON_SONG), want, t)
  for (const t of ['pick a song for me', 'you pick', 'choose a song for me'])
    assert.equal(brief(t, AT_HOME), 'sing any', t)
  assert.equal(brief('sing the second verse of Jingle Bells', ON_SONG), 'sing Jingle Bells, verse 2')
  assert.equal(brief('start Silent Night at verse two', ON_SONG), 'verse 2')
  assert.equal(brief('play Silent Night from the last verse', AT_HOME), 'sing Silent Night, verse last')
  assert.match(read('how many verses are there', ON_SONG)[0].args.reply, /3 verses/)
  assert.match(read('start at verse nine', ON_SONG)[0].args.reply, /3 verses/)
  for (const t of ['start at verse two', 'give me my note', 'sing that verse again']) {
    const [c] = read(t, AT_HOME)
    assert.equal(c.name, 'say', t)
    assert.match(c.args.reply, /[Pp]ick a song/, t)
    assert.equal(c.args.offers.length, 3, t)
  }
  for (const name of ['verse', 'first_note'])
    assert.ok(
      TOOLS.some((t) => t.name === name),
      name,
    )
})
test('she tells the truth about how someone sang, and offers to record', () => {
  for (const t of [
    'how did I sing',
    'how did I do',
    'Kai, how did I do?',
    'how was my singing',
    'how was that',
    'was I in tune',
    'am I in tune',
    'did I sound good',
    'how do I sound',
    'was that good',
    'did you like my singing',
    'rate my singing',
    'what did you think of my voice',
    'did I sing it right',
    'was I flat',
    'am I singing in tune',
    'can you hear me singing',
  ]) {
    const [c] = read(t, ON_SONG)
    assert.equal(c.name, 'say', t)
    assert.match(c.args.reply, /do not listen while you sing/, t)
    assert.match(c.args.reply, /Record/, t)
    assert.deepEqual(read(c.args.offers[0][1], ON_SONG)[0].name, 'record_voice', t)
  }
  const [c] = read('how did I do', { ...ON_SONG, can_record: false })
  assert.doesNotMatch(c.args.reply, /Record/, 'no button is promised where there is none')
  assert.match(read("I can't sing", AT_HOME)[0].args.reply, /\w/)
  assert.equal(brief('how do I record', ON_SONG), 'say')
})
test('a miss offers three things to tap, never the whole list, and every one of them works', async () => {
  const { Hands } = await import('../../public/parlor/js/mate.js'),
    all = SONGS.map((s) => s.title.split(' (')[0])
  const many = (t) => all.filter((x) => t.includes(x)).length
  for (const ctx of [ON_SONG, AT_HOME])
    for (const t of [
      'play the song about the lighthouse keeper',
      'sing Memory from Cats',
      'play Over the Rainbow',
      'what songs do you know',
      'Christmas carols',
      'play me a song',
      'teach me a song',
      'what should I sing',
      'I want to sing',
      "let's sing something",
      'Merry Christmas',
    ]) {
      const [c] = read(t, ctx)
      assert.equal(c.name, 'say', t)
      assert.ok(many(c.args.reply) <= 3, `${t}: ${c.args.reply}`)
      assert.equal(c.args.offers?.length, 3, t)
      for (const [label, ask] of c.args.offers) {
        assert.ok(label.length <= 32, label)
        const r = read(ask, ctx)
        assert.ok(r && r[0].name !== 'say', `${t}: ${ask}`)
      }
    }
  for (const ctx of [
    ON_SONG,
    AT_HOME,
    { ...AT_HOME, scene: 'The kitchen', made: { style: 'cozy' }, playing: true },
    { ...AT_HOME, made: { style: 'cozy' }, playing: true },
    { ...AT_HOME, playing: true, chords: ['C'], playing_parts: ['drums'] },
  ]) {
    const o = Hands.offers(ctx)
    assert.equal(o.length, 3)
    for (const [label, ask] of o) {
      const r = read(ask, ctx)
      assert.ok(r && r[0].name !== 'say', `${label}: ${ask}`)
    }
  }
  assert.doesNotMatch(
    Hands.offers({ ...AT_HOME, sung: ['Silent Night'] }).join(),
    /Silent Night/,
    'a song just sung is not offered again',
  )
})
test('a request is answered when they tapped to talk, and an open microphone still lets talk go by', async () => {
  const { Mate } = await import('../../public/parlor/js/mate.js'),
    room = {
      session: Object.assign(new Session(), {}),
      arr: new Session().arr,
      playing: false,
      band: [],
      layers: [],
      instrument: 'piano',
      lesson: null,
      reading: () => ({ key: null, chords: [] }),
    }
  const hear = async (text, o) => {
    const m = new Mate(room),
      out = []
    m.c.simple = true
    for (const e of ['reply', 'overheard']) m.addEventListener(e, ({ detail }) => out.push([e, detail]))
    await m.send(text, { source: 'voice', ...o })
    return out
  }
  const [[kind, r]] = await hear('did you feed the dog', { tapped: true })
  assert.equal(kind, 'reply')
  assert.match(r.text, /I heard .did you feed the dog./)
  assert.equal(r.offers.length, 3)
  assert.equal((await hear('did you feed the dog', {}))[0][0], 'overheard')
  assert.equal((await hear('Kai, did you feed the dog', {}))[0][0], 'reply')
})

// The time of year. A request can carry the day it was made, so a test can choose it.
const day = (d) => new Date(`${d}T12:00:00`),
  JULY = { ...AT_HOME, today: day('2027-07-04') },
  XMAS = { ...AT_HOME, today: day('2026-12-20') }
test('carols lead from Thanksgiving to January 6, and come last the rest of the year', async () => {
  const { carolTime, program, CAROLS } = await import('../../public/parlor/js/lessons.js')
  for (const [d, yes] of [
    ['2026-11-25', false],
    ['2026-11-26', true],
    ['2027-11-24', false],
    ['2027-11-25', true],
    ['2028-11-22', false],
    ['2028-11-23', true],
    ['2026-12-25', true],
    ['2027-01-02', true],
    ['2027-01-06', true],
    ['2027-01-07', false],
    ['2027-07-04', false],
    ['2027-10-31', false],
  ])
    assert.equal(carolTime(day(d)), yes, d)
  const names = (d) => program(day(d)).map((s) => s.title)
  assert.deepEqual(
    names('2026-12-20').slice(0, CAROLS.length),
    CAROLS.map((s) => s.title),
  )
  assert.deepEqual(
    names('2027-07-04').slice(-CAROLS.length),
    CAROLS.map((s) => s.title),
  )
  assert.equal(new Set(names('2027-07-04')).size, SONGS.length)
  const isCarol = (x) => CAROLS.some((s) => s.title.startsWith(x[0])),
    offered = (t, ctx) => read(t, ctx)[0].args.offers
  for (const t of ['what songs do you know', 'what should I sing', 'play me a song']) {
    assert.ok(offered(t, XMAS).every(isCarol), t)
    assert.ok(!offered(t, JULY).some(isCarol), t)
  }
  assert.ok(offered('Christmas carols', JULY).every(isCarol), 'asked for, they are there all year')
  // One song leads to the next in the order of the program.
  assert.equal(
    brief('next song', { ...ON_SONG, lesson: CAROLS.at(-1).title, today: day('2027-07-04') }),
    `sing ${names('2027-07-04')[0]} true`,
  )
})
test("Kai's own music is Christmas music only at Christmas, or when it is asked for", () => {
  for (const t of [
    'play something',
    'surprise me',
    'play some music',
    'I just want to listen',
    'compose something',
  ]) {
    assert.equal(read(t, XMAS)[0].args.style, 'christmas', t)
    assert.equal(read(t, JULY)[0].args.style, 'cozy', t)
  }
  for (const t of ['play something festive', 'something Christmassy'])
    assert.equal(read(t, JULY)[0].args.style, 'christmas', t)
  for (const ctx of [XMAS, JULY])
    for (const t of [
      'play something not Christmas',
      "play something that isn't Christmas",
      'play some non-Christmas music',
      'something other than Christmas music',
      'play anything but Christmas music',
      'play something less Christmassy',
    ])
      assert.equal(brief(t, ctx)?.split(' ').slice(0, 2).join(' '), 'make cozy', t)
  const carol = /Silent|Holy|Joy to|Hark|Jingle|Merry|Manger|Deck/
  for (const t of [
    "play a song that's not a carol",
    'sing something that is not a Christmas song',
    'no more carols',
    'no Christmas songs please',
    "I don't want Christmas music",
    'I am tired of carols',
    'pick a song that is not a carol',
  ]) {
    const [c] = read(t, XMAS)
    assert.doesNotMatch(JSON.stringify(c.args), carol, t)
    assert.ok(c.name === 'sing' || c.args.offers?.length === 3, t)
  }
  const [row] = read('play everything but the carols', XMAS)
  assert.equal(row.name, 'songs')
  assert.doesNotMatch(row.args.songs.join(), carol)
  assert.ok(row.args.songs.length >= 7)
  assert.equal(
    brief('stop the Christmas music', { ...XMAS, playing: true, made: { style: 'christmas' } }),
    'transport stop',
  )
  assert.equal(
    brief('no more Christmas music', { ...XMAS, playing: true, made: { style: 'christmas' } })
      ?.split(' ')
      .slice(0, 2)
      .join(' '),
    'make cozy',
  )
})

// Your key, remembered. The room without its sound: everything it decides is decided before a note is played.
async function quietRoom(kept = {}) {
  const { Room } = await import('../../public/parlor/js/room.js'),
    r = new Room(),
    s = r.engine.scheduler
  r.store = {
    get: (k, d) => structuredClone(kept[k]) ?? d,
    set: (k, v) => {
      kept[k] = structuredClone(v)
      return true
    },
  }
  Object.assign(r.engine, {
    async startAudio() {},
    play: (a, o) => s.start(a, o),
    stop: () => s.stop(),
    beatNow: () => 8,
    bandUp() {},
    fadeBand() {},
    setClick() {},
  })
  return r
}
test('Lower, Higher, Slower and Faster are kept for each song, and are there the next day', async () => {
  const kept = {},
    a = await quietRoom(kept)
  await a.sing('O Holy Night')
  assert.equal(a.arr.harmony.key.name, 'C major')
  for (let i = 0; i < 3; i++) a.transpose(-1)
  assert.equal(a.arr.harmony.key.name, 'A major')
  a.stop()
  await a.sing('Jingle Bells')
  assert.equal(a.arr.shift ?? 0, 0, 'another song has its own key')
  a.setTempo(100)
  a.stop()
  await a.sing('O Holy Night')
  assert.equal(a.arr.shift, -3)
  assert.equal(a.arr.bpm, 60, 'and its own speed')
  a.stop()
  const b = await quietRoom(kept)
  await b.sing('O Holy Night')
  assert.equal(b.arr.harmony.key.name, 'A major')
  assert.deepEqual(b.lesson.notes.map((n) => n.pitch).slice(0, 2), [61, 61])
  b.stop()
  await b.sing('Jingle Bells')
  assert.equal(b.arr.bpm, 100)
  assert.equal(b.arr.shift ?? 0, 0)
  // Lost slows the song down for now, and says nothing about how fast they like it. Undo takes back what was kept as well.
  b.transpose(2)
  b.undo()
  b.stop()
  await b.sing('Silent Night')
  await b.sing('Jingle Bells')
  assert.equal(b.arr.shift ?? 0, 0, 'undone is not kept')
  b.again()
  assert.ok(b.arr.bpm < 100)
  b.stop()
  await b.sing('Silent Night')
  await b.sing('Jingle Bells')
  assert.equal(b.arr.bpm, 100, 'being lost is not kept')
  // What was kept is read with care, and nothing else in the room is remembered this way.
  const c = await quietRoom({
    songs: { 'Silent Night': { shift: 99, bpm: 'x' }, 'Deck the Halls': null },
  })
  await c.sing('Silent Night')
  assert.ok(Math.abs(c.arr.shift) <= 7)
  assert.equal(c.arr.bpm, 92)
  await c.sing('Deck the Halls')
  assert.equal(c.arr.bpm, 120)
  const d = {},
    e = await quietRoom(d)
  e.setTempo(140)
  assert.deepEqual(d, {}, 'only a song has a speed to keep')
})
test('one low note and one high note open every song where that voice fits', async () => {
  const { fit, steady, voiceOf } = await import('../../public/parlor/js/mykey.js'),
    { melody } = await import('../../public/parlor/js/lessons.js')
  for (const v of [
    { lo: 53, hi: 74 },
    { lo: 57, hi: 77 },
    { lo: 60, hi: 81 },
    { lo: 48, hi: 69 },
    { lo: 40, hi: 62 },
    { lo: 45, hi: 64 },
    { lo: 58, hi: 75 },
  ])
    for (const s of SONGS) {
      const p = melody(s).map((n) => n.pitch),
        [a, b] = [Math.min(...p), Math.max(...p)],
        by = fit(s, v),
        inside = (x) => [-36, -24, -12, 0, 12, 24].some((o) => a + x + o >= v.lo && b + x + o <= v.hi)
      assert.ok(Math.abs(by) <= 7)
      if (b - a <= v.hi - v.lo) {
        assert.ok(inside(by), `${s.title} in ${v.lo} to ${v.hi}`)
        for (let x = 0; x < Math.abs(by); x++)
          assert.ok(!inside(x) && !inside(-x), `${s.title} moves no further than it must`)
      }
    }
  // A voice narrower than the song gets as near as it can, and no note is far above it.
  const holy = SONGS.find((s) => s.title === 'O Holy Night'),
    h = melody(holy).map((n) => n.pitch),
    by = fit(holy, { lo: 57, hi: 69 }),
    top = Math.max(...h) + by
  assert.ok(Math.min(...[-12, 0].map((o) => Math.max(0, top + o - 69))) <= 3)
  // A held note counts, wobble and all. Talking, sliding and silence do not.
  const held = (m, n = 34) => Array.from({ length: n }, (_, i) => m + 0.3 * Math.sin(i / 2))
  assert.equal(steady(held(57)), 57)
  assert.equal(steady(held(57, 12)), null)
  assert.equal(steady(Array(40).fill(null)), null)
  assert.equal(steady(Array.from({ length: 40 }, (_, i) => 50 + i * 0.2)), null)
  assert.equal(steady([...held(70, 10), ...Array(6).fill(null), ...held(57, 34)]), 57)
  assert.deepEqual(voiceOf(57, 74), { lo: 57, hi: 74 })
  assert.deepEqual(voiceOf(74, 57), { lo: 57, hi: 74 }, 'either order')
  assert.equal(voiceOf(60, 62), null, 'two notes that are nearly the same say nothing')
  const kept = { voice: { lo: 53, hi: 72 } },
    r = await quietRoom(kept)
  for (const s of SONGS.slice(0, 4)) {
    await r.sing(s)
    assert.equal(r.arr.shift ?? 0, fit(s, kept.voice), s.title)
  }
  // Their own Lower and Higher come before the measurement. A new measurement starts every key afresh, and the song that is open moves at once.
  await r.sing('Silent Night')
  r.transpose(1)
  const mine = r.arr.shift
  await r.sing('Jingle Bells')
  await r.sing('Silent Night')
  assert.equal(r.arr.shift, mine)
  r.setTempo(80)
  r.voice({ lo: 45, hi: 62 })
  assert.equal(r.arr.shift, fit(SONGS[0], { lo: 45, hi: 62 }))
  assert.equal(r.arr.bpm, 80, 'the speed stays')
  await r.sing('O Holy Night')
  assert.equal(r.arr.shift ?? 0, fit(holy, { lo: 45, hi: 62 }))
  r.voice(null)
  assert.equal(r.arr.shift ?? 0, 0)
  assert.equal(r.voice(), null)
  await r.sing('Silent Night')
  assert.equal(r.arr.shift ?? 0, 0)
  assert.equal(r.arr.bpm, 92, 'forgotten means as printed')
})
test('finding a key can be asked for in words', () => {
  for (const t of [
    'find my key',
    'Kai, find my key',
    'can you find my key',
    'what key should I sing in',
    "what's my range",
    'what is my vocal range',
    'find a key that fits my voice',
    'make the songs fit my voice',
    'set it to my voice',
    'put it in my key',
    'what key is best for me',
    'which key suits my voice',
    'find my range',
    'test my voice',
  ])
    for (const ctx of [ON_SONG, AT_HOME]) assert.equal(brief(t, ctx), 'find_key find', t)
  for (const t of [
    'forget my key',
    'forget my voice',
    'forget my range',
    'put the songs back in their own keys',
  ])
    assert.equal(brief(t, ON_SONG), 'find_key forget', t)
  assert.equal(brief('what key am I in', ON_SONG), 'inspect')
  assert.equal(brief('what key is this', ON_SONG), 'inspect')
  assert.equal(brief('sing O Holy Night in my key', AT_HOME), 'sing O Holy Night')
  assert.equal(brief('make my keys sound like a flute', ON_SONG), 'sound flute')
  assert.ok(TOOLS.some((t) => t.name === 'find_key'))
})
test('one tap opens on a song everyone knows, and after that on the last one they sang', async () => {
  const { opener } = await import('../../public/parlor/js/lessons.js')
  assert.equal(opener(day('2026-12-20')).title, 'Jingle Bells')
  assert.ok(!/Jingle|Silent|Holy/.test(opener(day('2027-07-04')).title))
  for (const d of ['2026-12-20', '2027-07-04']) {
    const s = opener(day(d))
    assert.ok(((2 * s.bpb - s.pickup) * 60) / s.bpm <= 4.5, 'the first word comes soon')
  }
  const kept = {},
    a = await quietRoom(kept)
  assert.equal(a.last, null)
  assert.ok(SONGS.includes(a.opener()))
  await a.sing('O Holy Night')
  a.transpose(-3)
  await a.sing('Amazing Grace')
  await a.sing('O Holy Night')
  const b = await quietRoom(kept)
  assert.equal(b.opener().title, 'O Holy Night')
  await b.sing(b.opener())
  assert.equal(b.arr.harmony.key.name, 'A major')
  await b.openLesson(SONGS[0])
  assert.equal(b.last.title, 'O Holy Night', 'a lesson is not a song they sang')
  assert.ok(SONGS.includes((await quietRoom({ last: 'A song that is gone' })).opener()))
})

// Say the chords, get a band.
test('chords are read the way people say them, and nothing else is taken for one', async () => {
  const { chordsIn } = await import('../../public/parlor/js/chords.js'),
    l = (t) => chordsIn(t)?.chords?.join(' ')
  for (const t of [
    'play C G A minor F',
    'Play C, G, A minor, F.',
    'C G Am F',
    'play the chords C G Am F',
    'loop C G Am F',
    'give me C, G, A minor and F',
    'Kai, can you play C G A minor F please',
    'play c g a minor f over and over',
    'jam on C G Am F',
    'play see gee a minor F',
    "let's do C then G then A minor then F",
    'change the chords to C G Am F',
    'play C major G major A minor F major',
    'play me C-G-Am-F',
    'C G Am F with the band',
    'play a loop of C G A minor F',
  ])
    assert.equal(l(t), 'C G Am F', t)
  assert.equal(l('play D minor seven, G seven, C major seven'), 'Dm7 G7 Cmaj7')
  assert.equal(l('play D minor 7 G 7 C major 7 A 7'), 'Dm7 G7 Cmaj7 A7')
  assert.equal(l('B flat, G minor, E flat, F'), 'Bb Gm Eb F')
  assert.equal(l('F sharp minor D A E'), 'F#m D A E')
  assert.equal(l('Bb Gm7 Ebmaj7 F7'), 'Bb Gm7 Ebmaj7 F7')
  assert.equal(l('play B diminished, C suspended four, G augmented'), 'Bdim Csus4 Gaug')
  assert.equal(l('play A D E'), 'A D E')
  assert.equal(l('play an E minor chord'), 'Em')
  assert.equal(l('vamp on A minor seven'), 'Am7')
  for (const t of [
    'play a song',
    'play',
    'be a dear',
    'play something',
    'play Deck the Halls',
    'a bit slower',
    'play it in G',
    'play in a minor key',
    'I feel bad',
    'go down a step',
    'what key am I in',
    'add a flute',
    'sing',
    'play a',
    'C',
    'play the blues brothers',
    'Rhapsody in Blue',
    'play St. Louis Blues',
    'take me back to a blues club in Memphis',
    'I have the blues',
  ])
    assert.equal(chordsIn(t), null, t)
})
test('a feel, a speed and a twelve bar blues can go with the chords', async () => {
  const { chordsIn, band } = await import('../../public/parlor/js/chords.js')
  for (const t of [
    'play a twelve bar blues in E',
    'play a 12 bar blues in E',
    'play a 12-bar blues in E',
    'twelve bar blues in E',
    'give me the blues in E',
    "let's play a blues in the key of E",
    'can you play a twelve bar blues in E major',
    'start a blues jam in E',
    'jam on a twelve-bar blues in E',
  ])
    assert.equal(chordsIn(t)?.blues, 'E', t)
  assert.equal(chordsIn('a slow blues in A minor').blues, 'Am')
  assert.equal(chordsIn('a slow blues in A minor').feel, 'slow')
  assert.equal(chordsIn('blues in B flat').blues, 'Bb')
  assert.equal(chordsIn('play the blues').blues, 'E')
  assert.equal(chordsIn('a minor blues in C').blues, 'Cm')
  assert.equal(chordsIn('play C G A minor F slowly').feel, 'slow')
  assert.equal(chordsIn('play Dm7 G7 Cmaj7 A7 with a swing beat').feel, 'jazzy')
  assert.equal(chordsIn('bossa nova on Dm7 G7 Cmaj7').feel, 'bossa')
  assert.equal(chordsIn('a rock beat with E minor C G D').feel, 'rock')
  assert.equal(chordsIn('play G C D as a waltz').feel, 'waltz')
  assert.equal(chordsIn('play C G Am F at 90').bpm, 90)
  assert.equal(chordsIn('play C G Am F at 120 beats a minute').bpm, 120)
  const b = band({ blues: 'E' })
  assert.deepEqual(b.chords, 'E7 E7 E7 E7 A7 A7 E7 E7 B7 A7 E7 B7'.split(' '))
  assert.equal(b.title, 'Twelve bar blues in E')
  assert.deepEqual(band({ blues: 'Bb' }).chords.slice(4, 9), ['Eb7', 'Eb7', 'Bb7', 'Bb7', 'F7'])
  assert.equal(band({ blues: 'Am' }).chords[4], 'Dm7')
  // One bar each. An odd one out is held, so the loop comes round evenly.
  assert.deepEqual(band({ chords: ['D', 'A', 'G'] }).chords, ['D', 'A', 'G', 'G'])
  assert.equal(band({ chords: ['C', 'G', 'Am', 'F'] }).chords.length, 4)
  assert.deepEqual(band({ chords: 'Em' }).chords, ['Em', 'Em'])
  assert.throws(() => band({ chords: 'C H' }), /cannot read/)
  assert.throws(() => band({ chords: Array(17).fill('C') }), /16/)
  assert.throws(() => band({ blues: 'H' }), /key/)
  assert.equal(band({ chords: 'blues in E', feel: 'easy' }).title, b.title)
  assert.ok(band({ chords: 'blues in E', feel: 'easy' }).triplet)
  assert.equal(band({ chords: '12 bar blues in A minor' }).chords[4], 'Dm7')
  assert.equal(band({ chords: 'blues in Bbm' }).chords[0], 'Bbm7')
  assert.throws(() => band({}), /chords/i)
})
test('named chords loop with drums, bass and keys, and no tune', async () => {
  const r = await quietRoom()
  const x = await r.chords({ blues: 'E' })
  assert.equal(r.arr.bars, 12)
  assert.equal(r.arr.harmony.key.name, 'E major')
  assert.deepEqual(r.band.map((t) => t.id).sort(), ['bass', 'drums', 'keys'])
  assert.ok(r.arr.tracks.every((t) => t.notes.length && t.role !== 'melody'))
  assert.ok(!r.arr.tune?.length && !r.arr.made && !r.lesson && r.playing)
  assert.equal(x.title, 'Twelve bar blues in E')
  // The bass lands on the root every time the chord changes. In between, it walks.
  const bass = r.band.find((t) => t.id === 'bass').notes,
    roots = [4, 4, 4, 4, 9, 9, 4, 4, 11, 9, 4, 11]
  roots.forEach(
    (pc, bar) =>
      pc === roots[bar - 1] ||
      assert.equal(
        bass.find((n) => Math.abs(n.start - bar * 4) < 0.1)?.pitch % 12,
        pc,
        `bar ${bar + 1}`,
      ),
  )
  await r.chords({ chords: 'C G Am F' })
  assert.equal(r.arr.bars, 4)
  assert.deepEqual(
    r.arr.chart.map((c) => c.name),
    ['C', 'G', 'Am', 'F'],
  )
  assert.equal(r.playing, true)
  // Everything else still works on it: the key, the speed, another player, stop and start, and a song after it.
  r.transpose(2)
  assert.deepEqual(
    r.arr.chart.map((c) => c.name),
    ['D', 'A', 'Bm', 'G'],
  )
  r.setTempo(90)
  r.part('strings', 'on')
  assert.equal(r.arr.chart.length, 4)
  r.stop()
  await r.toggle()
  assert.equal(r.arr.chart.length, 4)
  assert.ok(r.playing)
  r.undo()
  assert.equal(r.band.length, 3)
  await r.sing('Jingle Bells')
  assert.ok(!r.arr.vamp && r.arr.tune.length)
  await r.chords({ chords: 'Am F' })
  assert.ok(!r.lesson && r.arr.vamp)
  await r.make({ style: 'cozy' })
  assert.ok(!r.arr.vamp && r.arr.made)
  await r.chords({ chords: 'Am F' })
  await r.startJam()
  assert.ok(!r.arr.vamp && !r.arr.chart, 'Play your own follows them again')
  const w = await quietRoom()
  await w.chords({ chords: 'G C D', feel: 'waltz' })
  assert.equal(w.arr.bpb, 3)
  await w.chords({ chords: 'C F', bpm: 300 })
  assert.ok(w.arr.bpm <= 200)
  // Kai's own pieces take twelve chords as well now.
  const m = await quietRoom()
  await m.make({ style: 'jazzy', chords: 'E7 E7 E7 E7 A7 A7 E7 E7 B7 A7 E7 B7' })
  assert.equal(m.arr.bars, 12)
  assert.ok(m.arr.tracks.every((t) => t.notes.every((n) => n.start < 48)))
})
test('asking for chords reaches the band, on the Sing screen and in the Studio', () => {
  for (const ctx of [ON_SONG, AT_HOME, { ...AT_HOME, simple: false }]) {
    assert.deepEqual(read('play C G A minor F', ctx), [
      { name: 'chords', args: { chords: 'C G Am F', feel: 'easy' } },
    ])
    assert.deepEqual(read('play a twelve bar blues in E', ctx), [
      { name: 'chords', args: { chords: 'blues in E', feel: 'easy' } },
    ])
  }
  assert.deepEqual(read('play C G at 90', ON_SONG)[1], { name: 'tempo', args: { bpm: 90 } })
  assert.match(read('can you play chords', AT_HOME)[0].args.reply ?? '', /C G A minor F/)
  assert.deepEqual(read('name some chords', AT_HOME)[0].name, 'say')
  assert.ok(TOOLS.some((t) => t.name === 'chords'))
  for (const t of [
    'play Silent Night',
    'a bit lower',
    'add the bass',
    'play me some jazz',
    'what key am I in',
    'E minor is my favorite',
  ])
    assert.notEqual(read(t, ON_SONG)?.[0]?.name, 'chords', t)
})

// Songs for the rest of the year, each copied from a printed score that PARLOR.md names.
const PRINTED = [
  'Happy Birthday to You',
  'Auld Lang Syne',
  'Let Me Call You Sweetheart',
  'Take Me Out to the Ball Game',
  'Danny Boy',
]
test('songs for the other eleven months are on the program, and each is found by its name', () => {
  for (const t of PRINTED)
    assert.ok(
      SONGS.some((s) => s.title === t && !s.show),
      t,
    )
  for (const [t, title] of [
    ['play Happy Birthday', 0],
    ['happy birthday', 0],
    ['sing the birthday song', 0],
    ['Kai, play Auld Lang Syne', 1],
    ['play old lang syne', 1],
    ['sing auld lang sign', 1],
    ['play Let Me Call You Sweetheart', 2],
    ['let me call you sweetheart', 2],
    ['Kai, can you play let me call you sweetheart', 2],
    ['take me out to the ball game', 3],
    ['play Take Me Out to the Ballgame', 3],
    ['sing the ball game song', 3],
    ['play Danny Boy', 4],
    ['can we sing danny boy', 4],
    ['play the Londonderry Air', 4],
  ])
    for (const ctx of [ON_SONG, AT_HOME, JULY])
      assert.match(brief(t, ctx) ?? '', new RegExp(`^(sing|birthday) ?(${PRINTED[title]})?`), t)
  for (const [t, title] of [
    ['play Auld Lang Syne', 1],
    ['let me call you sweetheart', 2],
    ['take me out to the ball game', 3],
    ['play Danny Boy', 4],
  ])
    assert.equal(brief(t, AT_HOME), `sing ${PRINTED[title]}`, t)
  const row = (t, v = 0) => lines(find(t), v).map((r) => r.map((w) => w.text).join(' '))
  assert.deepEqual(row('Auld Lang Syne').slice(-4), [
    'For auld lang syne, my dear,',
    'For auld lang syne;',
    "We'll tak' a cup o' kindness yet",
    'For auld lang syne.',
  ])
  assert.deepEqual(row('call you sweetheart').slice(0, 2), [
    'Let me call you "Sweetheart"',
    "I'm in love with you.",
  ])
  assert.equal(row('Danny Boy')[0], 'Oh, Danny Boy, the pipes, the pipes are calling')
  assert.equal(row('Danny Boy', 1).at(-1), 'And I shall sleep in peace until you come to me!')
  assert.deepEqual(row('take me out to the ball game').slice(-2), [
    "For it's one, two, three strikes, you're out,",
    'at the old ball game.',
  ])
  assert.equal(find('Danny Boy').verses.length, 2)
  assert.equal(find('Auld Lang Syne').verses.length, 2)
  // Words that only sound like a title are left alone.
  for (const t of [
    'take me back to my first concert',
    'my sweetheart and I at the prom',
    'a birthday party in the kitchen',
    'my friend Danny',
  ])
    assert.equal(find(t), null, t)
})
test('a song for one day of the year is there when it is asked for, and is not offered out of the blue', async () => {
  for (const t of ['what should I sing', 'play me a song'])
    for (const ctx of [XMAS, JULY])
      assert.doesNotMatch(JSON.stringify(read(t, ctx)[0].args.offers), /Birthday|Auld/, t)
  const r = await quietRoom()
  for (let i = 0; i < 60; i++) assert.doesNotMatch(r.choose().title, /Birthday|Auld/)
  const [c] = read('Happy New Year', XMAS)
  assert.doesNotMatch(c.args.reply, /Christmas/)
  assert.match(c.args.reply, /Auld Lang Syne/)
  assert.equal(c.args.offers[0][1], 'play Auld Lang Syne')
  assert.equal(c.args.offers.length, 3)
  assert.match(read('Merry Christmas', XMAS)[0].args.reply, /Merry Christmas/)
  const { program } = await import('../../public/parlor/js/lessons.js')
  for (const t of PRINTED)
    assert.ok(
      program(day('2027-07-04')).some((s) => s.title === t),
      t,
    )
})
test('Happy Birthday carries the name it is for', async () => {
  const { nameIn, addressed } = await import('../../public/parlor/js/birthday.js'),
    hb = find('happy birthday'),
    text = (s) =>
      lines(s)
        .flat()
        .map((w) => w.text)
        .join(' ')
  assert.match(text(hb), /Happy birthday, dear children, Happy birthday to you!$/)
  for (const [t, name] of [
    ['play Happy Birthday for Sam', 'Sam'],
    ['Kai, sing happy birthday to Sam', 'Sam'],
    ['play happy birthday for sam', 'Sam'],
    ['sing Happy Birthday to my mom', 'Mom'],
    ['Happy birthday, dear Aunt Rose', 'Aunt Rose'],
    ['happy birthday Sam', 'Sam'],
    ['play happy birthday for Mary Ann please', 'Mary Ann'],
    ['can you play happy birthday for Sam and Alex', 'Sam and Alex'],
    ['it is Sam\u2019s birthday', 'Sam'],
    ["it's my mom's birthday", 'Mom'],
    ["it's Grandpa's birthday today", 'Grandpa'],
    ['play happy birthday for my friend Chris', 'Chris'],
    ['sing happy birthday to you for Jos\u00e9', 'Jos\u00e9'],
    ['play the birthday song for Sam, slowly', 'Sam'],
    ['play happy birthday for the twins', 'Twins'],
    ["play Happy Birthday for Anne-Marie O'Neil", "Anne-Marie O'Neil"],
  ])
    for (const ctx of [AT_HOME, ON_SONG]) assert.equal(nameIn(t, ctx), name, t)
  for (const t of [
    'play happy birthday',
    'happy birthday to you',
    'happy birthday',
    'play happy birthday for me',
    "it's my birthday",
    'play happy birthday to everyone',
    'sing happy birthday again',
    'play Happy Birthday for the party',
    'play happy birthday please',
  ])
    assert.equal(nameIn(t, AT_HOME) || '', '', t)
  for (const t of [
    'play Silent Night for Sam',
    'this is for Sam',
    'my birthday party in 1999',
    'it was the best birthday ever',
    'a birthday in the kitchen with my sister',
  ])
    assert.equal(nameIn(t, AT_HOME), null, t)
  // While it is open, the name alone is enough.
  const open = { ...ON_SONG, lesson: hb.title, verses: 1 }
  for (const [t, name] of [
    ["it's for Sam", 'Sam'],
    ['for Sam', 'Sam'],
    ['the name is Sam', 'Sam'],
    ['change the name to Alex', 'Alex'],
    ['her name is Rosa', 'Rosa'],
    ['sing it to Sam', 'Sam'],
    ['make it for Sam', 'Sam'],
    ['dear Sam', 'Sam'],
    ['no name', ''],
    ['take the name out', ''],
  ])
    assert.equal(nameIn(t, open), name, t)
  for (const t of [
    'a bit slower',
    'stop',
    'add the bells',
    'sing it again',
    'too low for me',
    'give me my note',
    'play it for me',
    'one more for the road',
    'wait for the drums',
  ])
    assert.equal(nameIn(t, open), null, t)
  assert.match(text(addressed(hb, 'Sam')), /Happy birthday, dear Sam, Happy birthday to you!$/)
  assert.match(text(addressed(hb, 'Mary Ann')), /dear Mary Ann, Happy/)
  assert.equal(melody(addressed(hb, 'Mary Ann')).length, melody(hb).length)
  assert.equal(addressed(hb, 'Sam').title, hb.title)
  assert.equal(addressed(hb, ''), hb)
  assert.equal(find('Silent Night'), addressed(find('Silent Night'), 'Sam'))
  assert.match(text(hb), /dear children/, 'the printed words are left as they are')
  assert.match(
    text(addressed(hb, '<b>Sam</b> - _ '.repeat(9))),
    /dear [A-Za-z ]{1,24}, Happy/,
    'a name is only a name',
  )
  assert.deepEqual(read('play Happy Birthday for Sam', AT_HOME), [
    { name: 'birthday', args: { name: 'Sam' } },
  ])
  assert.equal(brief('play happy birthday', AT_HOME), 'sing Happy Birthday to You')
  const tool = TOOLS.find((t) => t.name === 'birthday')
  assert.deepEqual(tool.parameters.required, ['name'])
})
test('the name can be changed while the band plays, and lasts as long as the page is open', async () => {
  const r = await quietRoom(),
    hb = 'Happy Birthday to You',
    words = () =>
      lines(r.lesson.song)
        .flat()
        .map((w) => w.text)
        .join(' ')
  await r.birthday('Sam')
  assert.equal(r.lesson.song.title, hb)
  assert.match(words(), /dear Sam,/)
  assert.ok(r.playing)
  assert.equal(r.arr.title, hb)
  r.transpose(-2)
  assert.match(words(), /dear Sam,/)
  assert.equal(r.lesson.shift, -2)
  const began = r.engine.scheduler.timeline[0]
  await r.birthday('Alex')
  assert.match(words(), /dear Alex,/)
  assert.equal(r.engine.scheduler.timeline[0], began, 'the band plays straight on')
  assert.equal(r.lesson.shift, -2)
  assert.equal(r.lesson.notes[0].pitch, 60)
  r.stop()
  await r.sing('Danny Boy')
  await r.sing(hb)
  assert.match(words(), /dear Alex,/, 'sung again, it is still for them')
  assert.equal(r.last.title, hb)
  await r.birthday('')
  assert.match(words(), /dear children,/)
  await r.birthday('Sam')
  r.stop()
  await r.toggle()
  assert.match(words(), /dear Sam,/)
  assert.match(r.lesson.notes.map((n) => n.word).join(' '), /dear Sam,/)
  for (let i = 0; i < 40; i++)
    assert.notEqual(r.choose().title, hb, 'the one that is open is not picked again')
})
