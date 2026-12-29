// Run against the local studio with node tests/browser/first-jam.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (r.url().endsWith('/api/chat')) errors.push('Model called during jam')
  })
  await page.goto('http://127.0.0.1:4747/')
  await page.click('#own')
  await page.waitForFunction(() => musicmaker.engine.running)
  const beat = (b) => page.waitForFunction((v) => musicmaker.engine.beatNow() >= v, b)
  const level = (id) => page.evaluate((id) => musicmaker.engine.level(id), id)
  const key = page.keyboard
  const takes = []
  for (const chords of [
    ['adg', 'fhk', 'adg', 'gjl'],
    ['sfh', 'sfh', 'sfh', 'sfh'],
  ]) {
    await page.click('#record')
    await page.waitForFunction(() => musicmaker.engine.scheduler.rec !== null)
    for (const [i, chord] of chords.entries()) {
      await beat(4 * i + (takes.length && i % 2 ? 1.5 : 0.05))
      for (const k of chord) await key.down(k)
      await page.waitForTimeout(280)
      assert((await level('live')) > 0.001 && (await level('master')) > 0.001)
      for (const k of chord) await key.up(k)
    }
    await beat(16.8)
    const take = await page.evaluate(() => {
      const { arr } = musicmaker.session
      return [
        arr.take.bars,
        arr.take.notes.length,
        ...arr.tracks.map((t) => t.notes.map((n) => [n.pitch, n.start, n.vel])),
      ]
    })
    assert.deepEqual(take.slice(0, 2), [4, 12])
    takes.push(take)
    await beat(20.2)
    for (const id of ['bass', 'drums'])
      await page.waitForFunction((id) => musicmaker.engine.level(id) > 0.001, id, { timeout: 3000 })
    console.log(
      '4 bars',
      take.slice(2).map((t) => t.slice(0, 2)),
    )
  }
  for (const i of [2, 3]) assert.notDeepEqual(takes[0][i], takes[1][i])
  await page.fill('#say', 'drop the drums')
  const expected = await page.evaluate(() => musicmaker.engine.scheduler.nextBarBeat())
  await key.press('Enter')
  assert.equal(await page.evaluate(() => musicmaker.engine.scheduler.queued.at(-1)?.beat), expected)
  await key.down('k')
  await page.waitForTimeout(100)
  assert((await level('live')) > 0.001)
  await beat(expected - 0.12)
  const before = await level('drums')
  await beat(expected + 0.12)
  const after = await level('drums')
  console.log({ expected, before, after, bass: await level('bass') })
  assert(before > 0.00001 && after < 0.00001)
  await page.waitForFunction(() => musicmaker.engine.level('bass') > 0.001)
  await page.click('#stop')
  await page.waitForTimeout(400)
  assert((await level('master')) < 0.00001)
  await key.up('k')
  assert.deepEqual(errors, [])
  console.log('Stop silent with key held. No model calls or page errors.')
} finally {
  await browser.close()
}
