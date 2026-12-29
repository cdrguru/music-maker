// Recording a voice with the band: the names and timing worked out here, and how it is asked for. The sound itself is checked in the browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import { able, AUDIO, extension, fileName, lag, clock } from '../../public/parlor/js/take.js'
import '../../public/parlor/js/packs.js'
import { read, TOOLS } from '../../public/parlor/js/mate.js'

test('the best kind of file this browser can make, or none', () => {
  const was = globalThis.MediaRecorder
  delete globalThis.MediaRecorder
  assert.equal(able(AUDIO), null)
  globalThis.MediaRecorder = { isTypeSupported: (t) => t === 'audio/webm' }
  assert.equal(able(AUDIO), 'audio/webm')
  globalThis.MediaRecorder = { isTypeSupported: () => true }
  assert.match(able(AUDIO), /mp4a/)
  if (was) globalThis.MediaRecorder = was
  else delete globalThis.MediaRecorder
  assert.equal(extension('audio/mp4'), 'm4a')
  assert.equal(extension('audio/webm;codecs=opus'), 'webm')
  assert.equal(extension('video/mp4;codecs=avc1'), 'mp4')
})
test('a file name anyone can read, on any computer', () => {
  assert.equal(
    fileName('Hark! The Herald Angels Sing', 'with me', 'audio/mp4'),
    'Hark The Herald Angels Sing, with me.m4a',
  )
  assert.equal(fileName('a/b\\c:d*?"<>|', '', 'video/webm'), 'a b c d.webm')
  assert.equal(fileName('...', '', 'audio/mp4'), 'Calliope.m4a')
})
test('the band waits for the voice: the way out, the way in, and never a silly number', () => {
  assert.ok(Math.abs(lag({ output: 0.03, base: 0.01, input: 0.01 }) - 0.046) < 1e-9)
  assert.ok(lag({ base: 0.01 }) > 0.02 && lag({ base: 0.01 }) < 0.08)
  assert.equal(lag({ output: 9 }), 0.5)
  assert.ok(lag({}) >= 0 && Number.isFinite(lag({ output: NaN, input: undefined })))
})
test('time as people read it', () => {
  assert.equal(clock(5.9), '0:05')
  assert.equal(clock(125), '2:05')
})
test('asked for in plain words', () => {
  const song = {
      singing: true,
      simple: true,
      lesson: 'Silent Night',
      playing: true,
      playing_parts: ['keys'],
    },
    one = (t, x = song) => {
      const r = read(t, x)
      assert.equal(r?.length, 1, `${t} ${JSON.stringify(r)}`)
      return r[0]
    }
  for (const t of [
    'record me',
    'record my voice',
    'Kai, record me singing',
    'record us',
    'I want to record myself',
    'sing it and keep it',
    'can you record my singing',
    'record this song',
    'record us singing this',
  ])
    assert.deepEqual(one(t), { name: 'record_voice', args: {} }, t)
  for (const t of ['how do I record my voice', 'how can I record myself'])
    assert.match(one(t).args.reply, /Record/, t)
  assert.match(one('record a loop').args.reply, /Studio/)
  assert.equal(one('record a loop', { playing_parts: [] }).name, 'loop')
  assert.ok(TOOLS.find((t) => t.name === 'record_voice'))
})
