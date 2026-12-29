import test from 'node:test'
import assert from 'node:assert/strict'
import { LiveVoice } from '../../public/live/live.js'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
function make(
  read = (t) => (/flute/.test(t) ? [{ name: 'band', args: { part: 'flute', action: 'on' } }] : null),
) {
  const did = [],
    sent = [],
    live = new LiveVoice({
      act: async (name, args) => {
        did.push([name, args])
        return { changes: ['Flute in'] }
      },
      state: () => ({ playing: true }),
      read,
    })
  live.dc = { readyState: 'open', send: (s) => sent.push(JSON.parse(s)) }
  live.stir = () => {}
  return { live, did, sent, hear: (delta) => live.on({ type: 'session.input_transcript.delta', delta }) }
}
const call = (live, id, name, args) =>
  live.on({
    type: 'response.event',
    delegation_id: 'd1',
    event: {
      type: 'response.output_item.done',
      item: { type: 'function_call', call_id: id, name, arguments: JSON.stringify(args) },
    },
  })
const complete = (live) =>
  live.on({ type: 'response.event', delegation_id: 'd1', event: { type: 'response.completed' } })

for (const name of ['Kai', 'Ty', 'Hi', 'Hey Kai', 'Calliope', 'Ky'])
  test(`"${name}, bring in the flute" runs at once`, async () => {
    const { did, hear } = make()
    hear(`${name}, bring in the flute`)
    await wait(520)
    assert.equal(did.length, 1)
  })
test('a pause after the name does not lose it', async () => {
  const { did, hear } = make()
  hear('Kai')
  await wait(520)
  hear(', bring in the flute')
  await wait(520)
  assert.equal(did.length, 1)
})
test('singing and talk without the name change nothing', async () => {
  const { did, hear } = make()
  hear('All is calm, all is bright, with a flute')
  await wait(520)
  assert.equal(did.length, 0)
})
test('the model asking for what was just done does not do it twice', async () => {
  const { live, did, sent, hear } = make()
  hear('Kai, bring in the flute')
  await wait(520)
  call(live, 'c1', 'band', { part: 'flute', action: 'on' })
  complete(live)
  await wait(10)
  assert.equal(did.length, 1)
  assert.deepEqual(
    sent.map((s) => s.type),
    ['response.item.create', 'response.create'],
  )
})
test('two tool calls get two results and one reply', async () => {
  const { live, did, sent } = make(() => null)
  call(live, 'c1', 'band', { part: 'bells', action: 'on' })
  call(live, 'c2', 'tempo', { change: -8 })
  complete(live)
  await wait(10)
  assert.equal(did.length, 2)
  assert.deepEqual(
    sent.map((s) => s.item?.call_id ?? s.type),
    ['c1', 'c2', 'response.create'],
  )
  assert.deepEqual(JSON.parse(sent[0].item.output), {
    ok: true,
    changes: ['Flute in'],
    now: { playing: true },
  })
})

test('she counts as talking until her sound stops, not when her words have all arrived', async () => {
  const { live } = make()
  let level = 0.2
  live.ear = { getSynchronizationSources: () => [{ audioLevel: level }] }
  live.state = 'listening'
  live.watch()
  live.on({ type: 'session.output_transcript.delta', delta: 'Sure.' })
  await wait(1500)
  assert.equal(live.state, 'talking')
  level = 0
  await wait(300)
  assert.equal(live.state, 'talking', 'a short breath does not count as finished')
  await wait(900)
  assert.equal(live.state, 'listening')
  live.close()
})
test('without a sound level the words decide', async () => {
  const { live } = make()
  live.ear = {}
  live.state = 'listening'
  live.watch()
  live.on({ type: 'session.output_transcript.delta', delta: 'Sure.' })
  assert.equal(live.state, 'talking')
  await wait(1500)
  assert.equal(live.state, 'listening')
  live.close()
})
test('her volume is kept between calls and stays between 0 and 1', () => {
  const { live } = make()
  assert.equal(live.volume, 1)
  live.out = { volume: 1, pause() {} }
  live.volume = 0.4
  assert.equal(live.out.volume, 0.4)
  live.volume = 7
  assert.equal(live.volume, 1)
  live.close()
  live.volume = 0.3
  assert.equal(live.volume, 0.3)
  assert.equal(live.canSetVolume, true)
})

