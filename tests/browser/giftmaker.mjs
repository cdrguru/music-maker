// The Gift Maker in a real browser: a card made, kept, reopened from its draft, previewed and saved, at desktop size in Chrome and phone size in Safari's engine.
// Every request the page makes is written down, to show that making a card sends nothing. The band's piece is recorded from the app's own sound.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { webkit } from 'playwright'
import { silent, start, checker, OUT } from './lib.mjs'

const c = checker('giftmaker'),
  a = await start({ port: 4781, path: '/parlor/', ready: () => window.parlor })
const phones = await silent(webkit.launch())
// A drawn picture, larger than the card needs, so the shrinking is tried too.
const picture = path.join(a.sessions, 'us.png')
fs.writeFileSync(
  picture,
  Buffer.from(
    await a.page.evaluate(() => {
      const c = document.createElement('canvas'),
        x = c.getContext('2d')
      c.width = 2400
      c.height = 1600
      const g = x.createLinearGradient(0, 0, 0, 1600)
      g.addColorStop(0, '#27356b')
      g.addColorStop(0.6, '#f08a5a')
      g.addColorStop(0.62, '#2b4a7a')
      g.addColorStop(1, '#16274d')
      x.fillStyle = g
      x.fillRect(0, 0, 2400, 1600)
      x.fillStyle = '#ffe2a8'
      x.beginPath()
      x.arc(1200, 900, 230, Math.PI, 0)
      x.fill()
      return c.toDataURL('image/png').split(',')[1]
    }),
    'base64',
  ),
)
const opened = async (p) => {
  await p.goto(`${a.url}/parlor/`)
  await p.waitForFunction(() => window.parlor)
  await p.click('#cover button:last-of-type')
  await p.waitForFunction(
    () => parlor.engine.ctx?.state === 'running' && document.getElementById('cover').hidden,
  )
}
const show = (p) =>
  p.evaluate(async () => {
    const { openGiftMaker } = await import('./js/giftmaker.js')
    window.maker = await openGiftMaker(parlor.room, {})
  })
// Nothing may stick out of the window sideways, and every control must be big enough for a fingertip.
const fits = (p) =>
  p.evaluate(() => {
    const d = document.getElementById('gift-maker'),
      out = []
    for (const e of d.querySelectorAll('button, input:not([hidden]), textarea')) {
      const r = e.getBoundingClientRect()
      if (!r.width) continue
      if (r.height < 44 || r.left < -1 || r.right > innerWidth + 1)
        out.push(
          `${e.textContent || e.placeholder}: ${Math.round(r.left)} to ${Math.round(r.right)}, ${Math.round(r.height)} high`,
        )
    }
    if (d.scrollWidth > d.clientWidth + 1) out.push('scrolls sideways')
    return out
  })

