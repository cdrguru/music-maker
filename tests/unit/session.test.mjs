import test from 'node:test'
import assert from 'node:assert/strict'
import { Session, StaleError, audible } from '../../public/js/session.js'
import { Controller } from '../../public/js/tools.js'
import { Scheduler } from '../../public/js/scheduler.js'
import { parse } from '../../public/js/commands.js'
import { Agent } from '../../public/js/agent.js'
import { demoTake } from '../../public/js/demo.js'
import { waltz, pop, BASS_AND_DRUMS } from './fixtures.mjs'

function rig(take = demoTake()) {
  const out = { t: 0, on: [], cut: [], click: [], flush: 0, events: [] }
  const s = new Scheduler(
    () => out.t,
    {
      on: (id, n) => out.on.push({ id, ...n }),
      cut: (ids, time) => out.cut.push({ ids, time }),
      flush: () => out.flush++,
      click: (time, strong) => out.click.push({ time, strong }),
      loop() {},
      stopLoop() {},
    },
    (type, d) => out.events.push({ ...d, kind: type }),
  )
  const engine = {
    scheduler: s,
    emit() {},
    async startAudio() {},
    play: (a, o) => s.start(a, o),
    stop: () => s.stop(),
    startLesson: (o) => s.startLesson(o),
  }
  const session = new Session((a, o) => s.accept(a, o)),
    c = new Controller(session, engine)
  const run = (sec) => {
    const end = out.t + sec
    while (out.t < end - 1e-9) {
      out.t = Math.min(end, out.t + 0.02)
      s.pump()
    }
  }
  if (take) session.setTake(take)
  return { out, s, engine, session, c, run }
}
const snap = (a) => structuredClone(a)

test('a request is atomic: one bad edit changes nothing', () => {
  const { session } = rig(),
    before = session.arr
  assert.throws(
    () => session.edit([BASS_AND_DRUMS[0], { op: 'add_part', role: 'kazoo' }]),
    /Edit 2.*Nothing was changed/,
  )
  assert.equal(session.arr, before)
  for (const bad of [
    { op: 'nope' },
    { op: '__proto__' },
    { op: 'mix', track: 'bass', gain_db: 1 },
    { op: 'set_tempo', bpm: 'fast' },
    { op: 'add_part', role: 'bass', from_bar: 3, to_bar: 2 },
    { op: 'add_part', role: 'bass', to_bar: 9 },
    null,
  ])
    assert.throws(() => session.edit([bad]))
  session.edit(BASS_AND_DRUMS)
  for (const bad of [
    { notes: [{ start: 99, dur: 1, pitch: 40 }] },
    { notes: [{ start: 0, dur: 1, pitch: 100 }] },
    { notes: [{ start: 0, dur: -1, pitch: 40 }] },
    { notes: [] },
  ])
    assert.throws(() => session.edit([{ op: 'edit_notes', track: 'bass', action: 'add', ...bad }]))
})
test('an engine that refuses leaves the session untouched', () => {
  const s = new Session(() => {
      throw Error('no audio')
    }),
    a = s.arr
  assert.throws(() => s.commit({ ...a, bpm: 100 }))
  assert.equal(s.arr, a)
  assert.equal(s.past.length, 0)
})

