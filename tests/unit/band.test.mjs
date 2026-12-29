import test from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../../public/js/session.js'
import { Scheduler, vocalTurns } from '../../public/js/scheduler.js'
import { Band } from '../../public/js/band.js'
import { firstJson, normal } from '../../server/partners.mjs'

const song = () => {
  const s = new Session()
  s.edit(
    [
      {
        op: 'start_song',
        bpm: 100,
        chords: [
          { name: 'Fm9', beats: 4 },
          { name: 'Dbmaj7', beats: 4 },
        ],
      },
      { op: 'add_part', role: 'bass' },
      { op: 'add_part', role: 'drums', style: 'boom_bap' },
    ],
    { by: 'Codex' },
  )
  return s
}
const loop = (vocal, passes) => ({
  op: 'add_vocal',
  trusted: true,
  loop: {
    id: vocal,
    kind: 'audio',
    vocal,
    passes,
    lines: ['a'],
    bpm: 100,
    name: vocal,
    gain: 0,
    mute: false,
    solo: false,
  },
})
function heard(arr, beats) {
  let now = 0
  const on = [],
    loops = [],
    sink = {
      on: (id, n) => on.push({ ...n, id }),
      off() {},
      cut() {},
      flush() {},
      click() {},
      loop: (id, t, o) => loops.push([id, +t.toFixed(3), Math.abs(+o.toFixed(3))]),
      stopLoop: (id, t) => loops.push([id, +t.toFixed(3), 'stop']),
    }
  const s = new Scheduler(() => now, sink)
  s.start(arr)
  while (now < beats * 0.6) {
    s.pump()
    now += 0.02
  }
  return { on, loops }
}
test('a song can start from chords, and parts are credited to who wrote them', () => {
  const s = song()
  assert.equal(s.arr.bars, 2)
  assert.deepEqual(
    s.arr.harmony.chords.map((c) => c.name),
    ['Fm7', 'Dbmaj7'],
  )
  assert.ok(s.arr.tracks.every((t) => t.by === 'Codex' && t.notes.length))
})
test('starting from chords never replaces something the player recorded', () => {
  const s = song()
  s.arr.take = { ...s.arr.take, chart: undefined }
  assert.throws(() => s.edit([{ op: 'start_song', chords: ['C'] }]), /already has a take/)
})
test('sections decide who plays and how strongly, and one undo removes the shape', () => {
  const s = song()
  s.edit([
    {
      op: 'set_form',
      sections: [
        { name: 'In', parts: ['bass'], level: 0.5 },
        { name: 'Full', parts: ['bass', 'drums'] },
      ],
    },
  ])
  const { on } = heard(s.arr, 18),
    first = on.filter((n) => n.beat < 7.4),
    second = on.filter((n) => n.beat >= 8 && n.beat < 15.4)
  assert.ok(first.some((n) => n.id === 'bass') && !first.some((n) => n.id === 'drums'))
  assert.ok(second.some((n) => n.id === 'drums'))
  const v = (l) => l.filter((n) => n.id === 'bass')[0].vel
  assert.ok(Math.abs(v(first) / v(second) - 0.5) < 0.03)
  assert.ok(on.some((n) => n.beat >= 16 && n.id === 'bass'))
  s.undo()
  assert.equal(s.arr.form, null)
})
test('a two-pass verse carries on where it left off, even with a section between', () => {
  const s = song()
  s.edit([loop('rap', 2), loop('hook', 1)])
  s.edit([
    {
      op: 'set_form',
      sections: [
        { parts: ['bass'], vocal: 'rap' },
        { parts: ['bass'], vocal: 'hook' },
        { parts: ['drums'], vocal: 'rap' },
        { parts: [] },
      ],
    },
  ])
  const { loops } = heard(s.arr, 33),
    starts = loops.filter((l) => l[2] !== 'stop')
  assert.deepEqual(
    starts.slice(0, 4).map((l) => [l[0], l[2]]),
    [
      ['rap', 0],
      ['hook', 0],
      ['rap', 4.8],
      ['rap', 0],
    ],
  )
  assert.equal(vocalTurns(s.arr.loops, 3, s.arr.form).length, 0)
})
test('without a form, voices take turns: DJ, rap, hook', () => {
  const l = [loop('hook', 1).loop, loop('rap', 2).loop, loop('dj', 1).loop]
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((p) => vocalTurns(l, p)[0].id),
    ['dj', 'rap', 'rap', 'hook', 'dj'],
  )
})
test('a section cannot name a part or voice that is not there', () => {
  const s = song(),
    before = s.arr
  assert.throws(() => s.edit([{ op: 'set_form', sections: [{ parts: ['flute'] }] }]))
  assert.throws(
    () => s.edit([{ op: 'set_form', sections: [{ parts: ['bass'], vocal: 'rap' }] }]),
    /no rap vocal/,
  )
  assert.equal(s.arr, before)
})
test('the outside model cannot slip in a vocal of its own', () => {
  assert.throws(
    () => song().edit([{ op: 'add_vocal', loop: { id: 'x', vocal: 'rap', lines: [] } }]),
    /rap tool/,
  )
})
test('partners are chosen by name, then by job', () => {
  const b = new Band({})
  assert.deepEqual(b.route('hey Claude, rap about the ocean'), ['claude'])
  assert.deepEqual(b.route('Codex and Gemini, trade parts'), ['codex', 'gemini'])
  assert.deepEqual(b.route('write me a verse'), ['claude'])
  assert.deepEqual(b.route('make the drums busier'), ['codex'])
  assert.deepEqual(b.route('we need a hook'), ['gemini'])
})
test('a round plan must give everyone work, and must have a voice', () => {
  const b = new Band({}),
    plan = (briefs, extra = []) => ({
      briefs,
      calls: [
        {
          name: 'edit_arrangement',
          args: {
            operations: [
              { op: 'start_song', chords: Array(8).fill({ name: 'C', beats: 4 }) },
              { op: 'add_part', role: 'bass' },
            ],
          },
        },
        ...extra,
      ],
    }),
    j = (...jobs) => ({ jobs, brief: 'x' }),
    o = ['codex', 'gemini', 'grok']
  assert.equal(
    b.checkPlan(plan({ codex: j('drums', 'keys'), gemini: j('hook'), grok: j('rap') }), o),
    '',
  )
  assert.match(
    b.checkPlan(plan({ codex: j('drums'), gemini: j('keys'), grok: j('guitar') }), o),
    /no voice/,
  )
  assert.match(b.checkPlan(plan({ codex: j('drums'), gemini: j('hook') }), o), /grok/)
  assert.match(b.checkPlan(plan({ codex: j('bass'), gemini: j('hook'), grok: j('rap') }), o), /twice/)
  assert.match(
    b.checkJob(
      [
        {
          name: 'edit_arrangement',
          args: {
            operations: [
              { op: 'add_part', role: 'drums' },
              { op: 'remove_part', track: 'bass' },
            ],
          },
        },
      ],
      ['drums'],
    ),
    /Only touch/,
  )
})
test('a partner may label its answer args or arguments', () => {
  const a = { kind: 'hook' }
  for (const c of [
    { name: 'rap', args: a },
    { name: 'rap', arguments: a },
    { name: 'rap', arguments: JSON.stringify(a) },
    { function: { name: 'rap', arguments: a } },
    { tool: 'rap', input: a },
    { name: 'rap', kind: 'hook' },
  ])
    assert.deepEqual(normal([c]), [{ name: 'rap', args: a }])
})
test('replies are read out of whatever surrounds them', () => {
  assert.deepEqual(firstJson('Sure! ```json\n{"reply":"a } b","calls":[]}\n``` done'), {
    reply: 'a } b',
    calls: [],
  })
  assert.equal(firstJson('no json here {x}'), null)
})