async function run(name, ctx, size) {
  const p = await ctx.newPage(),
    sent = [],
    bad = []
  p.setDefaultTimeout(12000)
  p.on('pageerror', (e) => bad.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' && !/50[0-9]|status of 4/.test(m.text())) bad.push(m.text())
  })
  await opened(p)
  await show(p)
  p.on('request', (r) => sent.push(`${r.method()} ${r.url().slice(0, 90)}`))
  const press = (t) => p.click(`#gift-maker button:text-is("${t}")`),
    shot = (n) => p.screenshot({ path: `${OUT}/gift-${size}-${n}.png` }),
    small = []
  await p.fill('#gift-maker input[type=text]', 'Robin')
  await press('Birthday')
  await press('I am thankful')
  small.push(...(await fits(p)))
  await shot('who')
  await press('Next')
  const first = await p.inputValue('#gift-maker textarea')
  await press('Try another')
  const second = await p.inputValue('#gift-maker textarea')
  c.ok(
    /Robin/.test(first) && first !== second,
    `${name}: a poem with the name in it, and another when asked`,
    first.split('\n')[4],
  )
  await press('Song words')
  c.ok(/Chorus/.test(await p.inputValue('#gift-maker textarea')), `${name}: song words have a chorus`)
  await p.fill('#gift-maker textarea', 'My own line <b>here</b>')
  await press('A poem')
  await press('Bring mine back')
  c.ok(
    (await p.inputValue('#gift-maker textarea')) === 'My own line <b>here</b>',
    `${name}: words of your own are never lost to a new poem`,
  )
  await press('Try another')
  await p.fill('#gift-maker input[type=text]', 'Sam')
  small.push(...(await fits(p)))
  await shot('words')
  await press('Next')
  await p.setInputFiles('#gift-maker input[accept="image/*"]', picture)
  await p.waitForSelector('#gift-maker .g-thumb')
  const before = await p.evaluate(() => {
      parlor.room.session.edit([{ op: 'set_tempo', bpm: 111 }])
      return JSON.stringify(parlor.room.arr)
    }),
    t0 = Date.now()
  await press('Cheerful')
  await p.waitForFunction(() => parlor.engine.level('master') > 0.01)
  small.push(...(await fits(p)))
  await shot('music')
  const heard = Date.now() - t0
  await press('See the card')
  c.ok(
    await p.isDisabled('#gift-maker button:text-is("Save the card")'),
    `${name}: you can go on while the music plays in`,
    `sound after ${heard} ms`,
  )
  await p.waitForFunction(() => !maker.recording, null, { timeout: 60000 })
  await p.waitForFunction(() => maker.card?.querySelector('audio')?.duration > 5)
  const card = await p.evaluate(() => {
    const r = maker.card,
      m = r.querySelector('audio')
    return {
      title: r.querySelector('h1').textContent,
      to: r.querySelector('.g-to').textContent,
      from: r.querySelector('.g-from').textContent,
      words: r.querySelector('.g-words').textContent.split('\n').length,
      picture: r.querySelector('img').naturalWidth,
      seconds: Math.round(m.duration * 10) / 10,
      note: document.querySelector('#gift-maker .g-note').textContent,
      playing: parlor.room.playing,
    }
  })
  c.ok(
    card.title === 'Happy Birthday' &&
      card.to === 'for Robin' &&
      card.from === 'Sam' &&
      card.words >= 9 &&
      card.picture === 1600 &&
      card.seconds > 20 &&
      !card.playing,
    `${name}: the preview has the words, the picture and the band's piece`,
    card,
  )
  c.ok(
    (await p.evaluate(() => JSON.stringify(parlor.room.arr))) === before,
    `${name}: what was in the room before is back`,
  )
  small.push(...(await fits(p)))
  await shot('card')
  // Closed, the page loaded again, and the card opened from its draft alone.
  await press('Close')
  await p.waitForFunction(() => !document.getElementById('gift-maker'))
  p.removeAllListeners('request')
  await opened(p)
  p.on('request', (r) => sent.push(`${r.method()} ${r.url().slice(0, 90)}`))
  await show(p)
  await press('Birthday, for Robin')
  await p.waitForFunction(() => maker.card?.querySelector('audio')?.duration > 5)
  await shot('draft')
  c.ok(
    await p.evaluate(
      () =>
        maker.card.querySelector('h1').textContent === 'Happy Birthday' &&
        maker.card.querySelector('img').naturalWidth > 0,
    ),
    `${name}: the draft opens again after the page is closed, music and picture included`,
  )
  const [d] = await Promise.all([p.waitForEvent('download'), press('Save the card')]),
    file = path.join(OUT, `card-${size}.html`)
  await d.saveAs(file)
  const html = fs.readFileSync(file, 'utf8')
  c.ok(
    d.suggestedFilename() === 'Card for Robin.html' &&
      /default-src 'none'/.test(html) &&
      !/<script|https?:/.test(html),
    `${name}: saved as one file with no scripts and no addresses in it`,
    `${(html.length / 1e6).toFixed(1)} MB`,
  )
  const away = sent.filter(
    (s) =>
      !/ (blob|data):/.test(s) &&
      !/GET http:\/\/127\.0\.0\.1:4781\/(parlor\/(js|fonts)\/|api\/health)/.test(s),
  )
  c.ok(away.length === 0, `${name}: nothing was sent while making, previewing or saving`, {
    requests: [...new Set(sent.filter((s) => !/ (blob|data):/.test(s)))],
    away,
  })
  const q = await ctx.newPage(),
    asked = []
  q.on('request', (r) => {
    if (!/^(file|data|blob):/.test(r.url())) asked.push(r.url())
  })
  await q.goto(pathToFileURL(file).href)
  await q.waitForFunction(
    () =>
      document.querySelector('audio')?.duration > 5 && document.querySelector('img').naturalWidth > 0,
  )
  await q.screenshot({ path: `${OUT}/gift-${size}-file.png`, fullPage: true })
  c.ok(
    asked.length === 0 &&
      (await q.evaluate(
        () =>
          document.fonts.check('40px Limelight') &&
          [...document.fonts].some((f) => f.status === 'loaded'),
      )),
    `${name}: the saved file opens from disk with its picture, music and lettering`,
  )
  c.ok(small.length === 0, `${name}: every control fits the window and a fingertip`, small)
  c.ok(bad.length === 0, `${name}: no errors`, bad)
  await ctx.close()
}
try {
  await Promise.all([
    run(
      'Desktop',
      await a.ctx
        .browser()
        .newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }),
      '1440',
    ),
    run(
      'Phone',
      await phones.newContext({
        viewport: { width: 390, height: 664 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
        acceptDownloads: true,
      }),
      '390',
    ),
  ])
} finally {
  await phones.close()
  await a.close()
}
c.done()
