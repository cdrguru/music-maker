// The real local model and real local speech, with a recorded voice in place of the microphone.
import { start, until, checker, arr, ROOT, speechReady } from './lib.mjs'
const c = checker('speech'),
  a = await start({
    port: 4773,
    speech: true,
    llm: null,
    mic: `${ROOT}/tests/browser/fixtures/spoken-request.wav`,
  }),
  p = a.page
try {
  await speechReady(p)
  await p
    .click('#recheck', { force: true })
    .catch(() => p.evaluate(() => document.getElementById('recheck').click()))
  await until(p, () => musicmaker.agent.status.stt.state === 'ready')
  const mode = await p.evaluate(() => musicmaker.agent.mode)
  c.ok(
    mode === 'model',
    'a real local model is connected',
    await p.evaluate(() => musicmaker.agent.status.llm),
  )
  await p.click('#demo')
  await p.evaluate(() => {
    window.log = []
    const v = musicmaker.voice
    v.addEventListener('heard', (e) => log.push(['heard', e.detail.text]))
    v.addEventListener('state', (e) => log.push(['state', e.detail]))
    v.addEventListener('spoke', (e) => log.push(['spoke', e.detail.text, e.detail.seconds]))
    musicmaker.agent.addEventListener('reply', (e) => log.push(['reply', e.detail]))
  })
  await p.click('#hands')
  await until(p, () => log.some((x) => x[0] === 'heard'), null, 40000)
  const heard = await p.evaluate(() => log.find((x) => x[0] === 'heard')[1])
  c.ok(/upright bass/i.test(heard) && /drummer/i.test(heard), 'speech became text on this Mac', heard)
  await until(p, () => log.some((x) => x[0] === 'reply' && !x[1].cancelled), null, 90000)
  const r = await p.evaluate(() => log.find((x) => x[0] === 'reply' && !x[1].cancelled)[1]),
    s = await arr(p)
  c.ok(r.from === 'model' && !r.error, 'the reply came from the model', r)
  c.ok(
    ['bass', 'drums'].every((x) => s.tracks.some((t) => t.id === x)),
    'the model added bass and drums',
    s.tracks.map((t) => t.instrument),
  )
  await until(p, () => musicmaker.voice.speaking, null, 20000)
    .then(() => c.ok(true, 'the reply is spoken'))
    .catch(() => p.evaluate(() => log).then((l) => c.ok(false, 'the reply is spoken', l)))
  const n = await p.evaluate(() => log.filter((x) => x[0] === 'heard').length)
  await p.waitForTimeout(700)
  c.ok(await p.evaluate(() => !musicmaker.voice.utter), 'the mic is ignored while it speaks', n)
  await p.click('#hush')
  c.ok(await p.evaluate(() => !musicmaker.voice.speaking), 'Stop talking cuts it off')
  if (await p.evaluate(() => musicmaker.voice.handsFree)) await p.click('#hands')
  c.ok(await p.evaluate(() => !musicmaker.voice.stream), 'Hands-free off closes the mic')
  const ask = async (t) => p.evaluate((t) => musicmaker.agent.send(t), t)
  await p.evaluate(() => {
    musicmaker.voice.muted = true
  })
  const b0 = JSON.stringify((await arr(p)).tracks.find((t) => t.id === 'bass').notes),
    d0 = (await arr(p)).tracks.find((t) => t.id === 'drums').notes.length,
    t0 = Date.now(),
    r2 = await ask(
      'Keep the bass, make the drums half as busy, and bring in soft strings on the last two bars.',
    ),
    z = await arr(p)
  c.ok(
    JSON.stringify(z.tracks.find((t) => t.id === 'bass').notes) === b0 &&
      z.tracks.find((t) => t.id === 'drums').notes.length < d0 * 0.7 &&
      z.tracks.find((t) => t.id === 'strings')?.notes.every((n) => n.start >= 7.9),
    `the model made only the asked changes, in ${((Date.now() - t0) / 1000).toFixed(1)} s`,
    r2,
  )
  const r3 = await ask('What did you play over the second chord? Show me slowly.')
  c.ok(await p.evaluate(() => !!musicmaker.controller.lesson), 'the model started the lesson', r3)
  await p.evaluate(() => musicmaker.controller.restore())
  c.ok(!a.errors.length, 'no page errors', a.errors)
} catch (e) {
  c.ok(
    false,
    `stopped early: ${e.message.split('\n')[0]} ${e.stack.split('\n').find((l) => l.includes('speech.mjs')) ?? ''}`,
  )
} finally {
  c.done()
  await a.close()
  process.exit()
}