test('keep the bass, halve the drums, strings on the last two bars; undo in one step', () => {
  const { session } = rig()
  session.edit(BASS_AND_DRUMS)
  const before = snap(session.arr),
    n = before.tracks[1].notes.length
  session.edit([
    { op: 'update_part', track: 'drums', density_scale: 0.5 },
    { op: 'add_part', role: 'strings', dynamics: 0.35, from_bar: 3, to_bar: 4 },
  ])
  const a = session.arr
  assert.deepEqual(a.tracks[0], before.tracks[0])
  assert.deepEqual(a.take, before.take)
  assert.ok(Math.abs(a.tracks[1].notes.length - n / 2) <= 1)
  assert.ok(a.tracks[2].notes.every((x) => x.start >= 8))
  session.undo()
  assert.deepEqual(session.arr, before)
  session.redo()
  assert.deepEqual(session.arr, a)
})
test('several tool calls in one request are one undo step', async () => {
  const { session, c } = rig(),
    before = snap(session.arr)
  await c.run(
    [
      { name: 'edit_arrangement', args: { operations: [BASS_AND_DRUMS[0]] } },
      { name: 'edit_arrangement', args: { operations: [BASS_AND_DRUMS[1]] } },
    ],
    { group: 'g1' },
  )
  await c.run(
    [
      {
        name: 'edit_arrangement',
        args: { operations: [{ op: 'update_part', track: 'bass', dynamics_change: -0.1 }] },
      },
    ],
    { group: 'g1' },
  )
  assert.equal(session.arr.tracks.length, 2)
  session.undo()
  assert.deepEqual(session.arr, before)
})
test('late answers are refused after stop, undo, panic or a new take', async () => {
  for (const act of ['stop', 'undo', 'take', 'load']) {
    const { session, c } = rig()
    session.edit(BASS_AND_DRUMS)
    const epoch = session.epoch
    if (act === 'stop') c.stop()
    if (act === 'undo') session.undo()
    if (act === 'take') session.setTake(waltz())
    if (act === 'load') session.load(session.serialize())
    const before = session.arr
    await assert.rejects(
      c.run([{ name: 'edit_arrangement', args: { operations: [{ op: 'set_tempo', bpm: 200 }] } }], {
        epoch,
      }),
      StaleError,
    )
    assert.equal(session.arr, before, act)
  }
})
test('a slow model that answers after stop changes nothing, and a failed model is not reported as success', async () => {
  const { session, c } = rig(),
    agent = new Agent(c)
  agent.status = { llm: { ok: true, cloud: false } }
  let go
  const gate = new Promise((r) => (go = r))
  agent.ask = async () => {
    await gate
    return {
      tool_calls: [
        {
          id: '1',
          function: {
            name: 'edit_arrangement',
            arguments: JSON.stringify({ operations: BASS_AND_DRUMS, reply: 'Bass and drums are in.' }),
          },
        },
      ],
    }
  }
  const replies = []
  agent.addEventListener('reply', (e) => replies.push(e.detail))
  const p = agent.send('give me bass')
  c.stop()
  go()
  await p
  assert.equal(session.arr.tracks.length, 0)
  assert.ok(replies[0].stale)
  assert.doesNotMatch(replies[0].text, /are in/)
  agent.ask = async () => ({
    tool_calls: [
      {
        id: '1',
        function: {
          name: 'edit_arrangement',
          arguments: '{"operations":[{"op":"mix","track":"tuba","mute":true}],"reply":"Tuba muted."}',
        },
      },
    ],
  })
  const r = await agent.send('mute the tuba')
  assert.ok(r.error)
  assert.doesNotMatch(r.text, /Tuba muted/)
  agent.ask = async () => {
    throw Error('The AI is not reachable.')
  }
  replies.length = 0
  await agent.send('add bass')
  assert.ok(replies[0].error)
})
test('save and reopen keeps edits, mix, pedal and timing exactly', () => {
  const { session } = rig()
  session.edit(BASS_AND_DRUMS)
  session.edit([
    { op: 'edit_notes', track: 'bass', action: 'transpose', semitones: 2, from_bar: 2 },
    { op: 'mix', track: 'drums', gain_db: -4, pan: 0.2 },
    { op: 'update_part', track: 'drums', density_scale: 0.5 },
    { op: 'set_quantize', on: true },
  ])
  const s2 = new Session()
  s2.load(JSON.parse(JSON.stringify(session.serialize())))
  assert.deepEqual(JSON.parse(JSON.stringify(s2.arr)), JSON.parse(JSON.stringify(session.arr)))
  assert.throws(() => s2.load({ format: 'x' }))
})
test('drop out keeps the take, and changing an instrument keeps the notes', () => {
  const { session } = rig()
  session.edit(BASS_AND_DRUMS)
  const take = session.arr.take
  session.edit([{ op: 'drop_out', keep: ['take'] }])
  const a = audible(session.arr)
  assert.equal(a.take, true)
  assert.equal(a.tracks.length, 0)
  assert.deepEqual(session.arr.take, take)
  session.edit([{ op: 'bring_back' }])
  assert.equal(audible(session.arr).tracks.length, 2)
  const n = session.arr.tracks[0].notes
  session.edit([{ op: 'update_part', track: 'bass', instrument: 'fretless_bass' }])
  assert.deepEqual(session.arr.tracks[0].notes, n)
})

