// Real local speech with Calliope: a recorded voice asks Kai something, and Kai must answer out loud, not only in writing.
import { start, checker, ROOT, speechReady, until } from './lib.mjs'
const c = checker('kai-speech'),
  a = await start({
    port: 4777,
    speech: true,
    mic: `${ROOT}/tests/browser/fixtures/ask-kai.wav`,
    path: '/parlor/',
    ready: () => window.parlor,
  }),
  p = a.page
try {
  await speechReady(p)
  await until(p, () => parlor.speech.voiced)
  await p.click('#cover button:last-of-type')
  await until(p, () => parlor.engine.ctx?.state === 'running' && document.getElementById('cover').hidden)
  await p.evaluate(() => {
    window.log = []
    window.peak = 0
    const e = parlor.engine,
      m = e.ctx.createAnalyser(),
      b = new Float32Array(1024)
    e.voiceGain.connect(m)
    setInterval(() => {
      m.getFloatTimeDomainData(b)
      for (const v of b) peak = Math.max(peak, Math.abs(v))
    }, 15)
    parlor.speech.addEventListener('heard', (x) => log.push(['heard', x.detail.text]))
    parlor.speech.addEventListener('talking', (x) => log.push(['talking', x.detail]))
  })
  await p.click('#s-kai')
  await until(p, () => log.some((x) => x[0] === 'heard'), null, 40000)
  c.ok(
    await p.evaluate(() => /owl/i.test(log.find((x) => x[0] === 'heard')[1])),
    'she hears the question',
    await p.evaluate(() => log[0]),
  )
  await until(p, () => log.some((x) => x[0] === 'talking' && !x[1]), null, 20000)
  const r = await p.evaluate(() => [peak, document.getElementById('s-say').textContent])
  c.ok(r[0] > 0.05 && /owl/i.test(r[1]), 'and answers out loud', r)
  c.ok(!a.errors.length, 'no page errors', a.errors)
} catch (e) {
  c.ok(false, `stopped early: ${e.message.split('\n')[0]}`)
} finally {
  c.done()
  await a.close()
  process.exit()
}