// From a real session: asked for blue lights, the model filled in every field, saw a result it had not meant, and went round 20 times. The music came back after "stop".
const again = async (live, id, name, args) => {
  call(live, id, name, args)
  complete(live)
  await wait(2)
}
test('one request cannot go round for ever', async () => {
  const { live, did, sent } = make(() => null)
  for (let i = 0; i < 14; i++)
    await again(live, `c${i}`, 'scene_change', { to: i % 2 ? 'original' : 'blue lights' })
  assert.ok(did.length <= 5, `${did.length} changes`)
  assert.equal(sent.filter((x) => x.item).length, 14, 'every call still gets an answer')
  assert.ok(sent.filter((x) => x.type === 'response.create').length <= 7)
  assert.equal(JSON.parse(sent.filter((x) => x.item).at(-1).item.output).ok, false)
})
test('saying stop ends whatever she was still doing', async () => {
  const stop = (t) => (/stop/.test(t) ? [{ name: 'transport', args: { action: 'stop' } }] : null),
    { live, did, sent, hear } = make(stop)
  await again(live, 'c1', 'scene_change', { to: 'dreamy' })
  hear('Kai, stop.')
  await wait(520)
  await again(live, 'c2', 'scene_change', { to: 'original' })
  assert.deepEqual(
    did.map(([n]) => n),
    ['scene_change', 'transport'],
  )
  assert.equal(JSON.parse(sent.filter((x) => x.item).at(-1).item.output).ok, false)
  complete(live)
  await again(live, 'c3', 'sing', { song: 'Silent Night' })
  assert.equal(did.at(-1)[0], 'sing', 'the next request is not held back')
})
test('the Stop button does the same', async () => {
  const { live, did } = make(() => null)
  await again(live, 'c1', 'scene_change', { to: 'dreamy' })
  live.cut()
  await again(live, 'c2', 'scene_change', { to: 'original' })
  assert.equal(did.length, 1)
})
test('stop, and then something else, still does the something else', async () => {
  const { live, did, hear } = make(() => [{ name: 'transport', args: { action: 'stop' } }])
  live.on({ type: 'response.event', delegation_id: 'd1', event: { type: 'response.created' } })
  hear('Kai, stop and play Jingle Bells')
  await wait(520)
  await again(live, 'c1', 'sing', { song: 'Jingle Bells' })
  assert.equal(did.at(-1)[0], 'sing')
})
test('a short pause in the middle does not cut a request in two', async () => {
  const seen = [],
    { hear } = make((t) => {
      seen.push(t)
      return null
    })
  hear('Kai, set the choir to')
  await wait(520)
  assert.deepEqual(seen, [])
  hear(' forty percent')
  await wait(520)
  assert.deepEqual(seen, ['set the choir to forty percent'])
})
test('half a memory does not stand in for the whole one', async () => {
  const { live, did, hear } = make((t) => [
    { name: 'scene', args: { memory: t.replace('take me back to ', '') } },
  ])
  hear('Kai, take me back to Christmas')
  await wait(1400)
  await again(live, 'c1', 'scene', { memory: "Christmas in my grandma's kitchen" })
  assert.equal(did.length, 2)
  assert.match(did[1][1].memory, /kitchen/)
  await again(live, 'c2', 'band', { part: 'flute', action: 'on' })
  complete(live)
  hear('Kai, take me back to prom night')
  await wait(1400)
  await again(live, 'c3', 'scene', { memory: 'Prom night.' })
  assert.equal(did.filter(([n]) => n === 'scene').length, 3, 'the same memory is not done twice')
})
for (const t of ['play', 'bring the flute back in', 'play something for me', 'stop'])
  test(`"Kai, ${t}" does not wait for more`, async () => {
    const seen = [],
      { hear } = make((x) => {
        seen.push(x)
        return null
      })
    hear(`Kai, ${t}`)
    await wait(520)
    assert.deepEqual(seen, [t])
  })
// The word timings of a real session, in milliseconds. "kitchen" came 640 ms after the word before it, and "percent" 612.
const spoken = async (hear, words) => {
  let at = 0
  for (const [ms, w] of words) {
    await wait(ms - at)
    at = ms
    hear(w)
  }
}
test('the last word of a memory is not lost', async () => {
  const { did, hear } = make((t) => [{ name: 'scene', args: { memory: t } }])
  await spoken(hear, [
    [0, ' Kai'],
    [453, ' '],
    [637, ',take'],
    [851, ' me'],
    [1000, ' back to'],
    [1637, ' Christmas in'],
    [1801, ' my'],
    [2398, " grandma's"],
    [3038, ' kitchen'],
    [3216, ' '],
  ])
  await wait(1400)
  assert.equal(did.length, 1)
  assert.match(did[0][1].memory, /Christmas in my grandma's kitchen/)
})
test('nor the end of a number', async () => {
  const seen = [],
    { hear } = make((t) => {
      seen.push(t)
      return null
    })
  await spoken(hear, [
    [0, ' Kai '],
    [436, ', set'],
    [643, ' the'],
    [836, ' choir'],
    [1003, ' to'],
    [1408, ' forty'],
    [2020, ' percent '],
  ])
  await wait(1400)
  assert.deepEqual(seen, ['set the choir to forty percent'])
})
test('one more word from the model is enough to make the scene again', async () => {
  const { live, did, hear } = make((t) => [
    { name: 'scene', args: { memory: "Christmas in my grandma's" } },
  ])
  hear("Kai, take me back to Christmas in my grandma's")
  await wait(1400)
  await again(live, 'c1', 'scene', { memory: "Christmas in my grandma's kitchen" })
  assert.equal(did.length, 2)
})
test('while she waits for the rest, the model may be quicker, and then it is not done twice', async () => {
  const { live, did, hear } = make((t) => [{ name: 'scene', args: { memory: t } }])
  hear('Kai, take me back to prom night')
  await wait(600)
  await again(live, 'c1', 'scene', { memory: 'prom night' })
  await wait(1200)
  assert.equal(did.length, 1)
})