for (const [name, take] of [
  ['demo 90', demoTake()],
  ['3/4 at 132', waltz()],
  ['8 bars at 72', pop()],
])
  test(`edits land together on a bar line, at the right time: ${name}`, () => {
    const { session, s, out, run } = rig(take)
    s.start(session.arr)
    const spb = 60 / take.bpm,
      L = take.bars * take.bpb
    run(spb * (take.bpb + 1.3))
    const w = session.edit(BASS_AND_DRUMS).when
    assert.equal(w.beat % take.bpb, 0)
    assert.equal(s.queued.length, 1)
    run(spb * L * 2)
    const first = (id) =>
        Math.min(...out.on.filter((n) => n.id === id && 0 <= n.time).map((n) => n.beat)),
      band = out.on.filter((n) =>
        ['bass', 'drums'].includes(
          n.noteId
            ? (session.arr.tracks.find((t) => t.notes.some((x) => x.id === n.noteId))?.id ?? '')
            : '',
        ),
      )
    assert.ok(band.length)
    assert.ok(band.every((n) => n.beat >= w.beat - 1e-6))
    assert.equal(Math.min(...band.map((n) => n.beat)), w.beat)
    // every note sounds once per pass, at its own time
    const takeHits = out.on.filter((n) => n.noteId === take.notes[3].id)
    takeHits.forEach((h, i) =>
      assert.ok(Math.abs(h.time - (0.06 + (take.notes[3].start + i * L) * spb)) < 1e-6),
    )
    assert.ok(takeHits.length >= 2)
    assert.equal(
      new Set(out.on.map((n) => `${n.noteId}@${n.beat.toFixed(4)}`)).size,
      out.on.length,
      'no doubled notes',
    )
    void first
  })
