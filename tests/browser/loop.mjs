// Singing or rapping into the loop recorder, with a recorded voice in place of the microphone.
import { start, levels, until, checker, ROOT } from './lib.mjs'
const c = checker('loop'),
  a = await start({ port: 4775, mic: `${ROOT}/tests/browser/fixtures/steady-voice.wav` }),
  p = a.page
try {
  await p.click('#demo')
  await until(p, () => musicmaker.engine.running)
  // A sung or rapped loop, from the same recorded voice through the musical input.
  await p.evaluate(async () => {
    const d = (await navigator.mediaDevices.enumerateDevices()).find((x) => x.kind === 'audioinput')
    await musicmaker.engine.openInput(d.deviceId)
  })
  c.ok(await p.evaluate(() => !document.getElementById('monitor').checked), 'monitoring starts off')
  await p.click('#add-loop')
  await until(p, () => musicmaker.session.arr.loops.length, null, 40000)
  const L = await p.evaluate(() => {
    const l = musicmaker.session.arr.loops[0],
      b = musicmaker.engine.buffers.get(l.id),
      d = b.getChannelData(0)
    let m = 0
    for (const v of d) m = Math.max(m, Math.abs(v))
    return { s: b.duration, m, id: l.id }
  })
  c.ok(
    Math.abs(L.s - (16 * 60) / 90) < 0.05 && L.m > 0.01,
    'the mic loop is one pass long and not silent',
    L,
  )
  const lv = await levels(p, 1500, ['master'])
  c.ok(lv.master > 0.01, 'playing with the loop in', lv)
  await p.click('#panic')
  await p.waitForTimeout(500)
  const q = await levels(p, 500, ['master'])
  c.ok(q.master < 1e-4, 'silent after All notes off', q)
  c.ok(!a.errors.length, 'no page errors', a.errors)
} catch (e) {
  c.ok(false, `stopped early: ${e.message.split('\n')[0]}`)
} finally {
  c.done()
  await a.close()
  process.exit()
}
