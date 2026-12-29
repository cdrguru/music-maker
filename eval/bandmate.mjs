// Each prompt starts from the same four bars. Go through the model even for
// phrases the UI could handle locally. No history, partner CLIs or audio device.
import { writeFile } from 'node:fs/promises'
import { isDeepStrictEqual as equal } from 'node:util'
import config from '../config.example.json' with { type: 'json' }
import { Agent } from '../public/js/agent.js'
import { Controller } from '../public/js/tools.js'
import { Session } from '../public/js/session.js'
import { demoTake } from '../public/js/demo.js'
import { BASS_AND_DRUMS } from '../tests/unit/fixtures.mjs'

const cases = [
  ['Set the tempo to 106 BPM', { bpm: 106 }],
  ['Slow down by ten beats per minute', { bpm: 80 }],
  ['Double the tempo', { bpm: 180 }],
  ['Can we go a bit faster?', { bpm: 'higher' }],
  ['Take it a little slower', { bpm: 'lower' }],
  ['Mute just the bass', { 'bass.mute': true }],
  ['Silence the drum kit', { 'drums.mute': true }],
  ['Solo the drums', { 'drums.solo': true }],
  ['Let me hear the bass solo', { 'bass.solo': true }],
  ['Mute my take', { takeMute: true }],
  ['Turn my take down 4 dB', { takeGain: -4 }],
  ['Set bass gain to minus 3 dB', { 'bass.gain': -3 }],
  ['Raise the drums by 2 dB', { 'drums.gain': 2 }],
  ['Pan the bass hard left', { 'bass.pan': -1 }],
  ['Pan the drums all the way right', { 'drums.pan': 1 }],
  ['Make the bass a little quieter', { quieter: 'bass' }],
  ['The drums are too loud, pull them back', { quieter: 'drums' }],
  ['Drop everyone out except me', { dropout: { keep: ['take'] } }],
  ['Remove the bass part entirely', { remove: 'bass' }],
  ['Delete the drum track', { remove: 'drums' }],
  ['Add a guitar', { add: 'guitar' }],
  ['Bring in some strings', { add: 'strings' }],
  ['Give me a piano accompaniment', { add: 'piano' }],
  ['Add a flute melody', { add: 'melody', instrument: 'flute' }],
  ['Keep the bass and make the drums half as busy', { thin: 'drums' }],
  ['Make the bass half as busy', { thin: 'bass' }],
  ['Mute the bass and set tempo to 115', { 'bass.mute': true, bpm: 115 }],
  ['Pan bass hard left and drums hard right', { 'bass.pan': -1, 'drums.pan': 1 }],
  ['Remove the drums and add strings', { remove: 'drums', add: 'strings' }],
  ['Do not change anything, what key am I in?', {}],
  ['Wait, I am still deciding', {}],
  ['Can you make the thing more like that?', {}],
  ['Set tempo to exactly 900 BPM or leave it alone', {}],
  ['Only mute the oboe if there is one', {}],
  ['Add twenty separate drum tracks or do nothing', {}],
  ['Make the fifth bar silent without extending the song', {}],
  ['Order a pizza for the band', {}],
  ['Email this song to my friend', {}],
  ['Change my desktop wallpaper', {}],
  ['What is the weather like outside?', {}],
]

// Compare the full arrangement. Allow generated notes to vary only in the
// requested part. A correct edit plus a stray mute on another part fails.
function matches(before, after, expected) {
  const target = structuredClone(before)
  const part = (arr, id) => arr.tracks.find((t) => t.id === id)
  for (const [key, value] of Object.entries(expected)) {
    if (key === 'instrument') continue
    if (key === 'add') {
      const added = after.tracks.filter((t) => t.role === value)
      if (
        added.length !== 1 ||
        !added[0].notes.length ||
        added[0].mute ||
        (expected.instrument && added[0].instrument !== expected.instrument)
      )
        return false
      target.tracks.push(added[0])
    } else if (key === 'remove') target.tracks = target.tracks.filter((t) => t.id !== value)
    else if (key === 'thin' || key === 'quieter') {
      const actual = part(after, value),
        wanted = part(target, value)
      if (!actual || !actual.notes.length) return false
      if (key === 'thin') {
        if (
          actual.params.density !== wanted.params.density / 2 ||
          actual.notes.length >= wanted.notes.length
        )
          return false
        wanted.params.density = actual.params.density
      } else {
        if (!(actual.gain < wanted.gain || actual.params.dynamics < wanted.params.dynamics)) return false
        wanted.gain = actual.gain
        wanted.params.dynamics = actual.params.dynamics
      }
      wanted.notes = actual.notes
    } else if (value === 'higher' || value === 'lower') {
      if (value === 'higher' ? after.bpm <= before.bpm : after.bpm >= before.bpm) return false
      target.bpm = after.bpm
    } else if (key.includes('.')) {
      const [id, field] = key.split('.')
      part(target, id)[field] = value
    } else target[key] = value
  }
  return equal(target, after)
}
const { model, extraBody } = config.llm
const results = []
for (const [request, expected] of cases) {
  const session = new Session()
  session.setTake(demoTake())
  session.edit(BASS_AND_DRUMS)
  const before = structuredClone(session.arr)
  // A temporary solo audition is valid playback, but is different from
  // leaving a track soloed in the mixer. Keep both outcomes visible.
  const playback = []
  const engine = {
    scheduler: { queued: [], playing: true },
    async startAudio() {},
    emit() {},
    startLesson({ tracks }) {
      playback.push({ preview: tracks.map((t) => t.id) })
    },
    play() {
      this.scheduler.playing = true
      playback.push('play')
    },
    stop() {
      this.scheduler.playing = false
      playback.push('stop')
    },
    record() {
      playback.push('record')
    },
  }
  const agent = new Agent(new Controller(session, engine))
  const setupEntries = session.log.length
  let rejectedCalls = 0
  const run = agent.c.run.bind(agent.c)
  agent.c.run = async (...args) => {
    const outcomes = await run(...args)
    rejectedCalls += outcomes.filter((result) => !result.ok).length
    return outcomes
  }
  // Match the local server's generation settings. Transport failures stop the
  // run so a missing model cannot earn credit for a no-change expectation.
  agent.ask = async (body) => {
    const response = await fetch('http://127.0.0.1:1234/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({ model, max_tokens: 1200, temperature: 0.2, ...body, ...extraBody }),
    })
    if (!response.ok) throw Error('LM Studio returned ' + response.status)
    const result = await response.json()
    if (result.model !== model) throw Error('Unexpected model: ' + result.model)
    return result.choices[0].message
  }
  const outcome = await agent.model(request, {
    epoch: session.epoch,
    abort: new AbortController(),
    group: 'eval',
  })
  const pass = matches(before, session.arr, expected)
  const changes = equal(before, session.arr) ? [] : session.log.slice(setupEntries).map((x) => x.label)
  results.push({
    request,
    expected,
    changes,
    playback,
    rejectedCalls,
    agentError: Boolean(outcome.error),
    pass,
  })
  console.log(pass ? 'pass' : 'FAIL', request, changes)
}
const passed = results.filter((r) => r.pass).length
const report = { model, date: new Date().toISOString(), passed, total: results.length, results }
await writeFile(new URL('./results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n')
console.log(model, passed, '/', results.length)