test('two edits before the bar share it, and undo before the bar cancels what was queued', () => {
  const { session, s, out, run } = rig()
  s.start(session.arr)
  run(1)
  const a = session.edit([BASS_AND_DRUMS[0]]).when,
    b = session.edit([{ op: 'update_part', track: 'bass', dynamics_change: -0.1 }]).when
  assert.equal(a.beat, b.beat)
  session.undo()
  session.undo()
  run(8)
  assert.ok(out.on.every((n) => !String(n.noteId).startsWith('b')))
})
test('tempo change keeps the beat count and early notes sound early on later passes', () => {
  const take = demoTake()
  take.notes[0].start = -0.05
  const { session, s, out, run } = rig(take)
  s.start(session.arr)
  run(1)
  const w = session.edit([{ op: 'set_tempo', bpm: 120 }]).when
  run(20)
  const h = out.on.filter((n) => n.noteId === take.notes[0].id).map((n) => +n.beat.toFixed(3))
  assert.deepEqual(h.slice(0, 3), [0, 15.95, 31.95])
  assert.ok(Math.abs(s.timeAt(w.beat + 2) - s.timeAt(w.beat) - 1) < 1e-9)
})
test('recording loops from its own last bar with no gap, and keeps the band for the new take', () => {
  const { session, s, out, run } = rig(null)
  let ended = 0
  const cap = demoTake()
  s.record({
    arr: session.arr,
    beats: 16,
    countIn: 4,
    provisional: () => ({ ...session.arr, take: { ...cap } }),
    onEnd: () => {
      if (!s.rec) return
      s.rec = null
      ended++
      session.setTake({ ...cap, id: 'rec' }, { immediate: true })
    },
  })
  run((60 / 90) * 21)
  assert.equal(ended, 1)
  assert.equal(out.click.length, 20)
  const loop = out.on.filter((n) => n.noteId === cap.notes[0].id || n.noteId === cap.notes[1].id)
  assert.equal(loop.length, 2)
  assert.ok(Math.abs(loop[0].beat - 16.012) < 1e-6)
})
test('lesson: half speed, same pitch, listen twice, count in, then your turn; restore brings the groove back', async () => {
  const { session, s, out, run, c } = rig()
  session.edit(BASS_AND_DRUMS)
  await c.play()
  run(2)
  out.on.length = 0
  const before = session.arr
  const [r] = await c.run([{ name: 'teach', args: { chord_number: 2 } }])
  assert.ok(r.ok)
  const t0 = s.anchorTime,
    src = before.tracks[0].notes.filter((n) => n.start >= 4 && n.start < 8)
  const bar = (60 / 45) * 4
  run(bar * 4 - 0.3)
  assert.deepEqual(
    out.on.map((n) => n.pitch),
    [...src, ...src].map((n) => n.pitch),
  )
  out.on
    .slice(0, src.length)
    .forEach((n, i) => assert.ok(Math.abs(n.time - t0 - ((src[i].start - 4) * 60) / 45) < 1e-6))
  assert.deepEqual(
    out.events.filter((e) => e.kind === 'phase').map((e) => e.type),
    ['listen', 'listen', 'count', 'turn'],
  )
  assert.equal(session.arr, before)
  await c.run([{ name: 'control', args: { action: 'restore_groove' } }])
  assert.equal(s.lesson, null)
  assert.equal(s.speed, 90)
})
test('built-in commands cover the first session and touch only what was named', async () => {
  const { session, c } = rig(),
    say = async (t) => {
      const calls = parse(t, c.context())
      assert.ok(calls, t)
      const [r] = await c.run(calls)
      assert.ok(r.ok, `${t}: ${r.error}`)
      return { calls, r }
    }
  await say('Give me a warm upright bass and a light jazz drummer. Leave space for my right hand.')
  assert.deepEqual(
    session.arr.tracks.map((t) => t.instrument),
    ['upright_bass', 'jazz_drums'],
  )
  const before = snap(session.arr)
  await say(
    'Keep the bass, make the drums half as busy, and bring in soft strings on the last two bars.',
  )
  assert.deepEqual(session.arr.tracks[0], before.tracks[0])
  assert.deepEqual(
    [
      session.arr.tracks[2].role,
      session.arr.tracks[2].params.fromBar,
      session.arr.tracks[2].params.toBar,
    ],
    ['strings', 3, 4],
  )
  await say('Undo that')
  assert.deepEqual(session.arr, before)
  await say('Drop everyone out except me.')
  assert.equal(audible(session.arr).tracks.length, 0)
  await say('bring everyone back')
  const { r } = await say('What did you play over the second chord? Show me slowly.')
  assert.equal(r.lesson.chord, 'Am7')
  await say('Restore the groove.')
  await say('make the drums louder')
  const v = session.arr.tracks[1].notes[0].vel,
    b = snap(session.arr.tracks[0])
  await say('a little softer')
  assert.ok(session.arr.tracks[1].notes[0].vel < v)
  assert.deepEqual(session.arr.tracks[0], b)
  assert.equal(parse('what a lovely day it is', c.context()), null)
})

test('a bad sibling call, missing operations or an internal vocal cannot sneak through with a valid edit', async () => {
  const { session, c } = rig()
  const edit = (operations) => ({ name: 'edit_arrangement', args: { operations } })
  for (const bad of [
    { name: 'invented' },
    edit([]),
    edit(null),
    edit([{ op: 'add_vocal', trusted: true, loop: { lines: ['test'] } }]),
    { name: 'control', args: { action: 'undo' } },
  ]) {
    const before = snap(session.arr)
    const results = await c.run([edit([{ op: 'set_tempo', bpm: 112 }]), bad])
    assert.ok(results.every((r) => !r.ok))
    assert.deepEqual(session.arr, before)
  }
})

