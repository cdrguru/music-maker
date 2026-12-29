// Nothing overlaps, spills or hides at common window sizes. Saves screenshots to tests/browser/out.
import { start, checker, say, OUT } from './lib.mjs'
const c = checker('layout'),
  a = await start({ port: 4774 }),
  p = a.page
try {
  await p.click('#demo')
  await say(p, 'Give me a warm upright bass and a light jazz drummer.')
  await say(p, 'bring in soft strings on the last two bars')
  for (const [w, h] of [
    [1920, 1080],
    [1440, 900],
    [1280, 720],
    [1024, 768],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    await p.waitForTimeout(500)
    await p.screenshot({ path: `${OUT}/layout-${w}.png` })
    const bad = await p.evaluate(() => {
      const out = []
      if (document.documentElement.scrollWidth > innerWidth) out.push('page is wider than the window')
      const R = (e) => e.getBoundingClientRect()
      for (const id of [
        'record',
        'play',
        'stop',
        'panic',
        'chord',
        'now-next',
        'undo',
        'export',
        'hands',
        'ptt',
        'say',
        'keys',
        'band-btn',
        'devices-btn',
      ]) {
        const r = R(document.getElementById(id))
        if (!r.width || r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
          out.push(`${id} is off screen`)
      }
      for (const g of ['.top', '.now', '.talk > header', '.mic']) {
        const k = [...document.querySelectorAll(`${g} button, ${g} select, ${g} input`)]
          .map((e) => [e, R(e)])
          .filter(([, r]) => r.width)
        k.forEach(([x, r], i) =>
          k.slice(i + 1).forEach(([y, q]) => {
            if (
              r.left < q.right - 1 &&
              q.left < r.right - 1 &&
              r.top < q.bottom - 1 &&
              q.top < r.bottom - 1
            )
              out.push(`${x.id || x.textContent} overlaps ${y.id || y.textContent}`)
          }),
        )
      }
      const roll = R(document.querySelector('.roll'))
      if (roll.height < 180) out.push(`piano roll only ${Math.round(roll.height)} px high`)
      if (R(document.getElementById('log')).height < 55) out.push('conversation is squeezed')
      return out
    })
    c.ok(!bad.length, `${w} by ${h}`, bad)
  }
} catch (e) {
  c.ok(false, `stopped early: ${e.message.split('\n')[0]}`)
} finally {
  c.done()
  await a.close()
  process.exit()
}