test('the receipt describes the combined edit once even when the model claims something else', async () => {
  const { c, session } = rig()
  const agent = new Agent(c)
  agent.status.llm.ok = true
  agent.ask = async () => ({
    tool_calls: BASS_AND_DRUMS.map((op, i) => ({
      id: String(i),
      function: {
        name: 'edit_arrangement',
        arguments: JSON.stringify({ operations: [op], reply: 'Added a tuba' }),
      },
    })),
  })
  const answer = await agent.send('Add bass and drums')
  assert.equal(session.arr.tracks.length, 2)
  assert.doesNotMatch(answer.receipt, /tuba/)
  assert.equal(answer.receipt, session.log.at(-1).label)
})

test('zero dynamics and recovery both leave playable velocities', () => {
  const { session } = rig()
  session.edit(BASS_AND_DRUMS)
  for (const dynamics of [0, 0.6]) {
    session.edit([{ op: 'update_part', track: 'bass', dynamics }])
    assert.ok(
      session.arr.tracks[0].notes.every((n) => Number.isInteger(n.vel) && n.vel > 0 && n.vel <= 127),
    )
  }
})

test('malformed model prose cannot hide a committed edit or break undo', async () => {
  const { session, c } = rig()
  const before = snap(session.arr)
  const agent = new Agent(c)
  agent.status.llm.ok = true
  agent.ask = async () => ({
    tool_calls: [
      {
        id: 'a',
        function: {
          name: 'edit_arrangement',
          arguments: JSON.stringify({ operations: BASS_AND_DRUMS, reply: { done: true } }),
        },
      },
    ],
  })
  const answer = await agent.send('Add bass and drums')
  assert.equal(answer.text, '')
  assert.match(answer.receipt, /bass added/i)
  assert.equal(agent.history.at(-1).content, answer.receipt)
  session.undo()
  assert.deepEqual(session.arr, before)
})

test('commands only takes precedence even over an enabled partner', async () => {
  const { c, session } = rig()
  const agent = new Agent(c)
  agent.status.llm.ok = true
  agent.band = {
    on: true,
    cancel() {},
    route() {
      throw Error('partner contacted')
    },
  }
  agent.forceLocal = true
  assert.equal((await agent.send('add upright bass')).from, 'commands')
  assert.equal(session.arr.tracks[0].role, 'bass')
})

test('cancel while a vocal is rendering prevents the late commit', async (t) => {
  const { c, session } = rig()
  const agent = new Agent(c)
  agent.status.llm.ok = true
  agent.ask = async () => ({
    tool_calls: [{ function: { name: 'rap', arguments: '{"lines":["test"]}' } }],
  })
  c.engine.addBuffer = () => {}
  const pending = Promise.withResolvers()
  const started = Promise.withResolvers()
  t.mock.method(globalThis, 'fetch', () => {
    started.resolve()
    return pending.promise
  })
  const turn = agent.send('speak a line')
  await started.promise
  agent.cancel()
  pending.resolve(Response.json({ pcm: '', rate: 44100 }))
  await turn
  assert.equal(session.arr.loops.length, 0)
})

test('a refused edit stays refused when the retry only claims success', async () => {
  const { c, session } = rig()
  const agent = new Agent(c)
  agent.status.llm.ok = true
  const replies = [
    {
      tool_calls: [
        {
          function: {
            name: 'edit_arrangement',
            arguments: '{"operations":[{"op":"set_tempo","bpm":900}]}',
          },
        },
      ],
    },
    { content: 'Done at 900 BPM' },
  ]
  agent.ask = async () => replies.shift()
  const answer = await agent.send('Set 900 BPM')
  assert.ok(answer.error)
  assert.doesNotMatch(answer.text, /Done/)
  assert.equal(session.arr.bpm, 90)
})
