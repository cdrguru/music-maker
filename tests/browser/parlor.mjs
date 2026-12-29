// Calliope in a real browser: the Sing screen at phone size, every control in the Studio , a jam, loops, lessons, and the one-file gift opened from disk with no network.
// Sections run side by side. Name one or more to run only those: node tests/browser/parlor.mjs piano gift
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { webkit } from 'playwright'
import { CAROLS } from '../../public/parlor/js/lessons.js'
import { silent, start, checker, OUT, ROOT } from './lib.mjs'

// The test clock predates the two January additions. The program also
// shows four action cards alongside the songs.
const decemberSongs = 12 + CAROLS.length
const c = checker('parlor'),
  a = await start({
    port: +(process.env.PARLOR_PORT ?? 4776),
    path: '/parlor/',
    ready: () => window.parlor,
  })
// Carols lead the program only in their season, so every page here opens on a day in December, whatever the date is. A check can ask for another day.
const calendar = (day) => {
  const off = new Date(`${day}T12:00:00`) - Date.now(),
    Real = Date
  globalThis.Date = class extends Real {
    constructor(...x) {
      if (x.length) super(...x)
      else super(Real.now() + off)
    }
    static now() {
      return Real.now() + off
    }
  }
}
const dated = async (launch) => {
  const b = await launch,
    make = b.newContext.bind(b)
  b.newContext = async ({ day = '2026-12-20', ...o } = {}) => {
    const x = await make(o)
    await x.addInitScript(calendar, day)
    return x
  }
  return b
}
await dated(a.ctx.browser())
const helpers = () => {
  window.wait = (ms) => new Promise((r) => setTimeout(r, ms))
  // What comes out of the app, both sides, for a while.
  window.hear = async (ms, node = parlor.engine.meter) => {
    const { ctx } = parlor.engine,
      split = ctx.createChannelSplitter(2),
      side = [[], []],
      recs = [0, 1].map((i) => {
        const r = new AudioWorkletNode(ctx, 'mm-recorder')
        split.connect(r, i)
        r.connect(ctx.destination)
        r.port.onmessage = ({ data }) => side[i].push(data.pcm)
        return r
      })
    node.connect(split)
    await wait(ms)
    node.disconnect(split)
    recs.forEach((r) => r.disconnect())
    return side.map((x) => {
      const out = new Float32Array(x.reduce((n, p) => n + p.length, 0))
      let at = 0
      for (const p of x) {
        out.set(p, at)
        at += p.length
      }
      return out
    })
  }
  window.rms = (x, a = 0, b = 1) => {
    const i = Math.floor(x.length * a),
      j = Math.floor(x.length * b)
    let s = 0
    for (let k = i; k < j; k++) s += x[k] * x[k]
    return Math.sqrt(s / Math.max(1, j - i))
  }
  window.sharp = (x) => {
    let d = 0,
      s = 1e-9
    for (let k = 1; k < x.length; k++) {
      d += (x[k] - x[k - 1]) ** 2
      s += x[k] * x[k]
    }
    return Math.sqrt(d / s)
  } // more treble, higher number
  window.tone = (x, hz) => {
    let a = 0,
      b = 0
    for (let k = 0; k < x.length; k++) {
      const t = (2 * Math.PI * hz * k) / 48000
      a += x[k] * Math.cos(t)
      b += x[k] * Math.sin(t)
    }
    return Math.hypot(a, b) / x.length
  }
  window.steps = (x, n) => Array.from({ length: n }, (_, i) => rms(x, i / n, (i + 1) / n))
  window.rise = (v) =>
    v.reduce((s, x, i) => s + (i ? Math.max(0, x - v[i - 1]) : 0), 0) /
    (v.reduce((s, x) => s + x, 0) / v.length) // how much it swells back up
  window.ratio = (v) => Math.max(...v) / (Math.min(...v) + 1e-6)
  window.note = async (pitches, hold, vel = 90) => {
    for (const p of pitches) parlor.engine.liveOn(`t:${p}`, p, vel, performance.now())
    await wait(hold)
    for (const p of pitches) parlor.engine.liveOff(`t:${p}`, performance.now())
  }
  window.quiet = async () => {
    parlor.engine.panic()
    await wait(420)
  }
  // Plays chords against the app's clock, one per bar.
  window.follow = (chords) => {
    clearInterval(window.player)
    let last = null
    window.player = setInterval(() => {
      const e = parlor.engine,
        s = e.scheduler
      if (!s.playing) return
      const bpb = parlor.room.arr.bpb,
        k = Math.floor((e.beatNow() - s.timeline.at(-1).origin) / bpb + 0.01)
      if (k === last || k < 0) return
      if (last !== null) for (const p of window.down ?? []) e.liveOff(`f:${p}`, performance.now())
      last = k
      window.down = chords[k % chords.length]
      for (const p of window.down) e.liveOn(`f:${p}`, p, 84, performance.now())
    }, 6)
  }
  window.unfollow = () => {
    clearInterval(window.player)
    for (const p of window.down ?? []) parlor.engine.liveOff(`f:${p}`, performance.now())
    window.down = []
  }
}
async function open(size = { width: 1440, height: 900 }) {
  const x = await a.ctx
      .browser()
      .newContext({ viewport: size, acceptDownloads: true, permissions: ['microphone'] }),
    p = await x.newPage()
  p.on('pageerror', (e) => a.errors.push(e.message))
  p.setDefaultTimeout(9000)
  await p.addInitScript(a.fakeMidi)
  await p.addInitScript(helpers)
  await p.goto(`${a.url}/parlor/`)
  await enter(p)
  return p
}
// The Sing screen at one size, past the curtain, with the list of songs showing.
async function visit(size = { width: 1440, height: 900 }, more = {}) {
  const x = await a.ctx
      .browser()
      .newContext({ viewport: size, acceptDownloads: true, permissions: ['microphone'], ...more }),
    p = await x.newPage()
  p.on('pageerror', (e) => a.errors.push(e.message))
  p.setDefaultTimeout(9000)
  await p.addInitScript(helpers)
  await p.goto(`${a.url}/parlor/`)
  await p.waitForFunction(() => window.parlor)
  await p.click('#cover button:last-of-type')
  await p.waitForFunction(
    () => parlor.engine.ctx?.state === 'running' && document.getElementById('cover').hidden,
  )
  if (await p.isVisible('#s-pick')) await p.click('#s-pick')
  return p
}
const enter = async (p) => {
  await p.waitForFunction(() => window.parlor)
  await p.click('#cover button:last-of-type')
  await p.waitForFunction(
    () => parlor.engine.ctx?.state === 'running' && document.getElementById('cover').hidden,
  )
  if (await p.isVisible('#s-pick')) await p.click('#s-pick')
  if (await p.isVisible('#s-studio')) await p.click('#s-studio')
}
const seg = (p, id, text) => p.click(`#${id} button:text-is("${text}")`)
const slide = (p, sel, v) =>
  p.locator(sel).evaluate((e, v) => {
    e.value = v
    e.dispatchEvent(new Event('input', { bubbles: true }))
    e.dispatchEvent(new Event('change', { bubbles: true }))
  }, v)
const C = [
  [48, 64, 67, 72],
  [43, 62, 67, 71],
  [45, 60, 64, 69],
  [41, 60, 65, 69],
]

const sections = {
  // Take me back: one answer to a playing scene, changes that keep the original, and a control interface that tells the truth.
  // A long request in everyday words, on a phone: heavy music, their words back to them, and the real song one tap away.
  async metal() {
    const x = await a.ctx
        .browser()
        .newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }),
      p = await x.newPage()
    p.on('pageerror', (e) => a.errors.push(e.message))
    p.setDefaultTimeout(9000)
    await x.route(/spotify\.com/, (r) => r.fulfill({ body: 'spotify' }))
    await p.addInitScript(helpers)
    await p.goto(`${a.url}/parlor/`)
    await p.waitForFunction(() => window.parlor)
    await p.tap('#cover button:last-of-type')
    await p.waitForFunction(() => document.getElementById('cover').hidden)
    await p.tap('#s-back-to')
    await p.fill(
      '#a-text',
      'I want to play Inner Sandman from Metallica and go back to the 1990s at a mosh pit I used to go to with my best friend',
    )
    await p.tap('#a-form button')
    await p.waitForFunction(() => parlor.room.playing && parlor.engine.level('made-backing') > 0.01)
    const s = await p.evaluate(() => parlor.control.state()),
      words = await p.textContent('#s-words')
    c.ok(
      s.scene.title === 'Wall of amps' && s.bpm === 138,
      'Enter Sandman at a 1990s mosh pit opens a metal scene',
      [s.scene, s.bpm],
    )
    c.ok(
      /mosh pit/.test(words) && /Metallica/.test(words) && /your best friend/.test(words),
      'their own words come back',
      words,
    )
    c.ok(
      await p.evaluate(
        () =>
          ['made-lead', 'made-backing'].every(
            (id) => parlor.room.arr.tracks.find((t) => t.id === id).instrument === 'electric_guitar',
          ) && parlor.room.arr.tracks.find((t) => t.id === 'drums').params.style === 'metal',
      ),
      'two electric guitars and a heavy beat',
    )
    const link = p.locator('#s-words a'),
      b = await link.boundingBox(),
      stop = await p.locator('#s-play').boundingBox()
    c.ok(
      b &&
        b.height >= 43 &&
        b.x >= 0 &&
        b.x + b.width <= 390 &&
        b.y + b.height <= stop.y + 1 &&
        stop.y + stop.height <= 664,
      'the way to the real song fits on a phone, above Stop',
      [b, stop],
    )
    const [tab] = await Promise.all([x.waitForEvent('page'), link.tap()])
    await tab.waitForLoadState()
    c.ok(
      tab.url() === 'https://open.spotify.com/search/Enter%20Sandman%20Metallica',
      'it opens the song on Spotify',
      tab.url(),
    )
    c.ok(await p.evaluate(() => !parlor.room.playing), 'and her own music stops first')
    await tab.close()
    await p.bringToFront()
    const ring = await p.evaluate(async () => {
      const e = parlor.engine
      parlor.room.setInstrument('electric_guitar')
      await quiet()
      const f = async (hold) => {
          const h = hear(700, e.liveIn)
          await note([40], hold, 100)
          return steps((await h)[0], 14)
        },
        short = await f(150),
        long = await f(650)
      await quiet()
      e.liveOn('g1', 45, 100, performance.now())
      await wait(80)
      e.liveOn('g2', 52, 100, performance.now())
      await wait(120)
      e.liveOff('g1', performance.now())
      await wait(150)
      const h = hear(200, e.liveIn),
        left = rms((await h)[0])
      e.liveOff('g2', performance.now())
      await wait(200)
      const end = rms((await hear(200, e.liveIn))[0])
      return { short, long, left, end }
    })
    c.ok(
      Math.max(...ring.short.slice(8)) < Math.max(...ring.short) * 0.05 &&
        ring.long[9] > Math.max(...ring.long) * 0.4,
      'a guitar note stops when it is let go, and rings while it is held',
      ring,
    )
    c.ok(
      ring.left > 0.01 && ring.end < ring.left * 0.05,
      'letting go of one string leaves the other ringing',
      [ring.left, ring.end],
    )
    await x.close()
  },
  // What a singer asks for, on a phone: a verse, a note, a song picked, the truth about how it went, and three things to tap when she cannot do it.
  async singer() {
    const p = await touchPage(a.ctx.browser(), 390, 664),
      say = async (t) => {
        await p.evaluate((t) => parlor.mate.send(t), t)
        await p.waitForTimeout(150)
        return p.textContent('#s-say')
      },
      at = () =>
        p.evaluate(() => {
          const x = parlor.room.place()
          return {
            pass: x?.pass ?? null,
            beat: x?.beat ?? null,
            key: parlor.room.arr.shift ?? 0,
            title: parlor.room.arr.title,
            parts: parlor.room.band.map((t) => t.id).join(' '),
          }
        }),
      over = () => p.evaluate(() => document.getElementById('sing').scrollHeight - innerHeight),
      offers = () =>
        p.$$eval('#s-offers button', (l) => l.filter((b) => b.offsetParent).map((b) => b.textContent))
    await p.tap('#cover button:last-of-type')
    await began(p)
    if (await p.isVisible('#s-back')) await p.tap('#s-back')
    let l = await say('order me a pizza')
    let o = await offers()
    c.ok(/^I can't do that one/.test(l) && o.length === 3, 'a miss offers three things to tap', [l, o])
    await p.tap('#s-offers button:first-child')
    await p.waitForFunction(() => parlor.room.playing)
    c.ok(
      (await at()).title.startsWith(o[0]) && !(await offers()).length,
      'tapping one does it, and the offers go away',
      await at(),
    )
    await p.tap('#s-back')
    l = await say('play the song about the lighthouse')
    o = await offers()
    c.ok(
      /do not have that one yet/.test(l) && l.length < 190 && o.length === 3,
      'a song she does not have gets three to tap, not every title',
      l,
    )
    l = await say('add the choir')
    c.ok(
      /Pick a song first/.test(l) && (await offers()).length === 3,
      'a request that needs a song says so',
      l,
    )
    await p.tap('.card-song:has-text("Pick one for me")')
    await p.waitForFunction(() => parlor.room.playing)
    c.ok(
      /^How about .*\?/.test(await p.textContent('#s-say')),
      'Pick one for me starts a song',
      await p.textContent('#s-say'),
    )
    await say('play Silent Night')
    await p.waitForFunction(() => parlor.room.arr.title === 'Silent Night' && parlor.room.playing)
    c.ok((await over()) <= 0, 'the song screen still fits a phone', await over())
    await say('start at verse two')
    await p.waitForFunction(() => parlor.room.place()?.pass === 1)
    c.ok(
      /^Verse 2\b/.test(await p.textContent('#s-say')) &&
        (await p.getAttribute('#s-verses button.on', 'aria-label')) === 'Verse 2 again',
      'start at verse two',
    )
    await p.waitForFunction(() => /shepherds/.test(document.getElementById('s-words').textContent))
    await say('the last verse')
    await p.waitForFunction(() => parlor.room.place()?.pass === 2)
    c.ok(true, 'the last verse')
    await p.waitForFunction(() => parlor.room.place().beat > 7, null, { timeout: 12000 })
    await say('sing that verse again')
    await p.waitForFunction(
      () => {
        const x = parlor.room.place()
        return x.pass === 2 && x.beat < 6
      },
      null,
      { timeout: 6000 },
    )
    c.ok(true, 'that verse again goes back to its start')
    await p.tap('#s-verses button:text-is("1")')
    await p.waitForFunction(() => parlor.room.place()?.pass === 0)
    c.ok(true, 'and a tap on a verse goes to it')
    const was = await at()
    l = await say('that is too low for my voice')
    const now = await at()
    c.ok(
      now.key === was.key + 2 && now.parts === was.parts,
      'too low for my voice moves the key up and leaves the choir alone',
      [was, now, l],
    )
    l = await say('how did I sing')
    c.ok(
      /do not listen while you sing/.test(l) &&
        (await offers())[0] === 'Record me' &&
        (await over()) <= 0,
      'she says she does not listen, and offers Record',
      [l, await over()],
    )
    await p.tap('#s-offers button:first-child')
    c.ok(await p.isVisible('#take'), 'which opens the recorder')
    await p.click('#take button:text-is("Not now")')
    await say('stop')
    await p.evaluate(() => {
      window.posts = []
      const n = parlor.engine.node('demo', 'concert_grand'),
        f = n.post
      n.post = (m) => {
        if (m.kind === 'on') posts.push(m.pitch)
        return f.call(n, m)
      }
    })
    await p.tap('#s-note')
    await p.waitForFunction(() => posts.length)
    const loud = await p.evaluate(async () => rms((await hear(600))[0]))
    c.ok(
      (await p.evaluate(() => posts[0])) ===
        (await p.evaluate(() => parlor.room.lesson.notes[0].pitch)) &&
        /Your first note is A, on "Silent night/.test(await p.textContent('#s-say')) &&
        loud > 0.002,
      'My note plays the first note and names it',
      [await p.textContent('#s-say'), loud],
    )
    // Spoken: one tap is one request, and it is always answered. An open microphone still lets talk go by.
    const spoken = (text, once) =>
      p.evaluate(
        async ([text, once]) => {
          document.getElementById('s-say').textContent = '-'
          parlor.speech.once = once
          parlor.speech.emit('heard', { text, epoch: parlor.session.epoch })
          await wait(200)
          return document.getElementById('s-say').textContent
        },
        [text, once],
      )
    l = await spoken('did you feed the dog', true)
    c.ok(
      /I heard .did you feed the dog/.test(l) && (await offers()).length === 3,
      'after a tap, a request she does not understand is answered',
      l,
    )
    c.ok((await spoken('did you feed the dog', false)) === '-', 'without one, talk goes by')
    c.ok(
      /do not listen while you sing/.test(await spoken('how did I do', true)),
      'how did I do needs no name',
    )
    await p.context().close()
  },
  // The time of year: the same page on four days.
  // The birthday song with a name in it: from the card, by asking, and changed while the band plays.
  async birthday() {
    const p = await touchPage(a.ctx.browser(), 390, 664),
      now = () => p.innerText('#s-words'),
      line = (re) =>
        p.waitForFunction(
          (re) =>
            new RegExp(re).test(
              document.querySelector('#s-words .now-line')?.innerText.replace(/\s+/g, ' '),
            ),
          re,
          { timeout: 30000 },
        )
    await p.tap('#cover button:last-of-type')
    await began(p)
    await p.evaluate(() => parlor.mate.send('stop'))
    if (await p.isVisible('#s-back')) await p.tap('#s-back')
    await p.tap('.card-song:has-text("Happy Birthday")')
    c.ok(await p.isVisible('#birthday input'), 'the birthday card asks whose birthday it is')
    await p.fill('#birthday input', 'sam')
    await p.tap('#birthday button.on')
    await p.waitForFunction(() => parlor.room.playing)
    await line('dear Sam,')
    c.ok(true, 'the words say dear Sam')
    const at = await p.evaluate(() => parlor.engine.scheduler.timeline[0].origin)
    await p.evaluate(() => parlor.mate.send("it's for Aunt Rose"))
    await p.waitForTimeout(200)
    c.ok(
      (await p.evaluate(() => parlor.room.playing && parlor.engine.scheduler.timeline[0].origin)) ===
        at && /Aunt Rose/.test(await p.innerText('#s-say')),
      'a new name goes in while the band plays on',
    )
    await p.tap('#s-sheet')
    await p.waitForFunction(() => /Aunt\sRose/.test(document.getElementById('s-page').textContent))
    c.ok(true, 'the sheet music has the name too')
    await p.tap('#s-sheet')
    const fits = await p.evaluate(() =>
      [...document.querySelectorAll('.s-verse button')].every(
        (b) => b.getBoundingClientRect().right <= innerWidth,
      ),
    )
    c.ok(fits, 'the name button fits beside the others')
    await p.tap('#s-dear')
    await p.tap('#birthday button:has-text("No name")')
    await p.waitForTimeout(200)
    c.ok(
      !/Rose/.test(await p.evaluate(() => JSON.stringify(parlor.room.lesson.song.words))) &&
        !/Rose|Sam/.test(await p.evaluate(() => JSON.stringify(localStorage))),
      'the name comes out, and none was kept',
    )
    await p.tap('#s-back')
    await p.evaluate(() => parlor.mate.send('play Happy Birthday for Sam'))
    await p.waitForFunction(() => parlor.room.playing)
    await line('dear Sam,')
    c.ok(/dear Sam/.test((await now()).replace(/\s+/g, ' ')), 'asked for Sam, the words say dear Sam')
    await p.context().close()
  },
  async season() {
    for (const [day, first, style] of [
      ['2027-07-04', 'Old favorites', 'cozy'],
      ['2026-11-26', 'Carols', 'christmas'],
      ['2027-01-02', 'Carols', 'christmas'],
      ['2027-01-07', 'Old favorites', 'cozy'],
    ]) {
      const p = await touchPage(a.ctx.browser(), 390, 664, { day })
      await p.tap('#cover button:last-of-type')
      await began(p)
      const l = await p.$$eval('#s-list > *', (l) =>
          l.map((e) => (e.matches('h3') ? `# ${e.textContent}` : e.textContent)),
        ),
        heads = l.filter((x) => x[0] === '#').map((x) => x.slice(2)),
        under = l.slice(l.indexOf('# Carols') + 1),
        carols = under.slice(0, CAROLS.length),
        songs = await p.evaluate(() => document.querySelectorAll('.card-song').length)
      c.ok(
        heads[0] === first &&
          heads.length === 3 &&
          (first === 'Carols' || heads[2] === 'Carols') &&
          carols.includes('Silent Night') &&
          carols.includes('Deck the Halls'),
        `${day}: ${first} first, and the carols under their own heading`,
        heads,
      )
      await p.evaluate(() => parlor.mate.send('play something'))
      await p.waitForFunction(() => parlor.room.playing && parlor.room.arr.made)
      c.ok(
        (await p.evaluate(() => parlor.room.arr.made.style)) === style,
        `${day}: something of Kai's own is ${style}`,
      )
      await p.evaluate(() => parlor.mate.send('stop'))
      if (day === '2027-07-04') {
        if (await p.isVisible('#s-back')) await p.tap('#s-back')
        await p.tap('#s-all')
        await p.waitForFunction(() => parlor.room.playing)
        const row = await p.evaluate(() =>
          [parlor.room.lesson.song, ...parlor.room.queue].map((x) => x.title),
        )
        c.ok(
          row.length === songs - 4 &&
            row.at(-1) === 'Deck the Halls' &&
            row.indexOf('Silent Night') === row.length - CAROLS.length,
          'in July, Play all keeps the carols for the end',
          row.slice(0, 3),
        )
        await p.tap('#s-back')
        await p.tap('#s-gift')
        await p.waitForSelector('#gift-maker[open]')
        c.ok(
          (await p.getAttribute('#gift-maker [data-v=birthday]', 'aria-pressed')) === 'true',
          'and a new card starts as a birthday card',
        )
      }
      await p.context().close()
    }
  },
  // Named chords: asked for in words, from the card, and typed. The band goes round and leaves the tune alone.
  async chords() {
    const p = await touchPage(a.ctx.browser(), 390, 664),
      ask = async (t) => {
        await p.evaluate((t) => parlor.mate.send(t), t)
        await p.waitForTimeout(200)
      },
      now = () =>
        p.evaluate(() => {
          const { arr, playing, lesson, band } = parlor.room
          return {
            playing,
            bars: arr.bars,
            bpm: arr.bpm,
            key: arr.harmony.key?.name,
            chords: arr.harmony.chords.map((c) => c.name).join(' '),
            parts: band
              .map((t) => t.id)
              .sort()
              .join(' '),
            tune: !!arr.tune?.length || arr.tracks.some((t) => /lead|second/.test(t.id)),
            lesson: !!lesson,
            words: document.getElementById('s-words').innerText.replace(/\n+/g, ' | '),
            say: document.getElementById('s-say').textContent,
          }
        })
    await p.tap('#cover button:last-of-type')
    await began(p)
    await ask('play a twelve bar blues in E')
    await p.waitForFunction(() => parlor.room.playing)
    let r = await now()
    c.ok(
      r.bars === 12 &&
        r.key === 'E major' &&
        r.parts === 'bass drums keys' &&
        !r.tune &&
        /The tune is yours/.test(r.say),
      'a twelve bar blues in E starts drums, bass and keys, with the tune left to them',
      r,
    )
    const loud = await p.evaluate(async () => {
      const [x] = await hear(2500)
      return [rms(x), x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)]
    })
    c.ok(loud[0] > 0.01 && loud[1] < 1, 'it can be heard, and it does not clip', loud)
    const seen = await p.evaluate(async () => {
      const { room, engine } = parlor,
        a = room.arr,
        at = engine.scheduler.nextBarBeat(),
        out = new Set()
      engine.scheduler.accept(a, { at, origin: at - 32 })
      const end = performance.now() + 14000
      while (performance.now() < end && !(out.size > 5)) {
        out.add(document.getElementById('s-words').innerText.replace(/\n+/g, ' | '))
        await wait(40)
      }
      return [...out]
    })
    c.ok(
      [
        'Bar 9 of 12 | B7 | Next, A7',
        'Bar 12 of 12 | B7 | Next, E7',
        'Bar 1 of 12 | E7 | Next, A7',
      ].every((x) => seen.includes(x)),
      'the chord of each bar shows, with the next one, and it comes round after twelve',
      seen,
    )
    const own = await p.evaluate(async () => {
      const s = parlor.room.session.epoch,
        before = JSON.stringify(parlor.room.arr.chart),
        { control } = parlor
      control
      for (const q of [76, 79, 81, 83]) {
        parlor.engine.liveOn(`t${q}`, q, 90)
        await wait(200)
        parlor.engine.liveOff(`t${q}`)
      }
      await wait(2600)
      return [
        before === JSON.stringify(parlor.room.arr.chart),
        parlor.room.playing,
        s === parlor.room.session.epoch,
      ]
    })
    c.ok(own.every(Boolean), 'playing over it does not change its chords', own)
    await ask('play C G A minor F')
    r = await now()
    c.ok(
      r.chords === 'C G Am F' && r.bars === 4 && r.playing,
      'then C G A minor F, said the same way',
      r,
    )
    await p.tap('#s-higher')
    await p.tap('#s-faster')
    await p.tap('#s-play')
    await p.waitForFunction(() => !parlor.room.playing)
    await p.tap('#s-play')
    await p.waitForFunction(() => parlor.room.playing)
    r = await now()
    c.ok(
      r.bars === 4 && r.key === 'Db major' && r.bpm > 96,
      'Higher, Faster, Stop and Play all work on it',
      r,
    )
    await ask('bring in the strings')
    c.ok(/strings/.test((await now()).parts), 'and another player can join')
    await p.screenshot({ path: path.join(OUT, 'parlor-chords.png') })
    await p.tap('#s-back')
    await p.tap('.card-song:has-text("Name the chords")')
    await p.fill('#chords input', 'H J')
    await p.tap('#chords form button')
    c.ok(
      (await p.isVisible('#chords')) && /cannot read/.test(await p.textContent('#chords')),
      'what cannot be read is said on the panel',
    )
    await p.fill('#chords input', 'Dm7 G7 Cmaj7')
    await p.tap('#chords form button')
    await p.waitForFunction(() => parlor.room.playing)
    r = await now()
    c.ok(
      r.chords === 'Dm7 G7 Cmaj7 Cmaj7' && !(await p.isVisible('#chords')),
      'typed on the card, three chords fill four bars',
      r,
    )
    await p.tap('#s-back')
    await p.tap('.card-song:has-text("Silent Night")')
    await p.waitForFunction(() => parlor.room.playing && parlor.room.lesson)
    r = await now()
    c.ok(r.lesson && r.tune, 'a song after it is a song again', r)
    await p.context().close()
  },
  // One tap: a phone that has never opened it is singing within six seconds, and after that it opens on their own last song.
  async onetap() {
    const b = a.ctx.browser(),
      look = (p) =>
        p.evaluate(() => ({
          title: parlor.room.arr.title ?? null,
          key: parlor.room.arr.harmony?.key?.name,
          playing: parlor.room.playing,
          say: document.getElementById('s-say').textContent,
          meet: !!document.getElementById('s-meet').offsetParent,
          home: !!document.getElementById('s-home').offsetParent,
        }))
    const tapped = async (p, name) => {
        await p.waitForTimeout(800)
        await p.evaluate(() => {
          document.getElementById('cover').addEventListener(
            'click',
            () => {
              window.t0 = performance.now()
              const id = setInterval(() => {
                if (document.querySelector('#s-words .now')) {
                  clearInterval(id)
                  window.t1 = performance.now()
                }
              }, 15)
            },
            true,
          )
        })
        await p.tap(`#cover button:text-is("${name}")`)
      },
      sung = async (p) => {
        await p.waitForFunction(() => window.t1, null, { timeout: 20000 })
        return Math.round(await p.evaluate(() => t1 - t0))
      }
    const p = await touchPage(b, 390, 664)
    c.ok(
      (await p.locator('#cover button').allTextContents()).join(', ') === "Let's sing, Pick a song",
      'the sign has two ways in',
    )
    await tapped(p, "Let's sing")
    const ms = await sung(p),
      one = await look(p),
      loud = await p.evaluate(async () => rms((await hear(500))[0]))
    c.ok(
      ms < 6000,
      'never opened before, one tap, and the first word lights up within six seconds (milliseconds)',
      ms,
    )
    c.ok(
      one.playing &&
        one.title === 'Jingle Bells' &&
        !one.meet &&
        !one.home &&
        /^Hi, I'm Kai\. Jingle Bells/.test(one.say) &&
        loud > 0.005,
      'it is a song everyone knows, it can be heard, and no page comes first',
      [one, loud],
    )
    await p.screenshot({ path: path.join(OUT, 'parlor-onetap.png') })
    await p.evaluate(() => parlor.mate.send('play O Holy Night'))
    await p.waitForFunction(() => parlor.room.playing && parlor.room.arr.title === 'O Holy Night')
    for (let i = 0; i < 3; i++) await p.tap('#s-lower')
    await p.close()
    const q = await p.context().newPage()
    q.setDefaultTimeout(9000)
    await q.addInitScript(calendar, '2027-03-02')
    await q.goto(`${a.url}/parlor/`)
    await q.waitForFunction(() => window.parlor)
    await q.tap('#cover button:first-of-type')
    await q.waitForFunction(() => parlor.room.playing)
    const two = await look(q)
    c.ok(
      two.title === 'O Holy Night' &&
        two.key === 'A major' &&
        /^Welcome back\. O Holy Night, in your key/.test(two.say),
      'after that it opens on the last song, in the key it was left in',
      two,
    )
    await q.reload()
    await q.waitForFunction(() => window.parlor)
    await q.tap('#cover button:text-is("Pick a song")')
    await q.waitForFunction(() => document.getElementById('cover').hidden)
    const three = await look(q)
    c.ok(
      !three.playing && three.home && !three.meet,
      'Pick a song opens the program, with nothing playing',
      three,
    )
    await q.context().close()
    const s = await touchPage(b, 390, 664, { day: '2027-07-04' })
    await tapped(s, "Let's sing")
    const summer = await sung(s),
      four = await look(s)
    c.ok(
      summer < 6000 && four.title === 'Amazing Grace',
      'in July the first song is no carol, and as quick',
      [summer, four.title],
    )
    await s.context().close()
    for (const [keys, playing] of [
      [['Enter'], true],
      [['Tab', 'Tab', 'Enter'], false],
    ]) {
      const d = await touchPage(b, 1200, 800)
      for (const k of keys) await d.keyboard.press(k)
      await d.waitForFunction(() => document.getElementById('cover').hidden, null, { timeout: 15000 })
      await d.waitForTimeout(300)
      const r = await look(d)
      c.ok(
        r.playing === playing,
        `with the keyboard, ${keys.join(' ')} ${playing ? 'starts the song' : 'opens the program'}`,
        r,
      )
      await d.context().close()
    }
  },
  // Your key: kept for each song from one day to the next, and found from two notes of a made-up voice.
  async mykey() {
    const p = await touchPage(a.ctx.browser(), 390, 664),
      press = (p, t) => p.tap(`#sing button:visible:text-is("${t}")`),
      now = (p) =>
        p.evaluate(() => ({
          title: parlor.room.arr.title,
          key: parlor.room.arr.harmony.key?.name,
          bpm: parlor.room.arr.bpm,
          shift: parlor.room.arr.shift ?? 0,
          say: document.getElementById('s-say').textContent,
        })),
      pickSong = async (p, t) => {
        if (await p.isVisible('#s-back')) await p.tap('#s-back')
        await p.tap(`.card-song:has-text("${t}")`)
        await p.waitForFunction((t) => parlor.room.playing && parlor.room.arr.title === t, t)
      }
    await p.tap('#cover button:last-of-type')
    await began(p)
    await pickSong(p, 'O Holy Night')
    for (let i = 0; i < 3; i++) await press(p, 'Lower')
    await press(p, 'Slower')
    const left = await now(p)
    await pickSong(p, 'Jingle Bells')
    const other = await now(p)
    c.ok(
      left.key === 'A major' && other.shift === 0 && other.bpm === 112,
      'three times Lower is the key of A, and the next song has its own key and speed',
      [left, other],
    )
    await p.close()
    const q = await p.context().newPage()
    q.setDefaultTimeout(9000)
    await q.addInitScript(calendar, '2026-12-21')
    await q.addInitScript(helpers)
    await q.goto(`${a.url}/parlor/`)
    await q.waitForFunction(() => window.parlor)
    await q.tap('#cover button:last-of-type')
    await began(q)
    await pickSong(q, 'O Holy Night')
    const next = await now(q)
    c.ok(
      next.key === 'A major' && next.bpm === left.bpm && /in your key/.test(next.say),
      'the page is closed, and the next day the song starts in A, at the speed it was left',
      next,
    )
    await q.evaluate(() => {
      window.asked = 0
      navigator.mediaDevices.getUserMedia = async () => {
        asked++
        if (window.refuse) throw new DOMException('no', 'NotAllowedError')
        const x = new AudioContext(),
          o = x.createOscillator(),
          g = x.createGain(),
          d = x.createMediaStreamDestination()
        g.gain.value = 0
        o.type = 'triangle'
        o.connect(g).connect(d)
        o.start()
        window.voice = (m, on = 0.25) => {
          o.frequency.value = 440 * 2 ** ((m - 69) / 12)
          g.gain.value = on
        }
        window.track = d.stream.getAudioTracks()[0]
        return d.stream
      }
    })
    const sent = []
    q.on('request', (r) => sent.push(r.url()))
    const head = (re) =>
        q.waitForFunction(
          (re) => new RegExp(re).test(document.querySelector('#find-key h3')?.textContent),
          re,
          { timeout: 20000 },
        ),
      tap = (t) => q.tap(`#find-key button:text-is("${t}")`)
    await q.tap('#s-back')
    await q.tap('.card-song:has-text("Find my key")')
    await head('Find my key')
    const before = await q.evaluate(() => asked)
    await tap('Not now')
    c.ok(
      before === 0 && !(await q.isVisible('#find-key')),
      'Find my key asks before it uses the microphone, and Not now is fine',
    )
    await q.evaluate(() => {
      refuse = true
      parlor.mate.send('find my key')
    })
    await head('Find my key')
    await tap('Turn on the microphone')
    await q.waitForFunction(() => asked === 1)
    await q.waitForTimeout(200)
    const no = await q.evaluate(() => document.querySelector('#find-key').textContent)
    c.ok(/Lower and Higher do the same/.test(no), 'refused, she says what else works', no)
    await q.evaluate(() => {
      refuse = false
      document.getElementById('find-key').close()
    })
    await q.evaluate(() => parlor.mate.send('what key should I sing in'))
    await head('Find my key')
    await tap('Turn on the microphone')
    await head('low note')
    await q.waitForTimeout(300)
    await q.evaluate(() => voice(50))
    await head('high note')
    await q.evaluate(() => voice(50, 0))
    await q.waitForTimeout(300)
    await q.evaluate(() => voice(69))
    await head('Your key')
    const v = await q.evaluate(() => [
      parlor.room.voice(),
      track.readyState,
      document.querySelector('#find-key').textContent,
    ])
    c.ok(
      v[0]?.lo === 50 && v[0]?.hi === 69 && v[1] === 'ended' && /low D to a high A/.test(v[2]),
      'two held notes are heard, and then the microphone is off',
      v,
    )
    await tap('Done')
    const out = []
    for (const t of [
      'O Holy Night',
      'Silent Night',
      'Joy to the World',
      'Hark! The Herald Angels Sing',
    ]) {
      await pickSong(q, t)
      const r = await q.evaluate(() => {
        const n = parlor.room.lesson.notes.map((x) => (x.pitch % 12) + 12 * Math.floor(x.pitch / 12)),
          a = Math.min(...n),
          b = Math.max(...n)
        return [parlor.room.arr.title, a, b, [-24, -12, 0].some((o) => a + o >= 50 && b + o <= 69)]
      })
      if (!r[3]) out.push(r)
    }
    c.ok(!out.length, 'every song then opens inside that voice', out)
    c.ok(
      !sent.some((u) => !u.startsWith(a.url)) &&
        !sent.some((u) => /api/.test(u) && !/health|chat/.test(u)),
      'nothing it heard was sent',
      sent,
    )
    await press(q, 'Higher')
    const mine = (await now(q)).shift
    await pickSong(q, 'Silent Night')
    await pickSong(q, 'Hark! The Herald Angels Sing')
    c.ok((await now(q)).shift === mine, 'Lower and Higher still have the last word, song by song')
    await q.evaluate(() => parlor.mate.send('forget my key'))
    await q.waitForTimeout(150)
    c.ok(
      (await now(q)).shift === 0 && (await q.evaluate(() => parlor.room.voice())) === null,
      'forgotten, every song is back in its own key',
    )
    await q.context().close()
  },
  // Songs in a row, on a phone: one after another by itself, and Stop, Next song and going back all do what they say.
  async row() {
    const p = await visit({ width: 390, height: 664 }),
      at = () =>
        p.evaluate(() => ({
          title: parlor.room.arr.title,
          next: parlor.room.queue.map((x) => x.title),
          playing: parlor.room.playing,
          line: document.getElementById('s-say').textContent,
          words: document.getElementById('s-words').textContent,
        }))
    // The band jumps to just before the last bar line, so a whole song does not have to be waited for.
    const end = async () => {
        await p.waitForFunction(() => parlor.room.playing)
        await p.evaluate(() => {
          const { room, engine } = parlor,
            a = room.arr,
            t = engine.scheduler.nextBarBeat()
          engine.scheduler.accept(a, { at: t, origin: t - a.passes * a.bars * a.bpb + a.bpb })
        })
      },
      now = (title) =>
        p.waitForFunction((t) => parlor.room.arr.title === t && parlor.room.playing, title, {
          timeout: 15000,
        })
    await p.click('#s-all')
    await now('Silent Night')
    let s = await at()
    c.ok(
      s.next.length === decemberSongs - 1 && s.next[0] === 'O Holy Night',
      'Play all starts the program from the top',
      [s.title, s.next.length],
    )
    await p.screenshot({ path: `${OUT}/row-390.png` })
    const wide = await p.evaluate(() => {
      const b = [...document.querySelectorAll('#sing header button')]
        .filter((x) => x.offsetParent)
        .map((x) => {
          const r = x.getBoundingClientRect()
          return [
            x.id,
            Math.round(r.left),
            Math.round(r.right),
            Math.round(r.height),
            x.scrollWidth <= x.clientWidth + 1,
          ]
        })
      return b
    })
    c.ok(
      wide.length === 4 &&
        wide.every(
          ([, l, r, h, fits], i) => l >= 0 && r <= 390 && h >= 43 && fits && (!i || l >= wide[i - 1][2]),
        ),
      'Next song fits beside the others on a phone',
      wide,
    )
    await p.evaluate(() => parlor.mate.send('no drums'))
    await end()
    await p.waitForFunction(
      () => /Last verse\. Next: O Holy Night/.test(document.getElementById('s-words').textContent),
      null,
      { timeout: 9000 },
    )
    await now('O Holy Night')
    s = await at()
    c.ok(
      s.next[0] === 'Joy to the World' && /O Holy Night/.test(s.line) && !/The end/.test(s.words),
      'when a song ends the next one starts by itself',
      s,
    )
    c.ok(
      await p.evaluate(() => !parlor.room.band.some((t) => t.id === 'drums')),
      'a player sent out stays out for the next song',
    )
    await p.click('#s-play')
    await p.waitForTimeout(600)
    s = await at()
    c.ok(
      !s.playing && s.title === 'O Holy Night' && s.next.length === decemberSongs - 2,
      'Stop stops, and nothing starts by itself',
      s,
    )
    await p.click('#s-play')
    await now('O Holy Night')
    c.ok((await at()).next.length === decemberSongs - 2, 'Play carries on with the same row')
    await p.click('#s-next')
    await now('Joy to the World')
    c.ok((await at()).next[0] === 'Hark! The Herald Angels Sing', 'Next song fades into the next one')
    await p.click('#s-back')
    await p.click('.card-song:has-text("Jingle Bells")')
    await now('Jingle Bells')
    s = await at()
    c.ok(
      !s.next.length && !(await p.isVisible('#s-next')),
      'picking one song by hand is just that song',
      s.next,
    )
    await p.evaluate(() => parlor.mate.send('then Deck the Halls and Silent Night'))
    await p.waitForFunction(() => parlor.room.queue.length === 2)
    await p.evaluate(() => parlor.mate.send('what is next'))
    await p.waitForFunction(() =>
      /Next is Deck the Halls and Silent Night/.test(document.getElementById('s-say').textContent),
    )
    c.ok((await at()).title === 'Jingle Bells', 'asked for by voice, the next ones wait their turn')
    const r = await p.evaluate(async () => {
      const a = await parlor.control.do('songs', { titles: 'all the Broadway songs' }),
        b = await parlor.control.do('songs', { titles: ['Purple Rain'] }),
        x = await parlor.control.do('songs', { titles: ['Silent Night', 'Embraceable You'] })
      return [a.ok, a.state.title, a.state.next.length, b.ok, b.error, x.state.next]
    })
    c.ok(
      r[0] &&
        r[1] === 'Give My Regards to Broadway' &&
        r[2] === 3 &&
        !r[3] &&
        /do not have/.test(r[4]) &&
        r[5][0] === 'Embraceable You',
      'another agent can line up songs, and is told when one is not here',
      r,
    )
    await end()
    await now('Embraceable You')
    await end()
    await p.waitForFunction(() => /The end/.test(document.getElementById('s-words').textContent), null, {
      timeout: 15000,
    })
    c.ok(!(await at()).playing, 'after the last one, it ends as it always did')
    await p.context().close()
  },
  // A voice recorded with the band. The microphone here is a steady 1500 hertz tone, so it can be told apart from the music.
  async take() {
    const mic = () => {
      window.asked = []
      MediaDevices.prototype.getUserMedia = async (o) => {
        asked.push(o.audio)
        if (window.refuse) throw new DOMException('no', 'NotAllowedError')
        const x = new AudioContext({ sampleRate: 48000 }),
          o1 = x.createOscillator(),
          g = x.createGain(),
          d = x.createMediaStreamDestination()
        o1.frequency.value = 1500
        g.gain.value = window.still ? 0 : 0.2
        o1.connect(g).connect(d)
        o1.start()
        window.micTrack = d.stream.getAudioTracks()[0]
        return d.stream
      }
    }
    const p = await visit({ width: 390, height: 664 }),
      text = (q) => p.textContent(q),
      tap = (t) => p.click(`#take button:text-is("${t}")`),
      line = (re) =>
        p.waitForFunction((r) => new RegExp(r).test(document.getElementById('s-say').textContent), re)
    await p.evaluate(mic)
    await p.click('.card-song:has-text("Silent Night")')
    await p.waitForFunction(() => parlor.room.playing)
    const head = await p.evaluate(() =>
      [...document.querySelectorAll('#sing header button')]
        .filter((x) => x.offsetParent)
        .map((x) => {
          const r = x.getBoundingClientRect()
          return [
            x.textContent,
            Math.round(r.left),
            Math.round(r.right),
            x.scrollWidth <= x.clientWidth + 1,
          ]
        }),
    )
    c.ok(
      head.length === 4 &&
        head.every(([, l, r, ok], i) => ok && l >= 0 && r <= 390 && (!i || l >= head[i - 1][2])),
      'Record fits at the top of a song',
      head,
    )
    await p.click('#s-rec')
    await p.waitForSelector('#take[open]')
    await p.waitForTimeout(200)
    await p.screenshot({ path: `${OUT}/take-390-ask.png` })
    c.ok(await p.evaluate(() => !asked.length), 'the microphone is off until they answer')
    await tap('Not now')
    c.ok(
      await p.evaluate(() => !asked.length && !document.getElementById('take').open),
      'Not now changes nothing',
    )
    await p.evaluate(() => {
      window.refuse = true
    })
    await p.click('#s-rec')
    await tap('No headphones')
    await line('not allowed')
    c.ok(
      (await text('#s-rec')) === 'Record',
      'a microphone that is refused is said plainly',
      await text('#s-say'),
    )
    await p.evaluate(() => {
      window.refuse = false
    })
    await p.evaluate(() => parlor.mate.send('Kai, record me singing'))
    await p.waitForSelector('#take[open]')
    c.ok(true, 'asked for by voice, the same question comes up')
    await tap('Yes, headphones on')
    await p.waitForFunction(() => parlor.sing.takes.on && parlor.room.playing)
    c.ok(
      await p.evaluate(() => asked.at(-1).echoCancellation === false),
      'with headphones the voice is left as it is',
    )
    c.ok(await p.evaluate(() => parlor.room.place().beat < 3), 'it starts from the top')
    await p.waitForTimeout(3500)
    await p.screenshot({ path: `${OUT}/take-390-on.png` })
    const out = await p.evaluate(async () => {
      const [x] = await hear(1200)
      return [tone(x, 1500), rms(x)]
    })
    await p.waitForFunction(() => parlor.sing.takes.t.rec.seconds > 6.5)
    c.ok(/^0:0[5-9]$/.test(await text('#s-rec')), 'the time shows', await text('#s-rec'))
    await p.click('#s-play')
    await p.waitForSelector('#take audio')
    const file = await p.evaluate(async () => {
      const r = parlor.sing.takes.t.last,
        b = await parlor.engine.ctx.decodeAudioData(await r.file.arrayBuffer()),
        x = b.getChannelData(0),
        y = x.subarray(3 * b.sampleRate, 5 * b.sampleRate)
      let low = 0
      for (const f of [131, 196, 262, 330, 392]) low = Math.max(low, tone(y, f))
      return {
        name: r.file.name,
        size: r.file.size,
        seconds: +b.duration.toFixed(1),
        voice: tone(y, 1500),
        band: low,
        all: rms(y),
        peak: x.reduce((m, v) => Math.max(m, Math.abs(v)), 0),
        ended: micTrack.readyState,
      }
    })
    c.ok(
      file.voice > 0.02 && file.band > 0.001 && file.peak <= 1,
      'the file has the voice and the band in it',
      file,
    )
    c.ok(out[0] < file.voice / 40 && out[1] > 0.002, 'and the voice never came out of the speakers', out)
    c.ok(file.ended === 'ended', 'the microphone is off again')
    c.ok(file.seconds > 6 && file.seconds < 11 && file.peak < 1.05, 'it is as long as what was sung', [
      file.seconds,
      file.peak,
    ])
    await p.waitForTimeout(200)
    await p.screenshot({ path: `${OUT}/take-390-review.png` })
    c.ok(
      await p.evaluate(async () => {
        const a = document.querySelector('#take audio')
        await a.play()
        await wait(500)
        const t = a.currentTime
        a.pause()
        return t > 0.2
      }),
      'it plays back',
    )
    const [dl] = await Promise.all([p.waitForEvent('download'), tap('Save it')])
    c.ok(
      /^Silent Night, with me\.(m4a|webm)$/.test(dl.suggestedFilename()),
      'Save it gives a file with a plain name',
      dl.suggestedFilename(),
    )
    await dl.saveAs(`${OUT}/take.${dl.suggestedFilename().split('.').pop()}`)
    await tap('Close')
    await p.waitForFunction(() => !document.getElementById('take').open)
    await p.waitForTimeout(120)
    c.ok((await text('#s-rec')) === 'My take', 'closed, it is still there to hear')
    await p.click('#s-rec')
    await p.waitForSelector('#take audio')
    await tap('Throw it away')
    c.ok(await p.evaluate(() => !!parlor.sing.takes.t.last), 'Throw it away asks once')
    await tap('Sure?')
    c.ok(
      (await text('#s-rec')) === 'Record' && (await p.evaluate(() => !parlor.sing.takes.t.last)),
      'and then it is gone',
    )
    // A silent microphone is said, and the song's own end finishes the recording.
    await p.evaluate(() => {
      window.still = true
    })
    await p.click('#s-rec')
    await tap('No headphones')
    await p.waitForFunction(() => parlor.sing.takes.on && parlor.room.playing)
    c.ok(
      await p.evaluate(() => asked.at(-1).echoCancellation === true),
      'without headphones the browser takes the band out of the microphone',
    )
    await p.waitForTimeout(5200)
    await p.evaluate(() => {
      const s = parlor.engine.scheduler,
        a = parlor.room.arr
      s.timeline[0].origin -= a.passes * a.bars * a.bpb - 8
    })
    await p.waitForSelector('#take audio', { timeout: 12000 })
    c.ok(
      /could not hear a voice/.test(await text('#take')),
      'the end of the song ends it, and a silent microphone is not called a take',
      await text('#take p'),
    )
    await p.context().close()
  },
  // A scene as a video: the whole thing on a phone, and beside it a wide one that is cancelled.
  async film() {
    const go = async (size) => {
        const p = await visit(size)
        await p.evaluate(() =>
          parlor.control.do('memory', { text: 'I loved Broadway in my college years in New York' }),
        )
        await p.waitForFunction(() => parlor.room.playing)
        return p
      },
      tap = (p, t) => p.click(`#film button:text-is("${t}")`),
      fits = (p, id) =>
        p.evaluate((id) => {
          const d = document.getElementById(id),
            r = d.getBoundingClientRect()
          return (
            d.scrollHeight <= d.clientHeight + 1 &&
            r.top >= 0 &&
            r.bottom <= innerHeight &&
            [...d.querySelectorAll('button, input')].every(
              (b) => b.getBoundingClientRect().height >= 43 && b.scrollWidth <= b.clientWidth + 1,
            )
          )
        }, id)
    const whole = async () => {
        const p = await go({ width: 390, height: 664 }),
          head = await p.evaluate(() =>
            [...document.querySelectorAll('#sing header button')]
              .filter((x) => x.offsetParent)
              .map((x) => {
                const r = x.getBoundingClientRect()
                return [
                  x.textContent,
                  Math.round(r.left),
                  Math.round(r.right),
                  x.scrollWidth <= x.clientWidth + 1,
                ]
              }),
          )
        c.ok(
          head.length === 5 &&
            head.every(([, l, r, ok], i) => ok && l >= 0 && r <= 390 && (!i || l >= head[i - 1][2])),
          'Video fits at the top of a scene',
          head,
        )
        await p.evaluate(() => parlor.mate.send('make a video of this'))
        await p.waitForSelector('#film[open]')
        await p.waitForTimeout(500)
        c.ok(
          (await p.inputValue('#film input')) === (await p.evaluate(() => parlor.room.scene.title)),
          'asked for in words, it opens with the name of the scene, and not with what they told her',
        )
        await p.fill('#film input', 'For Mom, with love')
        await p.waitForTimeout(400)
        await p.screenshot({ path: `${OUT}/film-390-ask.png` })
        c.ok(await fits(p, 'film'), 'the whole panel fits a small phone')
        await tap(p, 'Make the video')
        await p.waitForFunction(() =>
          /^[3-9] of 28/.test(document.querySelector('#film p')?.textContent),
        )
        await p.screenshot({ path: `${OUT}/film-390-making.png` })
        await p.waitForSelector('#take video', { timeout: 45000 })
        await p.waitForTimeout(500)
        c.ok(!(await p.evaluate(() => parlor.room.playing)), 'the music stops with the video')
        await p.screenshot({ path: `${OUT}/film-390-review.png` })
        c.ok(await fits(p, 'take'), 'the video and its buttons fit a small phone')
        const v = await p.evaluate(async () => {
          const v = document.querySelector('#take video')
          if (v.readyState < 1) await new Promise((r) => (v.onloadedmetadata = r))
          return [v.videoWidth, v.videoHeight, parlor.sing.film.f.last.file.type]
        })
        c.ok(v[0] === 720 && v[1] === 1280, 'it is a full size picture', v)
        const [dl] = await Promise.all([
          p.waitForEvent('download'),
          p.click('#take button:text-is("Save it")'),
        ])
        c.ok(
          /^For Mom, with love\.(mp4|webm)$/.test(dl.suggestedFilename()),
          'Save it gives a file with a plain name',
          dl.suggestedFilename(),
        )
        const at = `${OUT}/film.${dl.suggestedFilename().split('.').pop()}`
        await dl.saveAs(at)
        const sound = await p.evaluate(async () => {
          const b = await parlor.engine.ctx.decodeAudioData(
              await parlor.sing.film.f.last.file.arrayBuffer(),
            ),
            x = b.getChannelData(0),
            at = (a, z) => rms(x.subarray(a * b.sampleRate, z * b.sampleRate))
          return [b.duration, at(4, 20), at(b.duration - 0.15, b.duration)].map((n) => +n.toFixed(4))
        })
        c.ok(
          sound[0] > 26 && sound[0] < 31 && sound[1] > 0.01 && sound[2] < sound[1] / 6,
          'the music is in it, all the way through, and fades at the end',
          sound,
        )
        await p.click('#take button:text-is("Close")')
        await p.waitForFunction(() => document.getElementById('s-video').classList.contains('on'))
        await p.click('#s-video')
        await p.waitForSelector('#take video')
        await p.click('#take button:text-is("Throw it away")')
        await p.click('#take button:text-is("Sure?")')
        c.ok(
          await p.evaluate(() => !parlor.sing.film.f.last),
          'closed, it can be watched again, until it is thrown away',
        )
        await p.context().close()
      },
      part = async () => {
        const p = await go({ width: 1440, height: 900 })
        await p.click('#s-video')
        await p.waitForTimeout(400)
        c.ok(
          await p.evaluate(() => {
            const v = document.querySelector('#film canvas')
            return v.width === 1280 && v.height === 720
          }),
          'on a wide screen it starts out wide',
        )
        await tap(p, 'Tall')
        c.ok(
          await p.evaluate(() => document.querySelector('#film canvas').height === 1280),
          'Tall makes it tall',
        )
        await tap(p, 'Wide')
        await p.fill('#film input', 'The longest title that anyone would ever want on a film')
        await p.waitForTimeout(400)
        await p.screenshot({ path: `${OUT}/film-1440-ask.png` })
        await tap(p, 'Make the video')
        await p.waitForFunction(() =>
          /^[2-9] of 28/.test(document.querySelector('#film p')?.textContent),
        )
        await tap(p, 'Cancel')
        await p.waitForFunction(() =>
          /No video was made/.test(document.getElementById('s-say').textContent),
        )
        c.ok(
          await p.evaluate(
            () =>
              !parlor.sing.film.f.last &&
              !parlor.sing.film.on &&
              !parlor.room.playing &&
              !document.getElementById('film').open,
          ),
          'Cancel leaves nothing behind',
        )
        await p.click('#s-play')
        await p.waitForFunction(() => parlor.room.playing)
        c.ok(true, 'and the scene still plays')
        await p.evaluate(() => parlor.control.do('song', { title: 'Silent Night' }))
        c.ok(!(await p.isVisible('#s-video')), 'a song has no Video button')
        await p.context().close()
      }
    await Promise.all([whole(), part()])
  },
  // A memory kept on a phone, changed, closed with the page, and opened again the way it was left.
  async kept() {
    const p = await visit({ width: 390, height: 664 }),
      st = () => p.evaluate(() => parlor.control.state()),
      say = (t) => p.evaluate((t) => parlor.mate.send(t), t),
      line = (re) =>
        p.waitForFunction((r) => new RegExp(r).test(document.getElementById('s-say').textContent), re)
    const box = (sel) =>
        p.evaluate(
          (sel) =>
            [...document.querySelectorAll(sel)]
              .filter((x) => x.offsetParent)
              .map((x) => {
                const r = x.getBoundingClientRect()
                return [
                  x.textContent,
                  Math.round(r.left),
                  Math.round(r.right),
                  Math.round(r.height),
                  x.scrollWidth <= x.clientWidth + 1,
                ]
              }),
          sel,
        ),
      fits = (b) =>
        b.every(
          ([, l, r, h, ok], i) =>
            l >= 0 && r <= 390 && h >= 43 && ok && (!i || l >= b[i - 1][2] || l <= b[i - 1][1]),
        )
    await p.click('#s-back-to')
    c.ok(!(await p.isVisible('#a-kept')), 'with nothing kept, there is no button for it')
    await p.fill('#a-text', 'In the pit at a Chicago hip-hop festival')
    await p.click('#a-form button')
    await p.waitForFunction(() => parlor.room.playing)
    await p.evaluate(async () => {
      const d = parlor.control.do
      await d('scene', { mood: 'dreamy' })
      await d('scene', { light: 'blue' })
      await d('part', { id: 'drums', on: false })
      await d('level', { id: 'bass', percent: 60 })
      await d('tempo', { bpm: 72 })
      parlor.room.transpose(2)
    })
    const key = (await st()).key
    await p.evaluate(() => parlor.control.do('scene', { mood: 'dreamy', light: 'green' }))
    c.ok((await st()).key === key, 'a change of lights leaves the key alone')
    await p.evaluate(() => parlor.control.do('scene', { mood: 'bigger' }))
    c.ok((await st()).key === key, 'and so does a change of mood', [key, (await st()).key])
    await p.evaluate(() => parlor.control.do('scene', { mood: 'dreamy' }))
    const head = await box('#sing header button')
    c.ok(head.length === 5 && fits(head), 'Keep it fits at the top of a scene', head)
    await p.click('#s-keep')
    await line('Kept, in this browser')
    const was = await st()
    c.ok(
      (await p.textContent('#s-keep')) === 'Kept' && was.playing,
      'one tap keeps it, and the music carries on',
    )
    await p.screenshot({ path: `${OUT}/kept-390-scene.png` })
    await p.click('#s-higher')
    await p.waitForFunction(() => document.getElementById('s-keep').textContent === 'Keep it')
    await p.click('#s-lower')
    await p.waitForFunction(() => document.getElementById('s-keep').textContent === 'Kept')
    c.ok(true, 'after a change it can be kept again')
    await p.click('#s-back')
    await p.click('#s-back-to')
    await p.fill('#a-text', 'Christmas in my grandma\u2019s kitchen')
    await p.click('#a-form button')
    await p.waitForFunction(() => parlor.room.playing)
    await say('keep this scene')
    await line('Kept, in this browser')
    await p.reload()
    await p.waitForFunction(() => window.parlor)
    await p.click('#cover button:last-of-type')
    await p.waitForFunction(
      () => parlor.engine.ctx?.state === 'running' && document.getElementById('cover').hidden,
    )
    await p.click('#s-back-to')
    const ways = await box('.a-ways button')
    c.ok(ways.length === 3 && fits(ways), 'the page has the way back to them', ways)
    await p.screenshot({ path: `${OUT}/kept-390-ask.png` })
    await p.click('#a-kept')
    const rows = await p.evaluate(() =>
      [...document.querySelectorAll('#shelf .kept')].map((x) => x.querySelector('span').textContent),
    )
    c.ok(
      rows.length === 2 && /grandma/.test(rows[0]) && /Chicago/.test(rows[1]),
      'both are there after the page was closed',
      rows,
    )
    await p.waitForTimeout(150)
    await p.screenshot({ path: `${OUT}/kept-390-list.png` })
    await p.click('#shelf .kept:nth-of-type(2) button:text-is("Open")')
    await p.waitForFunction(() => parlor.room.playing)
    const now = await st()
    for (const x of [was, now]) {
      delete x.position
      delete x.pending
      delete x.saying
    }
    c.ok(
      JSON.stringify(was) === JSON.stringify(now),
      'it opens just the way it was left: lights, mood, players, levels, key and speed',
      now,
    )
    c.ok(
      await p.evaluate(
        () =>
          parlor.sing.scenes.paint.look.lights[0] === '#6fb8ff' ||
          parlor.sing.scenes.paint.look.lights[0] === '#8ff0a4',
      ),
      'with its lights',
    )
    await say('open my memory of grandma')
    await line('Welcome back. The light in the kitchen')
    c.ok((await st()).scene.title !== now.scene.title, 'asked for by a word from it')
    await say('open my memory of the moon')
    await p.waitForSelector('#shelf[open]')
    c.ok(
      /do not see that one/.test(await p.textContent('#s-say')),
      'one that is not there is not made up',
    )
    const rm = p.locator('#shelf .kept button:text-is("Remove")').first()
    await rm.click()
    c.ok((await p.locator('#shelf .kept').count()) === 2, 'Remove asks once')
    await p.click('#shelf .kept button:text-is("Sure?")')
    c.ok((await p.locator('#shelf .kept').count()) === 1, 'and then it is gone')
    await p.click('#shelf button:text-is("Close")')
    await p.context().close()
    const q = await visit({ width: 1440, height: 900 }, {})
    await q.evaluate(() => {
      localStorage.setItem(
        'parlor.kept',
        JSON.stringify([
          { v: 7, id: 'm1', at: 1, title: 'Old', text: 'prom night in 1986', scene: null, left: null },
        ]),
      )
    })
    await q.click('#s-back-to')
    await q.click('#a-kept')
    await q.click('#shelf .kept button:text-is("Open")')
    await q.waitForFunction(() => parlor.room.playing)
    c.ok(
      (await q.evaluate(() => parlor.room.scene.text)) === 'prom night in 1986',
      'one that cannot be read is made again from its words',
    )
    await q.screenshot({ path: `${OUT}/kept-1440.png` })
    await q.context().close()
  },
  async memory() {
    const FESTIVAL = 'In the pit at a Chicago hip-hop festival, hazy and psychedelic',
      SHOWS = 'I loved Broadway in my college years in New York',
      firstSoundMs = []
    const openFirstScene = async (size, text) => {
      const context = await a.ctx.browser().newContext({ viewport: size }),
        p = await context.newPage()
      p.on('pageerror', (e) => a.errors.push(e.message))
      p.setDefaultTimeout(9000)
      await p.addInitScript(helpers)
      await p.goto(`${a.url}/parlor/`)
      await p.waitForFunction(() => window.parlor)
      await p.click('#cover button:last-of-type')
      await p.waitForFunction(() => document.getElementById('cover').hidden)
      await p.click('#s-back-to')
      await p.fill('#a-text', text)
      await p.evaluate(() => {
        document.getElementById('a-form').addEventListener(
          'submit',
          () => {
            window.t0 = performance.now()
            const id = setInterval(() => {
              if (parlor.room.playing && parlor.engine.level('master') > 0.004) {
                clearInterval(id)
                window.t1 = performance.now()
              }
            }, 4)
          },
          true,
        )
      })
      await p.click('#a-form button')
      await p.waitForFunction(() => window.t1)
      firstSoundMs.push(Math.round(await p.evaluate(() => t1 - t0)))
      return p
    }
    const [p, q] = await Promise.all([
        openFirstScene({ width: 390, height: 664 }, FESTIVAL),
        openFirstScene({ width: 1440, height: 900 }, SHOWS),
      ]),
      state = (x = p) => x.evaluate(() => parlor.control.state()),
      act = (n, v, x = p) => x.evaluate(([n, v]) => parlor.control.do(n, v), [n, v])
    c.ok(
      firstSoundMs.every((t) => t < 10000),
      'a first visit goes from the answer to sound in under ten seconds (milliseconds)',
      firstSoundMs,
    )
    const one = await state(),
      two = await state(q)
    c.ok(
      one.playing &&
        two.playing &&
        one.scene.title !== two.scene.title &&
        Math.abs(one.bpm - two.bpm) > 20 &&
        one.scene.said.includes('Chicago') &&
        two.scene.said.includes('New York'),
      'Chicago and Broadway give two different scenes',
      [one.scene, one.bpm, two.scene, two.bpm],
    )
    const seen = await p.textContent('#s-words')
    c.ok(
      /not a record of what happened/.test(seen) && /You said/.test(seen) && /I imagined/.test(seen),
      'the screen says what was said, what was imagined, and that it is a picture',
      seen,
    )
    // Muting three times is muting once.
    const others = (x) => JSON.stringify(Object.entries(x.parts).filter(([k]) => k !== 'drums')),
      before = await state(),
      said = []
    for (let i = 0; i < 3; i++) {
      const r = await act('part', { id: 'drums', on: false })
      said.push(r.changed)
      c.ok(
        r.ok && !r.state.parts.drums.on && others(r.state) === others(before),
        `mute ${i + 1}: the beat is out and nothing else moved`,
      )
    }
    c.ok(said.join() === 'true,false,false', 'only the first mute changes anything', said)
    for (const t of ['keep the drums muted', 'mute the drums', 'keep the drums off']) {
      await act('ask', { text: t })
      c.ok(!(await state()).parts.drums.on, `Kai, ${t}: still out`, await p.textContent('#s-say'))
    }
    const lv = await act('level', { id: 'bass', percent: 40 })
    c.ok(lv.ok && lv.state.parts.bass.percent === 40, 'the bass goes to 40 percent exactly')
    await act('ask', { text: 'set the choir to 60 percent' })
    c.ok((await state()).parts.voices.percent === 60, 'and so does a level asked for in words')
    // Changes, and the way back.
    await p.click('#s-change')
    await p.click('#c-moods button:text-is("Bigger")')
    await p.waitForFunction(() => parlor.room.playing)
    let now = await state()
    c.ok(
      !now.parts.drums.on && now.parts.bass.percent === 40,
      'a bigger scene keeps the beat out and the bass where it was put',
      now.parts,
    )
    await p.click('#c-lights button:text-is("Blue")')
    c.ok(
      await p.evaluate(() => parlor.sing.scenes.paint.look.lights[0] === '#6fb8ff'),
      'the lights change',
    )
    const box = await p.locator('#s-play').boundingBox()
    c.ok(box.y + box.height < 664, 'Stop stays on the screen while the scene is changed')
    await p.click('#c-first')
    await p.waitForTimeout(300)
    now = await state()
    c.ok(
      now.parts.drums.on && now.parts.bass.percent === 100 && now.bpm === one.bpm,
      'Back to the original brings all of it back',
      [now.bpm, one.bpm],
    )
    await p.click('#s-change')
    for (const [n, v, re] of [
      ['fireworks', {}, /cannot do/],
      ['part', { id: 'tuba', on: true }, /no part called tuba/],
      ['level', { id: 'bass', percent: 400 }, /0 to 150/],
      ['part', { id: 'bass', on: 'yes' }, /true or false/],
      ['song', { title: 'Zorp' }, /do not have Zorp/],
      ['constructor', {}, /cannot do/],
    ]) {
      const was = await state(),
        r = await act(n, v)
      c.ok(
        !r.ok && !r.changed && re.test(r.error) && others(r.state) === others(was),
        `refuses ${n} ${JSON.stringify(v)} and says why`,
        r.error,
      )
    }
    await act('ask', { text: 'export this as a pdf' })
    c.ok(
      !/press save/i.test(await p.textContent('#s-say')),
      'something she cannot do gets no save advice',
      await p.textContent('#s-say'),
    )
    const vid = await act('ask', { text: 'export this as a video' })
    c.ok(
      vid.ok &&
        (await p.isVisible('#film button:text-is("Make the video")')) &&
        !(await p.evaluate(() => parlor.sing.film.on)),
      'a video asked for through an agent opens the panel, and the person starts it',
    )
    await p.click('#film button:text-is("Not now")')
    // Joining in, then silence.
    const keys = await q.evaluate(async () => {
      const n = parlor.ui.keys.size
      const h = hear(300)
      await note([72], 260)
      return [n, rms((await h)[0])]
    })
    c.ok(keys[1] > 0.004, 'the keys play over the scene', keys)
    await act('ask', { text: 'order me a pizza' })
    c.ok(
      /^I can't do that/.test(await p.textContent('#s-say')),
      'a request outside music gets a plain no',
      await p.textContent('#s-say'),
    )
    await p.evaluate(() => parlor.engine.liveOn('t:stuck', 64, 100, performance.now()))
    await p.waitForTimeout(200)
    await p.click('#s-play')
    const still = await p.evaluate(async () => {
      await wait(300)
      return [rms((await hear(400))[0]), parlor.room.playing]
    })
    c.ok(still[0] < 0.0008 && !still[1], 'Stop is silence at once, even with a key held down', still)
    await p.click('#s-play')
    await p.waitForFunction(() => parlor.room.playing)
    c.ok((await state()).scene?.title === one.scene.title, 'Play brings the same scene back')
    // Safe to repeat, and quiet after Stop. A live request that came late once started the music again.
    {
      const run = (name, args) =>
          p.evaluate(
            async ([n, x]) => {
              const [r] = await parlor.mate.c.run([{ name: n, args: x }], {
                epoch: parlor.room.session.epoch,
              })
              return r
            },
            [name, args],
          ),
        look = () =>
          p.evaluate(() => {
            const n = parlor.mate.c.context()
            return {
              playing: n.playing,
              bpm: n.bpm,
              mood: n.scene_mood,
              lights: n.scene_lights,
              choir: n.levels.voices,
              levels: JSON.stringify(n.levels),
            }
          })
      await run('level', { part: 'voices', percent: 40 })
      const was = await look()
      await run('scene_change', { to: 'blue lights' })
      const blue = await look()
      c.ok(
        blue.lights === 'blue' &&
          blue.mood === was.mood &&
          blue.bpm === was.bpm &&
          blue.levels === was.levels &&
          blue.choir === 40,
        'new lights change the lights and nothing else',
        blue,
      )
      const twice = await run('scene_change', { to: 'blue lights' })
      c.ok(
        twice.ok && JSON.stringify(await look()) === JSON.stringify(blue),
        'and asking twice changes nothing more',
        twice.say,
      )
      await run('level', { part: 'music', percent: 60 })
      c.ok(
        await p.evaluate(() => parlor.sing.levels.music === 60 && parlor.mate.c.context().music === 60),
        'all of the music goes to an exact level',
      )
      await run('level', { part: 'music', percent: 78 })
      await run('scene_change', { to: 'original' })
      await p.click('#s-play')
      for (const to of ['dreamy', 'red lights', 'original']) await run('scene_change', { to })
      c.ok(!(await look()).playing, 'a change that comes after Stop stays quiet')
      await p.click('#s-play')
      await p.waitForFunction(() => parlor.room.playing)
      c.ok((await state()).scene?.title === one.scene.title, 'and Play still plays the scene')
    }
    // A song she holds opens as the song. An unsure guess asks once.
    await act('memory', { text: 'all is calm all is bright' })
    c.ok(
      await p.evaluate(
        () => parlor.sing.view === 'song' && /Silent Night/.test(parlor.room.lesson.song.title),
      ),
      'a line from Silent Night opens Silent Night',
    )
    await act('memory', { text: 'September' })
    await p.waitForSelector('.pair button >> nth=1', { timeout: 1000 }).catch(() => {})
    c.ok((await p.locator('.pair button').count()) === 2, 'an unsure guess asks one question')
    await p.click('.pair button >> nth=0')
    await p.waitForTimeout(250)
    c.ok(
      (await p.locator('.pair button:text-is("No")').count()) === 0 &&
        /Earth, Wind/.test(await p.textContent('#s-say')),
      'and takes yes for an answer',
    )
    await act('song', { title: 'Jingle Bells' })
    c.ok(
      await p.evaluate(() => !parlor.sing.scenes.scene && parlor.sing.view === 'song'),
      'another song ends the scene',
    )
    await act('memory', { text: FESTIVAL })
    await act('home')
    await p.click('.card-song:has-text("Play your own")')
    await p.waitForFunction(() => parlor.room.jam.on)
    c.ok(
      await p.evaluate(() => !parlor.room.arr.tracks.some((t) => t.id.startsWith('made-'))),
      'Play your own starts clean after a scene',
    )
    // Every new screen, at every size, whole and big enough to tap.
    const fit = () => {
      const g = document.getElementById('sing'),
        W = innerWidth,
        H = innerHeight,
        out = [],
        l = [...g.querySelectorAll('button, input, select')].filter(
          (e) => e.offsetParent && !e.closest('#s-panel'),
        )
      for (const e of l) {
        const r = e.getBoundingClientRect(),
          n = e.id || e.textContent
        if (
          r.left < -0.5 ||
          r.right > W + 0.5 ||
          (r.bottom > H + 0.5 && !e.closest('#s-list')) ||
          r.top < -0.5
        )
          out.push(`cut off: ${n}`)
        if (r.height < 43.5) out.push(`small: ${n} ${r.height}`)
      }
      for (let i = 0; i < l.length; i++)
        for (let j = i + 1; j < l.length; j++) {
          const A = l[i].getBoundingClientRect(),
            B = l[j].getBoundingClientRect()
          if (
            Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 &&
            Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1
          )
            out.push(`overlap: ${l[i].id || l[i].textContent} and ${l[j].id || l[j].textContent}`)
        }
      if (g.scrollHeight > g.clientHeight + 1 && !document.getElementById('s-list').offsetParent)
        out.push(`scrolls ${g.scrollHeight - g.clientHeight}`)
      if (g.scrollWidth > g.clientWidth + 1) out.push('scrolls sideways')
      return out
    }
    await act('home', {}, q)
    for (const [w, h] of [
      [390, 664],
      [430, 740],
      [440, 760],
      [768, 1024],
      [1440, 900],
    ]) {
      await q.setViewportSize({ width: w, height: h })
      const bad = []
      for (const [name, go] of [
        ['home', () => act('home', {}, q)],
        ['question', () => q.click('#s-back-to')],
        ['Chicago', () => act('memory', { text: FESTIVAL }, q)],
        ['unsure', () => act('memory', { text: 'September' }, q)],
        ['near a song', () => act('memory', { text: SHOWS }, q)],
        ['changing', () => q.click('#s-change')],
      ]) {
        await go()
        await q.waitForTimeout(250)
        const r = await q.evaluate(fit)
        if (r.length) bad.push(name, r)
      }
      c.ok(!bad.length, `every memory screen fits ${w} by ${h}`, bad)
      await act('home', {}, q)
    }
    await p.context().close()
    await q.context().close()
  },
  async instruments() {
    const p = await open(),
      packs = await p.$$eval('#packs button', (b) => b.map((x) => x.textContent)),
      heard = {}
    for (const k of packs) {
      await p.click(`#packs button:text-is("${k}")`)
      await p.waitForSelector(`#packs button.on:text-is("${k}")`)
      const n = await p.locator('#ins-list button').count()
      for (let i = 0; i < n; i++) {
        await p.locator('#ins-list button').nth(i).click()
        await p.waitForFunction(
          (i) => document.querySelectorAll('#ins-list button')[i].classList.contains('on'),
          i,
        )
        const [id, on, off] = await p.evaluate(async () => {
          await quiet()
          const id = parlor.room.instrument,
            low = /bass/.test(id) ? 40 : 64,
            h = hear(900)
          note([low], 850)
          const on = Math.max(...steps((await h)[0], 6))
          await wait(200)
          parlor.engine.panic()
          await wait(500)
          return [id, on, rms((await hear(150))[0])]
        })
        heard[id] = [+on.toFixed(4), +off.toFixed(5)]
      }
    }
    c.ok(
      packs.length === 5 && Object.keys(heard).length === 29,
      'five packs, twenty nine instruments',
      packs,
    )
    c.ok(
      Object.values(heard).every(([on, off]) => on > 0.004 && off < 0.0005),
      'every instrument sounds, and Escape silences it',
      heard,
    )
    await p.click('#packs button:text-is("Winter Chapel")')
    await p.click('#ins-list button >> nth=2')
    const gate = async (t) => {
      await p.click(`#sound-panel button:text-is("${t}")`)
      return p.evaluate(async () => {
        await quiet()
        const h = hear(1800)
        note([64], 1700)
        return rms((await h)[0], 0.6, 0.9)
      })
    }
    const goes = await gate('Keeps going'),
      once = await gate('Plays once')
    c.ok(goes > once * 6, 'While held: Keeps going holds, Plays once lets go', [goes, once])
    await p.click('#sound-panel button:text-is("Keeps going")')
    const slow = await p.evaluate(async () => {
      const f = async () => {
        await quiet()
        const h = hear(700)
        note([64], 690)
        return rms((await h)[0], 0.05, 0.3)
      }
      const a = await f()
      parlor.room.setSound({ attack: 1.5 })
      const b = await f()
      parlor.room.setSound({ attack: 0.004, rings: 1.5 })
      await quiet()
      note([64], 200)
      await wait(700)
      const c = rms((await hear(200))[0])
      return [a, b, c]
    })
    c.ok(slow[0] > slow[1] * 1.7, 'Starts in eases the note in', slow.slice(0, 2))
    c.ok(slow[2] > 0.003, 'Rings for keeps it going after the key', slow[2])
    await seg(p, 'scope-mode', 'Flat')
    c.ok(
      await p.evaluate(() => document.querySelector('#scope-mode .on').textContent === 'Flat'),
      'Flat and Deep switch the picture',
    )
    await seg(p, 'scope-mode', 'Deep')
    await seg(p, 'view', 'Instruments')
    const cards = await p.locator('#instruments .ins').count()
    await p.screenshot({ path: `${OUT}/parlor-instruments.png` })
    await p.locator('#instruments .ins button:text-is("Play this")').first().click()
    c.ok(
      cards === 29 && (await p.evaluate(() => parlor.room.instrument)) === 'concert_grand',
      'the Instruments view shows all twenty nine and picks one',
      cards,
    )
    await seg(p, 'view', 'Music')
    c.ok(await p.isVisible('#stage'), 'and Music comes back')
  },
  // The Animals pack on a phone: picked from the menu, a tune on the owl, what each one says over a song, and one tap that is a whole howl.
  async animals() {
    const p = await visit({ width: 390, height: 844 }),
      ask = (t) => p.evaluate((t) => parlor.mate.send(t), t),
      say = () => p.textContent('#s-say'),
      keys = () => p.evaluate(() => parlor.room.instrument)
    await p.click('#s-list button:has-text("Play your own")')
    const menu = await p.$$eval('#s-sound optgroup[label=Animals] option', (o) =>
      o.map((x) => x.textContent),
    )
    c.ok(
      menu.length === 12 && menu[0] === 'Bear',
      'animals: all twelve are in My keys on a phone',
      menu.join(', '),
    )
    await p.selectOption('#s-sound', 'owl')
    await p.waitForFunction(() => parlor.room.instrument === 'owl')
    const tune = await p.evaluate(async () => {
      parlor.room.setSound({ room: 0 })
      const out = []
      for (const q of [60, 64, 67]) {
        await quiet()
        const h = hear(600)
        note([q], 550)
        const [x] = await h,
          hz = 440 * 2 ** ((q + 12 - 69) / 12),
          near = [-2, -1, 0, 1, 2].map((d) => tone(x, hz * 2 ** (d / 12)))
        out.push(near.indexOf(Math.max(...near)) - 2)
      }
      return out
    })
    c.ok(
      tune.every((d) => d === 0),
      'animals: the owl plays C, E and G in tune, an octave up',
      tune,
    )
    await p.selectOption('#s-sound', 'wolf')
    await p.waitForFunction(() => parlor.room.instrument === 'wolf')
    const howl = await p.evaluate(async () => {
      await quiet()
      const h = hear(2600)
      note([64], 60)
      const s = steps((await h)[0], 13)
      parlor.engine.panic()
      await wait(500)
      return [...s.map((v) => +v.toFixed(4)), rms((await hear(200))[0])]
    })
    c.ok(
      howl.slice(1, 12).every((v) => v > 0.01) && howl.at(-1) < 0.0005,
      'animals: one short tap is a whole howl, and Escape stops it',
      howl,
    )
    await ask('make me sound like a cat')
    await p.waitForFunction(() => parlor.room.instrument === 'cat')
    c.ok(
      /Your keys are a cat now/.test(await say()) && (await p.inputValue('#s-sound')) === 'cat',
      'animals: asked for by name, and the menu follows',
      await say(),
    )
    await p.evaluate(() => {
      parlor.engine.setMusic(60)
    })
    const quietly = await p.evaluate(async () => {
        await quiet()
        return rms((await hear(400))[0])
      }),
      silentOnes = []
    for (const a of menu.map((m) => m.toLowerCase())) {
      const h = p.evaluate(async () => {
        const s = steps((await hear(1100))[0], 11)
        return Math.max(...s)
      })
      await ask(`what does the ${a} say`)
      if (!((await h) > 0.01)) silentOnes.push(a)
      await p.evaluate(() => quiet())
    }
    c.ok(
      quietly < 0.0005 && !silentOnes.length && (await keys()) === 'cat',
      'animals: each one answers when Kai is asked what it says, and the keys stay a cat',
      silentOnes,
    )
    await ask('play Silent Night')
    await p.waitForFunction(() => parlor.room.playing)
    await ask('what does the whale say')
    await p.waitForTimeout(300)
    c.ok(
      await p.evaluate(() => parlor.room.playing && parlor.room.lesson.song.title === 'Silent Night'),
      'animals: a whale over a song leaves the song playing',
      await say(),
    )
    await p.screenshot({ path: `${OUT}/parlor-animals.png` })
    await ask('play me something original')
    await p.waitForFunction(() => parlor.room.arr.made && parlor.room.playing)
    await ask('play that on owls')
    await p.waitForFunction(
      () =>
        parlor.room.arr.made.lead === 'owl' &&
        parlor.engine.nodes.get('made-lead')?.instrument === 'owl',
    )
    const lead = await p.evaluate(async () => {
      const { room, engine } = parlor
      for (const t of room.arr.tracks)
        if (t.id !== 'made-lead')
          engine.nodes.get(t.id)?.gain.gain.setValueAtTime(0, engine.ctx.currentTime)
      let best = 0
      const n = engine.nodes.get('made-lead'),
        b = new Float32Array(1024),
        end = performance.now() + 9000
      while (performance.now() < end && best < 0.02) {
        n.meter.getFloatTimeDomainData(b)
        best = Math.max(best, rms(b))
        await wait(20)
      }
      return [n.instrument, best]
    })
    c.ok(
      lead[0] === 'owl' && lead[1] >= 0.02,
      'animals: an owl takes the tune of a piece Kai made up',
      lead,
    )
    await p.context().close()
  },
  // Asked out loud, Kai answers out loud. A stand-in makes the voice here; kai-speech.mjs uses the real one.
  async aloud() {
    const p = await (
        await a.ctx.browser().newContext({ viewport: { width: 1440, height: 900 } })
      ).newPage(),
      asked = [],
      n = 48000,
      wav = Buffer.alloc(44 + n * 4)
    p.setDefaultTimeout(9000)
    p.on('pageerror', (e) => a.errors.push(e.message))
    wav.write('RIFF')
    wav.writeUInt32LE(36 + n * 4, 4)
    wav.write('WAVEfmt ', 8)
    wav.writeUInt32LE(16, 16)
    wav.writeUInt16LE(1, 20)
    wav.writeUInt16LE(1, 22)
    wav.writeUInt32LE(48000, 24)
    wav.writeUInt32LE(96000, 28)
    wav.writeUInt16LE(2, 32)
    wav.writeUInt16LE(16, 34)
    wav.write('data', 36)
    wav.writeUInt32LE(n * 4, 40)
    for (let i = 0; i < n * 2; i++) wav.writeInt16LE(Math.round(9000 * Math.sin(i / 20)), 44 + i * 2)
    await p.route('**/api/health', (r) =>
      r.fulfill({
        json: {
          app: 'musicmaker',
          llm: { ok: false },
          stt: { state: 'ready' },
          tts: { state: 'ready' },
        },
      }),
    )
    await p.route('**/api/tts', (r) => {
      asked.push(r.request().postDataJSON())
      return r.fulfill({ contentType: 'audio/wav', body: wav })
    })
    await p.goto(a.url + '/parlor/')
    await p.waitForFunction(() => window.parlor?.speech.voiced)
    await p.click('#cover button:last-of-type')
    await p.waitForFunction(
      () => parlor.engine.ctx?.state === 'running' && document.getElementById('cover').hidden,
    )
    const speak = (text) =>
        p.evaluate((text) => parlor.speech.emit('heard', { text, epoch: parlor.session.epoch }), text),
      talking = (on) => p.waitForFunction((on) => parlor.speech.talking === on, on),
      rest = () => p.waitForTimeout(500),
      say = () => p.textContent('#s-say')
    await p.evaluate(() => {
      parlor.speech.once = true
    })
    await speak('Kai, play Silent Night')
    await talking(true)
    c.ok(
      asked.length === 1 &&
        asked[0].text === (await say()) &&
        asked[0].voice === 'savannah' &&
        (await p.evaluate(() => parlor.room.playing && parlor.engine.bandLevel < 0.2)),
      'aloud: asked for a song by voice, she says her answer and the band makes room',
      [asked, await say()],
    )
    await talking(false)
    c.ok(
      await p.evaluate(() => parlor.engine.bandLevel === 1),
      'aloud: the band comes back when she is done',
    )
    await speak('Kai, what is my favorite color')
    await talking(true)
    c.ok(
      /can't do that/.test(asked.at(-1).text),
      'aloud: something she cannot do still gets a spoken answer',
      asked.at(-1).text,
    )
    await p.keyboard.press('Escape')
    await p.waitForTimeout(80)
    c.ok(await p.evaluate(() => !parlor.speech.talking), 'aloud: Escape stops her talking')
    const was = asked.length
    await p.evaluate(() => parlor.mate.send('add drums'))
    await rest()
    c.ok(asked.length === was, 'aloud: a typed request is answered in writing only')
    await p.evaluate(() => parlor.sing.hide())
    await p.evaluate(() => {
      parlor.speech.once = false
      parlor.speech.first = true
    })
    await speak('tell me about your day')
    await talking(true)
    c.ok(
      asked.length === was + 1,
      'aloud: in the Studio, the first thing said after opening the microphone is always answered',
      asked.at(-1)?.text,
    )
    await talking(false)
    await speak('and now the weather')
    await rest()
    c.ok(asked.length === was + 1, 'aloud: after that, talk that is not meant for her is left alone')
    await p.context().close()
  },
  async piano() {
    const p = await open(),
      test = (key, lo, hi, how) =>
        p.evaluate(
          async ([key, lo, hi, how]) => {
            const { room } = parlor,
              f = async (v) => {
                room.preset('Concert')
                room.setSound({ [key]: v })
                await quiet()
                const h = hear(how === 'late' ? 1500 : 800),
                  n = note(how === 'low' ? [40] : [64], how === 'late' ? 250 : 780, 90),
                  [l, r] = await h
                await n
                return how === 'loud'
                  ? rms(l)
                  : how === 'sharp'
                    ? sharp(l)
                    : how === 'front'
                      ? Math.max(...l.map(Math.abs)) / rms(l, 0.4)
                      : how === 'late'
                        ? rms(l, 0.45, 0.9)
                        : how === 'low'
                          ? rms(l)
                          : how === 'wide'
                            ? rms(l.map((v, i) => v - (r[i] ?? 0))) / rms(l)
                            : how === 'end'
                              ? rms(l, 0.7) / rms(l, 0, 0.2)
                              : 0
              }
            return [await f(lo), await f(hi)]
          },
          [key, lo, hi, how],
        )
    for (const [key, lo, hi, how, x, what] of [
      ['loudness', 30, 120, 'loud', 2, 'Loudness'],
      ['brightness', -45, 45, 'sharp', 1.3, 'Brightness'],
      ['hammers', -50, 50, 'front', 1.15, 'Hammers'],
      ['warmth', -50, 50, 'low', 1.3, 'Warmth'],
      ['rings', 5, 100, 'end', 1.5, 'Rings for'],
      ['dampers', 0.05, 3, 'late', 3, 'Dampers'],
      ['room', 0, 100, 'late', 1.3, 'Room'],
      ['width', 0, 150, 'wide', 1.2, 'Width'],
    ]) {
      const r = await test(key, lo, hi, how)
      c.ok(
        r[1] > r[0] * x,
        `${what} changes the piano`,
        r.map((v) => +v.toFixed(4)),
      )
    }
    const dyn = await p.evaluate(async () => {
      const f = async (d, v) => {
        parlor.room.setSound({ dynamics: d })
        await quiet()
        const h = hear(500)
        note([64], 480, v)
        return rms((await h)[0])
      }
      parlor.room.preset('Concert')
      return [(await f(100, 115)) / (await f(100, 35)), (await f(0, 115)) / (await f(0, 35))]
    })
    c.ok(dyn[0] > 2 && dyn[1] < 1.35, 'Dynamics: full follows your touch, zero levels it', dyn)
    const tune = await p.evaluate(async () => {
      const { ctx, bank } = parlor.engine
      void ctx
      void bank
      const seen = []
      const f = async (t) => {
        parlor.room.setSound({ tune: t })
        parlor.engine.liveOn('q', 64, 90)
        const v = [...(parlor.engine.nodes.get('live').w ? [1] : [])]
        await wait(30)
        parlor.engine.liveOff('q')
        return v.length
      }
      await f(0)
      void seen
      await quiet()
      const beat = async (t) => {
        parlor.room.preset('Concert')
        parlor.room.setSound({ tune: t })
        await quiet()
        const h = hear(1000)
        note([64], 990)
        const s = steps((await h)[0], 24).slice(5)
        let up = 0
        for (let i = 1; i < s.length; i++) up += Math.max(0, s[i] - s[i - 1])
        return up / s[0]
      }
      return [await beat(0), await beat(100)]
    })
    c.ok(tune[1] > tune[0] * 1.3, 'Out of tune makes the strings beat', tune)
    const pre = []
    for (const n of ['Concert', 'Studio', 'Felt', 'Bright pop', 'Honky-tonk']) {
      await seg(p, 'presets', n)
      pre.push(await p.evaluate(() => JSON.stringify(parlor.engine.sound('concert_grand'))))
    }
    c.ok(
      new Set(pre).size === 5 && (await p.textContent('#presets .on')) === 'Honky-tonk',
      'five presets, each different, and the chosen one is marked',
    )
    await slide(p, '#sound-panel input[aria-label="Brightness"]', 900)
    c.ok(
      (await p.evaluate(() => parlor.engine.sound('concert_grand').brightness)) === 40,
      'dragging a slider sets it',
    )
  },
  async modulators() {
    const p = await open(),
      names = await p.$$eval('#mods button', (b) => b.map((x) => x.textContent))
    c.ok(
      names.join() === 'Punch,Delay,Stutter,Answer,Side to side,Pile up,Cathedral,Shimmer,Breathe,Ghost',
      'all ten modulators are there',
    )
    const run = async (id, name, how, hold, ms) => {
      await p.click('#ins-list button >> nth=0')
      const f = () =>
        p.evaluate(
          async ([how, hold, ms]) => {
            await quiet()
            const h = hear(ms),
              n = note([60, 64], hold, 100),
              [l, r] = await h
            await n
            const bal = steps(l, 12).map((v, i) => v / (steps(r, 12)[i] + 1e-6))
            return {
              tail: rms(l, (hold + 150) / ms),
              wob: rise(steps(l.slice(0, Math.floor((l.length * hold) / ms)), 26).slice(3)),
              side: ratio(bal),
              octave: tone(l, 130.81),
              front: rms(l, 0.02, 0.12) / rms(l, 0.3, 0.5),
              body: rms(l, 0.05, hold / ms),
            }[how]
          },
          [how, hold, ms],
        )
      const off = await f()
      await p.click(`#mods button:text-is("${name}")`)
      const on = await f()
      const lit = await p.evaluate(
        (n) => [...document.querySelectorAll('#mods .on')].map((b) => b.textContent).join() === n,
        name,
      )
      await p.click(`#mods button:text-is("${name}")`)
      return [off, on, lit]
    }
    await p.evaluate(() => {
      parlor.room.setSound({ room: 0, dampers: 0.08 })
      parlor.room.setTempo(120)
    })
    for (const [id, name, how, hold, ms, up, what] of [
      ['punch', 'Punch', 'body', 600, 700, 1.15, 'pushes the sound up'],
      ['delay', 'Delay', 'tail', 200, 1300, 4, 'repeats after the note'],
      ['stutter', 'Stutter', 'wob', 1300, 1400, 2, 'chops a held note'],
      ['answer', 'Answer', 'tail', 200, 1700, 4, 'plays it back'],
      ['side', 'Side to side', 'side', 1900, 2000, 2, 'moves between the ears'],
      ['pile', 'Pile up', 'octave', 600, 700, 5, 'adds octaves'],
      ['cathedral', 'Cathedral', 'tail', 250, 1500, 4, 'rings on'],
      ['shimmer', 'Shimmer', 'tail', 250, 1500, 4, 'glows after'],
      ['breathe', 'Breathe', 'wob', 1300, 1400, 1.5, 'swells on the beat'],
    ]) {
      const r = await run(id, name, how, hold, ms)
      c.ok(
        r[1] > r[0] * up && r[2],
        `${name} ${what}`,
        r.slice(0, 2).map((v) => +v.toFixed(4)),
      )
    }
    const g = await run('ghost', 'Ghost', 'front', 900, 1800)
    c.ok(g[1] < g[0] * 0.6, 'Ghost arrives backwards', g.slice(0, 2))
    await p.click('#mod-sliders')
    await slide(p, '#mod-panel input[aria-label="Delay"]', 800)
    c.ok(
      (await p.evaluate(() => parlor.room.modState('delay').amount)) === 80 &&
        (await p.isVisible('#mod-panel')),
      'Sliders opens the amounts',
    )
  },
  // A named song, a key and a style to jam on: the right chords, heard, in the Studio and on the Sing screen, with a loop on top.
  async jamOn() {
    const p = await open(),
      ask = async (t) => {
        await p.fill('#say', t)
        await p.click('#ask button')
        await p.waitForFunction(
          (t) =>
            parlor.room.playing &&
            !parlor.mate.busy &&
            [...document.querySelectorAll('.msg')].some((m) => m.textContent.includes(t)),
          t,
        )
        await p.waitForTimeout(200)
        return p.evaluate(() => ({
          title: parlor.room.arr.jam?.title,
          key: parlor.room.arr.jam?.key,
          feel: parlor.room.arr.jam?.feel,
          bpm: parlor.room.arr.bpm,
          vamp: parlor.room.arr.vamp,
          chart: parlor.room.arr.chart?.map((c) => c.name).join(' '),
          said: [...document.querySelectorAll('.msg.kai p')].at(-1)?.textContent,
          words: document.getElementById('words').textContent,
        }))
      }
    const w = await ask('jam with me on Wonderwall')
    c.ok(
      w.title === 'Wonderwall' &&
        w.bpm === 87 &&
        w.chart.startsWith('F#m7 A Esus4 Bsus4') &&
        /Jamming on Wonderwall/.test(w.words),
      'jam on Wonderwall puts up its chords and speed',
      w,
    )
    const each = await p.evaluate(async () => {
      const { room } = parlor,
        out = {}
      for (const id of ['drums', 'bass', 'guitar']) {
        room.part(id, 'solo')
        await wait(3200)
        const [l] = await hear(1500)
        out[id] = +rms(l).toFixed(4)
        room.part(id, 'solo')
      }
      return out
    })
    c.ok(
      Object.values(each).every((v) => v > 0.003),
      'drums, bass and guitar are each heard',
      each,
    )
    await p.screenshot({ path: `${OUT}/parlor-jam-on.png` })
    const h = await ask('play Hotel California')
    c.ok(
      h.title === 'Hotel California' && h.chart.startsWith('Bm F#7 A E'),
      'in the Studio, a song by name starts a jam instead of a refusal',
      h,
    )
    const b = await ask('give me a 12 bar blues in E')
    c.ok(
      b.vamp === 'blues' && !b.title && b.chart === 'E7 E7 E7 E7 A7 A7 E7 E7 B7 A7 E7 B7',
      'a 12 bar blues in E takes over from the jam, with its twelve bars',
      b,
    )
    const r = await ask('play some reggae')
    c.ok(r.feel === 'reggae', 'reggae', r)
    const x = await ask('jam on Purple Haze')
    c.ok(
      !x.title && /do not know the chords to Purple Haze/.test(x.said),
      'a song she does not know is said plainly, and she listens',
      x,
    )
    await p.context().close()
    const q = await visit({ width: 390, height: 844 })
    await q.evaluate(() => parlor.mate.send('jam on Creep'))
    await q.waitForFunction(
      () => parlor.room.playing && parlor.room.arr.jam?.title === 'Creep' && parlor.sing.view === 'own',
    )
    await q.waitForTimeout(400)
    c.ok(await q.isVisible('#s-keys'), 'on the Sing screen the keys are up for the player')
    await q.screenshot({ path: `${OUT}/parlor-jam-on-phone.png` })
    await q.click('#s-play')
    await q.waitForFunction(() => !parlor.room.playing)
    await q.click('#s-play')
    await q.waitForFunction(() => parlor.room.playing)
    c.ok(
      await q.evaluate(
        () =>
          parlor.room.arr.jam?.title === 'Creep' &&
          document.getElementById('s-title').textContent === 'Creep',
      ),
      'Stop and then Play carries on with the same jam, under its name',
    )
    await q.evaluate(() => parlor.mate.send('play G D Em C'))
    await q.waitForFunction(() => parlor.room.playing && parlor.room.arr.vamp === 'chords')
    c.ok(await q.evaluate(() => !parlor.room.arr.jam), 'chords they name take over from the jam')
    await q.context().close()
  },
  async jam() {
    const p = await open()
    await p.evaluate(() => {
      parlor.engine.trace = []
      parlor.room.setTempo(150)
    })
    await p.click('#jam')
    const parts = () => p.evaluate(() => parlor.room.band.map((t) => t.id).join())
    await p.waitForFunction(() => parlor.engine.trace.some((n) => n.track === 'drums'))
    c.ok((await parts()) === 'drums', 'drums come in at once')
    await p.evaluate((x) => follow(x), C)
    await p.waitForFunction(() => parlor.room.band.length === 2, null, { timeout: 14000 })
    c.ok((await parts()) === 'drums,bass', 'bass comes in once it knows the chords')
    await p.waitForFunction(() => parlor.room.band.length === 4, null, { timeout: 14000 })
    c.ok((await parts()) === 'drums,bass,voices,strings', 'then voices and low strings')
    const names = () =>
      p.evaluate(() =>
        parlor.room
          .reading()
          .chords.map((x) => x.replace(/(maj)?7$|6$/, ''))
          .join(' '),
      )
    c.ok((await names()) === 'C G Am F', 'it hears the chords that were played', await names())
    c.ok(
      /C major/.test(await p.textContent('#words')),
      'and shows the key',
      await p.textContent('#words'),
    )
    await p.evaluate(() => {
      parlor.engine.trace = []
    })
    await p.waitForTimeout(7000)
    const fit = await p.evaluate(() => {
      const s = parlor.engine.scheduler,
        { chords } = parlor.room.arr.harmony,
        o = s.timeline.at(-1).origin,
        L = 16,
        t = parlor.engine.trace.filter((n) => ['bass', 'voices', 'strings'].includes(n.track))
      const ok = t.filter((n) => {
        const b = (((n.beat - o) % L) + L) % L,
          h = chords.find((x) => b >= x.start - 0.01 && b < x.start + x.dur - 0.01)
        return h && (n.track === 'bass' || h.pcs.includes(n.pitch % 12))
      })
      return [ok.length, t.length]
    })
    c.ok(fit[1] > 8 && fit[0] / fit[1] > 0.9, 'what they play fits the chords', fit)
    await p.screenshot({ path: `${OUT}/parlor-jam.png` })
    const both = await p.evaluate(() => {
      const f = parlor.room.arr.form.map((x) => x.parts)
      return (
        f[0].includes('voices') !== f[1].includes('voices') &&
        f[0].includes('strings') !== f[1].includes('strings')
      )
    })
    c.ok(both, 'voices and low strings take turns')
    await p.evaluate((x) => follow(x), [C[2], C[3], C[0], C[1]])
    await p.waitForFunction(
      () => /^Am\S* F\S* C\S* G/.test(parlor.room.reading().chords.join(' ')),
      null,
      { timeout: 14000 },
    )
    c.ok(true, 'and it follows when the chords change', await names())
    const say = async (t) => {
      const n = await p.locator('.msg.kai:not(.wait)').count()
      await p.fill('#say', t)
      await p.press('#say', 'Enter')
      await p.waitForFunction((n) => document.querySelectorAll('.msg.kai:not(.wait)').length > n, n)
      return (await p.locator('.msg.kai:not(.wait)').last().innerText()).replace(/\s+/g, ' ')
    }
    c.ok(/You are in|sounds like/.test(await say('what key am I in?')), 'asked for the key, it answers')
    c.ok(
      /WORKED THROUGH 1 TOOL/i.test(await say('drop the bass')) && !(await parts()).includes('bass'),
      'drop the bass, with a row that says what was done',
    )
    await p.waitForTimeout(3300)
    c.ok(!(await parts()).includes('bass'), 'and it stays out')
    await say('bring the bass back')
    c.ok((await parts()).includes('bass'), 'bring it back')
    await p.evaluate(() => unfollow())
    await p.waitForTimeout(400)
    const before = await p.evaluate(async () => rms((await hear(700))[0]))
    await say('fade out')
    await p.waitForTimeout(3600)
    const mid = await p.evaluate(async () => rms((await hear(700))[0]))
    c.ok(mid < before * 0.75, 'fade out gets quieter over four bars', [before, mid])
    await p.waitForFunction(() => !parlor.room.playing)
    c.ok((await parts()).split(',').length === 4, 'then stops, and keeps the parts')
    await p.click('#tiles .tile:has-text("Low strings")')
    c.ok(!(await parts()).includes('strings'), 'a tile takes a part out')
    const lost = await say('the weather is lovely')
    c.ok(/can't do that/.test(lost), 'it says when it does not understand', lost)
  },
  async loops() {
    const p = await open()
    await p.evaluate(() => parlor.room.setTempo(180))
    await seg(p, 'count', 'None')
    await seg(p, 'lengths', 'Any')
    const beat = (b) =>
      p.waitForFunction((b) => parlor.engine.scheduler.playing && parlor.engine.beatNow() >= b, b, {
        polling: 5,
      })
    await p.keyboard.press('Space')
    await beat(0)
    for (const [k, b] of [
      ['a', 0.1],
      ['d', 2.1],
      ['g', 4.1],
      ['k', 6.1],
    ]) {
      await beat(b)
      await p.keyboard.press(k, { delay: 120 })
    }
    await p.keyboard.press('Space')
    await p.waitForFunction(() => parlor.room.loops.state === 'idle' && parlor.room.layers.length === 1)
    let s = await p.evaluate(() => ({
      bars: parlor.room.arr.bars,
      raw: parlor.room.layers[0].raw.map((n) => n.start),
      at: parlor.room.layers[0].notes.map((n) => n.start),
      row: document.querySelectorAll('.layer').length,
    }))
    c.ok(
      s.bars === 2 && s.raw.length === 4 && s.row === 1,
      'Space records a loop with computer keys, two bars long',
      s,
    )
    const off = (x) => Math.max(...x.map((v) => Math.abs(v - Math.round(v * 2) / 2)))
    c.ok(off(s.at) < off(s.raw) * 0.3, 'Quantize pulls it to the beat by the Tightness', [
      off(s.raw),
      off(s.at),
    ])
    await seg(p, 'quantize', 'Off')
    c.ok(
      await p.evaluate(() => {
        const l = parlor.room.layers[0]
        return l.notes.every((n, i) => n.start === l.raw[i].start)
      }),
      'Quantize off is your own timing',
    )
    await seg(p, 'quantize', 'On')
    await slide(p, '#tight input', 1000)
    c.ok(
      await p.evaluate(() =>
        parlor.room.layers[0].notes.every((n) => Math.abs(n.start * 4 - Math.round(n.start * 4)) < 1e-6),
      ),
      'Tightness 100% is exactly on it',
    )
    await p.evaluate(() => {
      parlor.engine.trace = []
    })
    await p.waitForTimeout(6000)
    const heard = await p.evaluate(() => {
      const id = parlor.room.layers[0].id,
        b = parlor.engine.trace.filter((n) => n.track === id && n.pitch === 60).map((n) => n.beat)
      return b.slice(1).map((x, i) => x - b[i])
    })
    c.ok(
      heard.length && heard.every((d) => Math.abs(d - 8) < 0.01),
      'and it goes round without skipping',
      heard,
    )
    await p.click('#rec')
    await p.waitForFunction(() => parlor.room.loops.state === 'recording')
    const top = await p.evaluate(() => parlor.room.loops.job.top)
    for (const b of [0, 4, 8, 12]) {
      await beat(top + b + 0.05)
      await p.keyboard.press('h', { delay: 80 })
    }
    await p.click('#rec')
    await p.waitForFunction(() => parlor.room.loops.state === 'idle')
    s = await p.evaluate(() => ({
      bars: parlor.room.arr.bars,
      n: parlor.room.layers.map((l) => l.notes.length),
    }))
    c.ok(
      s.bars === 4 && s.n[0] === 8,
      'Grows: a longer second layer stretches the loop and the first one repeats',
      s,
    )
    await seg(p, 'kind', 'Goes round')
    await p.keyboard.press('Space')
    await p.waitForFunction(() => parlor.room.loops.state === 'recording')
    await p.keyboard.press('j', { delay: 60 })
    await p.waitForFunction(() => parlor.room.layers.length === 3)
    await p.waitForTimeout(500)
    await p.keyboard.press('l', { delay: 60 })
    await p.waitForFunction(() => parlor.room.layers[2].raw.length === 2)
    await p.keyboard.press('Space')
    c.ok(
      (await p.evaluate(() => parlor.room.arr.bars)) === 4 &&
        (await p.evaluate(() => parlor.room.loops.state)) === 'idle',
      'Goes round: the length holds and notes join as you play',
    )
    await p.locator('.layer button:text-is("On")').first().click()
    c.ok(await p.evaluate(() => parlor.room.layers[0].mute), 'a layer can be switched off')
    await p.locator('.layer button').last().click()
    c.ok((await p.evaluate(() => parlor.room.layers.length)) === 2, 'and removed')
    await p.keyboard.press('Meta+z')
    c.ok((await p.evaluate(() => parlor.room.layers.length)) === 3, 'and undo brings it back')
    await p.screenshot({ path: `${OUT}/parlor-loops.png` })
    await p.click('#mods button:text-is("Cathedral")')
    await p.click('#save')
    await p.fill('#shelf input[type=text]', 'Kitchen waltz')
    await p.click('#shelf button:text-is("Save")')
    await p.click('#save')
    const [d] = await Promise.all([
        p.waitForEvent('download'),
        p.click('#shelf button:text-is("Save to a file")'),
      ]),
      file = path.join(OUT, 'saved.parlor.json')
    await d.saveAs(file)
    const want = await p.evaluate(() => JSON.stringify(parlor.room.arr.tracks))
    c.ok(
      /Kitchen waltz/.test(d.suggestedFilename()),
      'Save keeps it in the app and in a file',
      d.suggestedFilename(),
    )
    await p.click('#empty')
    c.ok(
      await p.evaluate(() => !parlor.room.arr.tracks.length && !parlor.room.playing),
      'New empty loop clears the page',
    )
    await p.reload()
    await enter(p)
    await p.click('#open')
    await p.click('.saved button:text-is("Open")')
    const back = () =>
      p.evaluate(() => ({
        t: JSON.stringify(parlor.room.arr.tracks),
        m: parlor.room.modState('cathedral').on,
        n: parlor.session.name,
      }))
    let r = await back()
    c.ok(
      r.t === want && r.m && r.n === 'Kitchen waltz',
      'after closing and coming back, Open brings back the notes and the sound',
    )
    await p.click('#empty')
    await p.click('#open')
    await p.setInputFiles('#shelf input[type=file]', file)
    await p.waitForFunction(() => parlor.room.layers.length === 3)
    r = await back()
    c.ok(r.t === want, 'and so does the file')
    fs.writeFileSync(path.join(OUT, 'bad.json'), '{"parlor":1}')
    await p.click('#open')
    await p.setInputFiles('#shelf input[type=file]', path.join(OUT, 'bad.json'))
    await p.waitForSelector('.msg.bad')
    c.ok((await back()).t === want, 'a wrong file is refused and nothing is lost')
  },
  async transport() {
    const p = await open()
    await slide(p, '#tempo input', 467)
    c.ok(
      (await p.evaluate(() => parlor.room.arr.bpm)) === 120 &&
        /120 beats a minute/.test(await p.textContent('#tempo')),
      'Tempo slider',
    )
    const tap = await p.evaluate(async () => {
      const at = []
      for (let i = 0; i < 4; i++) {
        at.push(performance.now())
        document.getElementById('tap').click()
        await wait(400)
      }
      return [parlor.room.arr.bpm, 180000 / (at[3] - at[0])]
    })
    c.ok(Math.abs(tap[0] - tap[1]) < 4 && tap[0] !== 120, 'Tap sets the tempo', tap)
    await p.evaluate(() => parlor.room.setTempo(150))
    const clicks = async (f) => {
      await p.evaluate(() => {
        parlor.engine.trace = []
      })
      await f()
      return p.evaluate(() => parlor.engine.trace.filter((x) => x.track === 'click').length)
    }
    await seg(p, 'click', 'Always')
    await p.keyboard.press('Enter')
    const on = await clicks(() => p.waitForTimeout(1200))
    c.ok(
      on >= 2 && (await p.textContent('#play')).startsWith('Stop'),
      'Enter plays, and Click Always clicks',
      on,
    )
    const pos = await p.textContent('#bar')
    await p.waitForTimeout(700)
    c.ok(
      pos !== (await p.textContent('#bar')) && (await p.locator('#beats .now').count()) === 1,
      'the bar and beat count along',
    )
    await slide(p, '#click-loud input', 0)
    await p.waitForTimeout(150)
    c.ok((await p.evaluate(() => parlor.engine.clickGain.gain.value)) < 0.01, 'Click loudness')
    await seg(p, 'click', 'Off')
    await p.waitForTimeout(200)
    c.ok((await clicks(() => p.waitForTimeout(900))) === 0, 'Click Off is silent')
    await p.keyboard.press('Enter')
    c.ok(
      (await p.textContent('#play')).startsWith('Play') && (await p.textContent('#bar')) !== '',
      'Enter stops',
    )
    await seg(p, 'click', 'While recording')
    await seg(p, 'count', '2 bars')
    const n = await clicks(async () => {
      await p.keyboard.press('Space')
      await p.waitForFunction(() => parlor.room.loops.state === 'recording', null, { timeout: 6000 })
    })
    c.ok(n >= 8 && n <= 10, 'Count in of two bars clicks eight times', n)
    await p.click('#play')
    c.ok((await p.evaluate(() => parlor.room.loops.state)) === 'idle', 'Stop cancels the recording')
    await p.click('#tiles .tile:has-text("Drums")')
    c.ok(
      await p.evaluate(() => parlor.room.playing && parlor.room.band[0].id === 'drums'),
      'the Drums tile starts the drums',
    )
    {
      const q = await open(),
        words = () => q.textContent('#words')
      await q.click('#words button:text-is("Play something for me")')
      await q.waitForFunction(() => parlor.room.playing && parlor.room.arr.made)
      await q.waitForTimeout(300)
      const on = await words(),
        title = await q.evaluate(() => parlor.room.arr.title)
      c.ok(
        on.includes(title) && /is playing this for you/.test(on) && !/listening/.test(on),
        'one button has Kai play something, and the panel names the piece',
        on,
      )
      const l = await q.evaluate(async () => rms((await hear(1500))[0]))
      c.ok(l > 0.01, 'and it can be heard with nobody playing', l)
      await q.screenshot({ path: path.join(OUT, 'parlor-made.png') })
      await q.click('#play')
      await q.waitForTimeout(300)
      const off = await words()
      await q.click('#words button:text-is("Play it again")')
      await q.waitForFunction(() => parlor.room.playing)
      await q.waitForTimeout(200)
      await q.click('#words button:text-is("Play something new")')
      await q.waitForFunction(
        (t) =>
          parlor.room.playing &&
          parlor.room.arr.made &&
          document.querySelector('#words h3')?.textContent === parlor.room.arr.title,
        title,
      )
      c.ok(
        off.includes(title) && !/is playing/.test(off),
        'stopped, it offers the same piece again or a new one',
        off,
      )
      await q.context().close()
    }
    {
      const q = await open()
      await q.evaluate(async () => {
        await parlor.mate.c.run([{ name: 'sing', args: { song: 'Silent Night' } }], {
          epoch: parlor.room.session.epoch,
        })
      })
      await q.click('#tiles .tile:has-text("Guitar")')
      const g = await q.evaluate(async () => {
        const { room, engine } = parlor
        room.part('guitar', 'solo')
        const s = engine.scheduler
        while (engine.beatNow() < s.timeline[0].origin + 2 * room.arr.bpb + 1) await wait(50)
        const [l] = await hear(1500)
        return [room.band.map((t) => t.id), rms(l)]
      })
      await q.click('#tiles .tile:has-text("Guitar")')
      const gone = await q.evaluate(() => !parlor.room.band.some((t) => t.id === 'guitar'))
      c.ok(
        g[0].includes('guitar') && g[1] > 0.01 && gone,
        'the Guitar tile brings a guitar in, it can be heard on its own, and the tile takes it out',
        [g, gone],
      )
      await q.context().close()
    }
    await p.evaluate(() => parlor.room.setTempo(200))
    await p.click('#song')
    s: {
      const f = await p.evaluate(() => [
        parlor.room.arr.form.length,
        document.getElementById('mode').textContent,
      ])
      c.ok(f[0] >= 5 && f[1] === 'Song', 'Whole song lays out sections', f)
    }
    await p.click('#song')
    c.ok(await p.evaluate(() => !parlor.room.arr.song), 'and goes back to the loop')
    await p.click('#tape')
    await p.waitForTimeout(1300)
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#tape')]),
      f = path.join(OUT, `tape${path.extname(d.suggestedFilename())}`)
    await d.saveAs(f)
    const len = await p.evaluate(async (b) => {
      const a = await parlor.engine.ctx.decodeAudioData(
        Uint8Array.from(atob(b), (x) => x.charCodeAt(0)).buffer,
      )
      return [a.duration, rms(a.getChannelData(0))]
    }, fs.readFileSync(f).toString('base64'))
    c.ok(len[0] > 0.9 && len[1] > 0.005, 'the red button makes a playable recording', [
      d.suggestedFilename(),
      ...len,
    ])
    await p.keyboard.press('Enter')
    await p.keyboard.press('ArrowRight')
    await p.keyboard.down('a')
    c.ok(
      await p.evaluate(() => [...parlor.engine.active.values()][0].pitch === 72),
      'arrows change octave',
    )
    await p.keyboard.up('a')
    await p.click('#oct-down')
    c.ok((await p.textContent('#octave')) === 'Octave: as played', 'so do the buttons')
    await p.keyboard.press('ArrowDown')
    c.ok((await p.evaluate(() => parlor.ui.loud)) < 1, 'the down arrow is a free hand on the loudness')
    await p.click('#hand-btn')
    await p.click('#hand button:text-is("Room")')
    await p.keyboard.press('ArrowUp')
    c.ok((await p.evaluate(() => parlor.engine.sound('concert_grand').room)) > 30, 'or on the room')
    await p.click('#feel-btn')
    await p.click('#feel button:text-is("Hold on")')
    c.ok(
      await p.evaluate(async () => {
        await note([60], 100)
        await wait(900)
        const a = rms((await hear(200))[0])
        return a > 0.004
      }),
      'Hold on keeps notes ringing',
    )
    await p.click('#feel button:text-is("Hold off")')
    await p.click('#feel button:text-is("All the same")')
    await p.click('#keys-btn')
    c.ok(!(await p.isVisible('#keyboard')), 'the keyboard folds away')
    await p.click('#keys-btn')
    const box = await p.locator('#keyboard').boundingBox()
    await p.mouse.move(box.x + 12, box.y + box.height - 10)
    await p.mouse.down()
    await p.waitForTimeout(60)
    c.ok(
      await p.evaluate(() => [...parlor.engine.active.values()].some((x) => x.pitch === 48)),
      'the keys on screen play with a mouse',
    )
    await p.mouse.up()
    await seg(p, 'input', 'MIDI keyboard')
    await p.waitForFunction(() =>
      /Simulated Keyboard/.test(document.getElementById('device').textContent),
    )
    const m = await p.evaluate(async () => {
      sim.send(0x90, 60, 100)
      await wait(60)
      const a = [...parlor.engine.active.values()].map((x) => x.pitch)
      sim.send(0xb0, 64, 127)
      sim.send(0x80, 60, 0)
      const ped = parlor.engine.livePedal
      sim.send(0xb0, 64, 0)
      sim.send(0x90, 64, 90)
      await wait(30)
      sim.unplug()
      await wait(30)
      return [a, ped, parlor.engine.active.size]
    })
    c.ok(
      m[0][0] === 60 && m[1] && m[2] === 0,
      'a MIDI keyboard plays, its pedal works, and unplugging it leaves nothing hanging',
      m,
    )
    await p.click('#tall')
    c.ok((await p.locator('#timeline').boundingBox()).height > 150, 'the timeline opens taller')
    await p.click('#about-btn')
    c.ok(/Alexander Holm/.test(await p.textContent('#about')), 'About credits the recordings')
  },
  // A slow computer: the piano takes three seconds to load. The first note must still sound.
  async slow() {
    const x = await a.ctx.browser().newContext({ viewport: { width: 1440, height: 900 } }),
      p = await x.newPage()
    p.setDefaultTimeout(15000)
    await p.addInitScript(helpers)
    await p.addInitScript(() => {
      const f = BaseAudioContext.prototype.decodeAudioData
      BaseAudioContext.prototype.decodeAudioData = async function (...v) {
        await new Promise((r) => setTimeout(r, 3000))
        return f.apply(this, v)
      }
    })
    await p.goto(`${a.url}/parlor/`)
    await p.waitForFunction(() => window.parlor)
    await p.click('#cover button:last-of-type')
    await p.waitForTimeout(1500)
    const wait = await p.evaluate(() => [
      document.getElementById('cover').hidden,
      document.getElementById('cover').innerText,
    ])
    c.ok(
      !wait[0] && /ready/i.test(wait[1]),
      'on a slow computer the first screen waits and says so',
      wait,
    )
    await p.waitForFunction(() => document.getElementById('cover').hidden)
    const v = await p.evaluate(async () => {
      const h = hear(600)
      note([64], 580)
      return rms((await h)[0])
    })
    c.ok(v > 0.004, 'and the very first note sounds', v)
    await x.close()
  },
  async lessons() {
    const p = await open()
    await p.click('#lessons-btn')
    const n = await p.locator('#lessons button').count()
    await p.click('#lessons button:has-text("Twinkle")')
    c.ok(n === decemberSongs, 'all December 2026 tunes in Lessons', n)
    const at = () => p.evaluate(() => parlor.room.lesson.i)
    await p.keyboard.press('s')
    c.ok((await at()) === 0, 'a wrong key waits')
    const keys = await p.evaluate(() => {
      const row = { 60: 'a', 62: 's', 64: 'd', 65: 'f', 67: 'g', 69: 'h' }
      return parlor.room.lesson.notes.map((x) => row[x.pitch])
    })
    for (const k of keys.slice(0, 7)) await p.keyboard.press(k)
    await p.waitForTimeout(150)
    c.ok(
      (await at()) === 7 && /how/i.test(await p.textContent('.sing .now')),
      'the right keys move it on, with the words',
      await p.textContent('.sing .now'),
    )
    await p.screenshot({ path: `${OUT}/parlor-lesson.png` })
    for (const k of keys.slice(7)) await p.keyboard.press(k)
    await p.waitForTimeout(150)
    c.ok(/whole thing/.test(await p.textContent('#words')), 'and it knows when you finish')
    await p.click('#words button:text-is("Hear it")')
    const loud = await p.evaluate(async () => rms((await hear(900))[0]))
    c.ok(loud > 0.004, 'Hear it plays the tune', loud)
    await p.click('#words button:text-is("With the band")')
    await p.waitForFunction(
      () =>
        parlor.room.band.length === 5 && parlor.room.lessonIndex() >= 0 && parlor.engine.visual.length,
      null,
      { timeout: 15000 },
    )
    await p.click('#words button:text-is("Sheet music")')
    await p.waitForFunction(() => document.querySelector('#words .page .n.now'))
    await p.waitForTimeout(900)
    const leaf = await p.evaluate(() => {
      const b = document.querySelector('#words .page'),
        n = b.querySelector('.n.now').getBoundingClientRect(),
        r = b.getBoundingClientRect()
      return [
        n.top >= r.top - 2 && n.bottom <= r.bottom + 2,
        Math.round(r.width),
        Math.round(r.height),
        Math.round(b.querySelector('.row.now').getBoundingClientRect().height),
      ]
    })
    c.ok(
      leaf[0] && leaf[1] > 600 && leaf[2] > leaf[3],
      'the same sheet music in Lessons, with the note in view',
      leaf,
    )
    await p.screenshot({ path: `${OUT}/parlor-sheet.png` })
    await p.click('#words button:text-is("Words")')
    c.ok(
      await p.evaluate(() => parlor.room.arr.harmony.chords.length > 10),
      'With the band: two bars of introduction, five parts on the right chords, and the tune lights up',
    )
    await p.click('#words button:text-is("Close")')
    c.ok(await p.evaluate(() => !parlor.room.lesson && !parlor.room.playing), 'Close ends it')
  },
  async layout() {
    await Promise.all(
      [
        [1920, 1080],
        [1440, 900],
        [1366, 650],
        [1280, 720],
      ].map(async ([w, h]) => {
        const p = await open({ width: w, height: h }),
          look = () =>
            p.evaluate(() => {
              const out = [],
                R = (e) => e.getBoundingClientRect()
              if (document.documentElement.scrollWidth > innerWidth) out.push('page is too wide')
              for (const e of document.querySelectorAll('#app button, #app input')) {
                const r = R(e)
                if (!r.width || e.closest('[hidden]') || e.closest('#log, #ins-list, .left')) continue
                if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)
                  out.push(`${e.id || e.textContent || e.ariaLabel} is off screen`)
                if (e.scrollWidth > e.clientWidth + 2 && e.tagName === 'BUTTON' && !e.closest('.tile'))
                  out.push(`${e.textContent} is cut off`)
              }
              for (const g of [
                '.top',
                '.transport',
                '#mods',
                '.keys .row',
                '.opts',
                '.loopsbar',
                '#words .go',
                '.talk',
              ]) {
                const k = [...document.querySelectorAll(`${g} button, ${g} .slide`)]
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
              {
                const b = R(document.getElementById('tiles'))
                for (const e of document.querySelectorAll('#tiles .tile')) {
                  const r = R(e)
                  if (
                    r.top < b.top - 1 ||
                    r.bottom > b.bottom + 1 ||
                    r.left < b.left - 1 ||
                    r.right > b.right + 1
                  )
                    out.push(`the ${e.textContent} tile is outside its box`)
                  if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)
                    out.push(`${e.textContent} is cut off in its tile`)
                }
              }
              const s = R(document.getElementById('stage')),
                box = document.getElementById('words'),
                k = [...box.children].map(R).filter((r) => r.height),
                top = document.querySelector('.loopsbar'),
                t = R(top).height ? R(top).bottom : s.top
              if (
                k.length &&
                (Math.min(...k.map((r) => r.top)) < t - 1 ||
                  Math.max(...k.map((r) => r.bottom)) > s.bottom + 1)
              )
                out.push('the words do not fit the stage')
              for (const e of document.querySelectorAll('.slide > span'))
                if (R(e).width && e.scrollWidth > e.clientWidth + 1)
                  out.push(`label ${e.textContent} is cut off`)
              return out
            })
        const bad = await look()
        if (!(await p.isVisible('#loop-maker')) || !(await p.isVisible('#sound-panel')))
          bad.push('the piano and loop panels are hidden with no sheet music up')
        await p.evaluate(() => document.querySelector('#lessons button:nth-of-type(3)').click())
        await p.waitForTimeout(200)
        bad.push(...(await look()).map((x) => `lesson: ${x}`))
        await p.screenshot({ path: `${OUT}/parlor-${w}.png` })
        c.ok(!bad.length, `${w} by ${h}: nothing overlaps, spills or is cut off`, bad)
      }),
    )
  },
  async phoneSafari() {
    let b
    try {
      b = await dated(silent(webkit.launch()))
    } catch {
      return console.log('NOT RUN: the Safari engine is not installed (npx playwright install webkit)')
    }
    try {
      await phone('Safari', b)
    } finally {
      await b.close()
    }
  },
  // The live voice, with a stand-in for the connection: the page asks first, runs what Kai asks for, shows her words, and falls back when it cannot connect.
  async live() {
    const x = await a.ctx.browser().newContext({
        viewport: { width: 430, height: 740 },
        isMobile: true,
        hasTouch: true,
        permissions: ['microphone'],
      }),
      p = await x.newPage()
    p.on('pageerror', (e) => a.errors.push(e.message))
    p.setDefaultTimeout(9000)
    await p.addInitScript(helpers)
    await p.addInitScript(() => {
      globalThis.CALLIOPE_LIVE = (hooks) => {
        const l = (window.live = new EventTarget())
        l.say = (t, d) => l.dispatchEvent(Object.assign(new Event(t), { detail: d }))
        l.set = (state) => l.say('state', { state })
        Object.assign(l, {
          hooks,
          broken: false,
          async open() {
            l.set('connecting')
            if (l.broken) {
              l.set('off')
              throw Error('no')
            }
            l.set('listening')
          },
          close: () => l.set('off'),
        })
        return l
      }
    })
    await p.goto(`${a.url}/parlor/`)
    await p.waitForFunction(() => window.parlor)
    await p.tap('#cover button:last-of-type')
    await began(p)
    await p.tap('#s-kai')
    c.ok(
      /Microsoft/.test(await p.textContent('#ask-mic')),
      'live: the first tap says where the sound goes',
    )
    await p.tap('#ask-mic button.on')
    await p.waitForFunction(() => /Listening/.test(document.getElementById('s-tap').textContent))
    c.ok(true, 'live: and then she is listening')
    const r = await p.evaluate(async () => {
      const { hooks } = live
      const a = await hooks.act('sing', { song: 'O Holy Night' })
      await wait(300)
      const b = await hooks.act('band', { part: 'flute', action: 'on' }),
        k = await hooks.act('key', { change: -2 })
      let bad = null
      try {
        await hooks.act('band', { part: 'tuba', action: 'on' })
      } catch (e) {
        bad = e.message
      }
      return {
        a,
        b,
        k,
        bad,
        on: parlor.room.playing,
        parts: parlor.room.band.length,
        state: hooks.state().singing,
        read: hooks.read('bring in the flute')[0].name,
      }
    })
    c.ok(
      r.on &&
        r.parts === 6 &&
        r.bad &&
        r.state &&
        r.read === 'band' &&
        /^Lower, now in B flat major/.test(r.k.done),
      'live: her tools play the song, change the band and the key, and refuse what is not there',
      r,
    )
    const text = () => p.textContent('#s-say')
    await p.evaluate(() => {
      live.say('heard', { text: 'fall on your knees' })
    })
    const lyric = await text()
    await p.evaluate(() => {
      live.say('heard', { text: 'Ty bring in the bells' })
    })
    const name = await text()
    await p.evaluate(async () => {
      live.set('talking')
      live.say('said', { text: 'Sure. ' })
      live.say('said', { text: 'The bells are in.' })
      await wait(250)
    })
    c.ok(
      !/knees/.test(lyric) && /bells/.test(name) && (await text()) === 'Sure. The bells are in.',
      'live: lyrics are not shown, requests are, and her answer builds up',
      [lyric, name, await text()],
    )
    const duck = await p.evaluate(async () => {
      const a = parlor.engine.bandBus.gain.value
      live.set('listening')
      await wait(300)
      return [a, parlor.engine.bandBus.gain.value]
    })
    c.ok(
      duck[0] < 0.25 && duck[1] > 0.9,
      'live: the band drops well under her voice while she talks, and comes back',
      duck,
    )
    c.ok(!(await p.isVisible('#s-voice')), 'live: no Kai slider where a page cannot set her volume')
    await p.tap('#s-kai')
    c.ok(/Tap to talk/.test(await p.textContent('#s-tap')), 'live: a tap ends it')
    await p.evaluate(() => {
      live.broken = true
      Object.defineProperty(parlor.speech, 'kind', { get: () => 'none' })
    })
    await p.tap('#s-kai')
    await p.waitForFunction(() =>
      /listen another way/.test(document.getElementById('s-say').textContent),
    )
    await p.tap('#s-kai')
    c.ok(
      await p.isVisible('#s-type'),
      'live: when it cannot connect, the next tap uses the built-in way',
    )
    await x.close()
  },
  // The same voice in the Studio: one line for both screens, her words in the chat, the band under her voice, and nothing of hers over a recording.
  async liveStudio() {
    const x = await a.ctx
        .browser()
        .newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone'] }),
      p = await x.newPage()
    p.on('pageerror', (e) => a.errors.push(e.message))
    p.setDefaultTimeout(9000)
    await p.addInitScript(helpers)
    await p.addInitScript(() => {
      globalThis.CALLIOPE_LIVE = (hooks) => {
        const l = (window.live = new EventTarget())
        l.say = (t, d) => l.dispatchEvent(Object.assign(new Event(t), { detail: d }))
        l.set = (state) => {
          l.state = state
          l.say('state', { state })
        }
        Object.assign(l, {
          hooks,
          state: 'off',
          opened: 0,
          muted: false,
          broken: false,
          canSetVolume: true,
          volume: 1,
          mute: (on) => {
            l.muted = on
          },
          async open() {
            if (l.state !== 'off') return
            l.opened++
            l.set('connecting')
            await wait(150)
            if (l.broken) {
              l.set('off')
              throw Error('no')
            }
            l.set('listening')
          },
          close: () => l.set('off'),
        })
        return l
      }
    })
    await p.goto(`${a.url}/parlor/`)
    await p.waitForFunction(() => window.parlor)
    await p.click('#cover button:last-of-type')
    await began(p)
    const studio = async () => {
      if (await p.isVisible('#s-back')) await p.click('#s-back')
      await p.click('#s-studio')
    }
    await studio()
    const mic = () =>
        p.evaluate(() => ({
          cls: document.getElementById('mic').className,
          heard: document.getElementById('heard').textContent,
          cut:
            document.getElementById('heard').scrollWidth > document.getElementById('heard').clientWidth,
          title: document.getElementById('mic').title,
        })),
      log = () =>
        p.evaluate(() =>
          [...document.querySelectorAll('.msg')].map(
            (m) =>
              `${m.classList.contains('you') ? 'you' : 'kai'}: ${m.querySelector('p')?.textContent}`,
          ),
        ),
      bus = () =>
        p.evaluate(async () => {
          await wait(300)
          return parlor.engine.bandBus.gain.value
        })
    await p.click('#mic')
    c.ok(
      /Microsoft/.test(await p.textContent('#ask-mic')),
      'live in the Studio: the first click says where the sound goes',
    )
    await p.click('#ask-mic button.on')
    await p.waitForFunction(
      () =>
        live.state === 'connecting' && /Connecting/.test(document.getElementById('heard').textContent),
    )
    await p.waitForFunction(() => live.state === 'listening')
    const on = await mic()
    c.ok(
      /\bon\b/.test(on.cls) && on.heard === 'Listening' && !on.cut,
      'live in the Studio: the button shows connecting, then listening',
      on,
    )
    // The order the real service sent: her answer begins before the last words of the request, and those repeat words already shown.
    const order = async (ask, late, more = []) => {
      const n = (await log()).length
      await p.evaluate(
        async ({ ask, late, more }) => {
          for (const text of ask) live.say('heard', { text })
          await wait(500)
          live.set('talking')
          live.say('said', { text: 'I can' })
          for (const text of late) live.say('heard', { text })
          live.say('said', { text: ' play music.' })
          live.set('listening')
          if (more.length) {
            await wait(1700)
            for (const text of more) live.say('heard', { text })
            live.set('talking')
            live.say('said', { text: 'Any time.' })
            live.set('listening')
          }
        },
        { ask, late, more },
      )
      return (await log()).slice(n)
    }
    const LATE = ['do', 'do in the', 'do in the studio ?'],
      first = await order(['Kai , what can', 'Kai , what can you do in the studio'], LATE, [
        'Thanks',
        'Thanks, Kai',
      ])
    c.ok(
      first.join('|') ===
        'you: Kai , what can you do in the studio ?|kai: I can play music.|you: Thanks, Kai|kai: Any time.',
      'live in the Studio: late words finish the request above, without repeats, and her answer stays whole',
      first,
    )
    await p.evaluate(async () => {
      await live.hooks.act('band', { part: 'drums', action: 'on' })
      if (!parlor.room.playing) await parlor.room.play()
      live.say('heard', { text: 'fall on your knees' })
      live.say('heard', { text: 'Kai bring in' })
      live.say('heard', { text: 'Kai bring in the bass' })
      live.set('talking')
      live.say('said', { text: 'Sure. ' })
      live.say('said', { text: 'Bass is in.' })
    })
    const said = await log(),
      low = await bus(),
      talking = await mic()
    c.ok(
      !said.some((x) => /knees/.test(x)) &&
        said.at(-2) === 'you: Kai bring in the bass' &&
        said.at(-1) === 'kai: Sure. Bass is in.',
      'live in the Studio: the chat shows the request once and her answer as it builds, and no lyrics',
      said.slice(-3),
    )
    c.ok(
      low < 0.25 && /talking/i.test(talking.heard),
      'live in the Studio: the band drops under her voice',
      [low, talking.heard],
    )
    const loud = await order(
      ['Kai what can you do in the studio'],
      ['fall', 'fall on your knees', ...LATE],
    )
    c.ok(
      loud.join('|') === 'you: Kai what can you do in the studio ?|kai: I can play music.',
      'live in the Studio: the same while the band plays, and sung words stay out of it',
      loud,
    )
    await p.evaluate(() => live.set('listening'))
    const back = await bus()
    c.ok(back > 0.9, 'live in the Studio: and comes back after', back)
    await p.evaluate(async () => {
      live.set('talking')
      await parlor.room.record()
    })
    const rec = [
        await bus(),
        ...(await p.evaluate(() => [live.muted, live.volume, parlor.room.loops.state])),
      ],
      held = await mic()
    c.ok(
      rec[0] > 0.9 &&
        rec[1] &&
        rec[2] === 0 &&
        rec[3] !== 'idle' &&
        /record/i.test(held.heard) &&
        !held.cut,
      'live in the Studio: while a loop is recorded the band stays up, and she neither hears nor is heard',
      [rec, held.heard],
    )
    await p.evaluate(async () => {
      live.set('listening')
      parlor.room.loops.cancel()
    })
    const after = await p.evaluate(() => [live.muted, live.volume])
    c.ok(!after[0] && after[1] === 1, 'live in the Studio: after the loop she is back', after)
    await p.click('#sing-btn')
    const sing = await p.textContent('#s-tap')
    await p.evaluate(() => live.set('talking'))
    const singLow = await bus()
    await studio()
    const crossed = await bus(),
      n = await p.evaluate(() => live.opened)
    c.ok(
      /Listening/.test(sing) && singLow < 0.25 && crossed < 0.25 && n === 1,
      'live in both: one line stays open from screen to screen, and the band stays under her voice',
      [sing, singLow, crossed, n],
    )
    await p.evaluate(() => live.set('listening'))
    await p.fill('#t-music', '40')
    const lv = await p.evaluate(async () => {
      await wait(300)
      return [parlor.engine.musicLevel, document.getElementById('s-music').value]
    })
    await p.fill('#t-voice', '50')
    lv.push(await p.evaluate(() => live.volume))
    c.ok(
      lv[0] < 0.3 && lv[1] === '40' && lv[2] === 0.5,
      'live in the Studio: Music and Kai have their own sliders, the same ones as on the Sing screen',
      lv,
    )
    await p.screenshot({ path: path.join(OUT, 'parlor-studio-live.png') })
    await p.click('#mic')
    const off = await mic()
    await p.click('#sing-btn')
    c.ok(
      !/\bon\b/.test(off.cls) && off.heard === '' && /Tap to talk/.test(await p.textContent('#s-tap')),
      'live in both: a click ends it, and both buttons say so',
      off,
    )
    await studio()
    await p.evaluate(() => {
      live.broken = true
      window.fell = 0
      Object.defineProperty(parlor.speech, 'kind', { get: () => 'computer' })
      parlor.speech.start = async () => {
        window.fell++
        parlor.speech.on = true
        parlor.speech.emit('state')
      }
    })
    await p.click('#mic')
    await p.waitForFunction(() => window.fell === 1)
    const fb = await mic()
    await p.click('#mic')
    const end = await p.evaluate(() => [parlor.speech.on, live.opened])
    c.ok(
      /\bon\b/.test(fb.cls) && !end[0] && end[1] === 2,
      'live in the Studio: when it cannot connect, the built-in listening takes over',
      [fb, end],
    )
    await x.close()
    c.ok(
      await a.page.evaluate(() => document.getElementById('t-levels').hidden),
      'without a live Kai the Studio has no volume pair, as before',
    )
  },
  // The letters on the computer keyboard always play, whatever was pressed or typed before.
  async letters() {
    const p = await open(),
      hook = () =>
        p.evaluate(() => {
          window.got = []
          const e = parlor.engine,
            on = e.liveOn
          e.liveOn = function (k, pitch, ...r) {
            got.push(pitch)
            return on.call(this, k, pitch, ...r)
          }
        })
    const play = async (what) => {
      await p.evaluate(() => {
        got.length = 0
      })
      for (const k of ['a', 'd', 'g']) {
        await p.keyboard.press(k, { delay: 60 })
      }
      const r = await p.evaluate(() => [
        got.join(),
        document.activeElement?.id ?? '',
        document.getElementById('say').value + document.getElementById('s-type').value,
      ])
      c.ok(r[0] === '60,64,67' && !r[2], `letters: A, D and G play ${what}`, r)
    }
    const own = async () => {
      await p.click('#sing-btn')
      if (await p.isVisible('#s-back')) await p.click('#s-back')
      await p.click('#s-list button:has-text("Play your own")')
    }
    await hook()
    await play('at first')
    await p.click('#input button:text-is("MIDI keyboard")')
    await play('in the Studio after choosing MIDI keyboard')
    const print = await p.evaluate(async () => {
      const P = CanvasRenderingContext2D.prototype,
        was = P.fillText,
        seen = new Map()
      P.fillText = function (t, x, y) {
        if (this.canvas.id === 'keyboard')
          seen.set(`${t}@${Math.round(x)}`, { t, x, y, wide: this.measureText(t).width })
        return was.call(this, t, x, y)
      }
      await new Promise((r) => setTimeout(r, 400))
      P.fillText = was
      const all = [...seen.values()].sort((a, b) => a.x - b.x),
        white = document.getElementById('keyboard').clientWidth / 52
      return {
        caps: all.filter((k) => !/\d/.test(k.t)),
        names: all
          .filter((k) => /\d/.test(k.t))
          .map((k) => k.t)
          .join(),
        white,
      }
    })
    const box = await p.locator('#keyboard').boundingBox()
    await p.evaluate(() => {
      got.length = 0
    })
    for (const k of print.caps) await p.mouse.click(box.x + k.x, box.y + k.y)
    const row = print.caps.map((k) => k.t).join(''),
      under = await p.evaluate(() => got.join())
    c.ok(
      row === "AWSEDFTGYHUJKOLP;'" &&
        under === Array.from({ length: 18 }, (_, n) => 60 + n).join() &&
        print.caps.every((k) => k.wide <= print.white * ('WETYUOP'.includes(k.t) ? 0.6 : 1)) &&
        print.names === 'C1,C2,C3,C4,C5,C6,C7,C8',
      'letters: with MIDI keyboard chosen the whole piano shows, each letter fits on the key it plays, and every C keeps its name',
      [row, under, print.names],
    )
    await p.screenshot({ path: path.join(OUT, 'parlor-midi-letters.png') })
    await own()
    await play('in Play your own after that')
    await p.focus('#s-sound')
    await p.selectOption('#s-sound', 'organ')
    await play('after picking a sound from the menu')
    await p.evaluate(() => {
      document.getElementById('s-ask').hidden = false
    })
    await p.click('#s-type')
    await p.keyboard.type('add drums')
    await p.keyboard.press('Enter')
    await p.waitForTimeout(300)
    await play('after typing to Kai on the Sing screen')
    await p.reload()
    await enter(p)
    await hook()
    c.ok(
      (await p.evaluate(() => JSON.parse(localStorage.getItem('parlor.input')))) === 'midi',
      'letters: the MIDI choice is remembered',
    )
    await play('in the Studio after a reload')
    await p.click('#say')
    await p.keyboard.type('bring in the bass')
    await p.keyboard.press('Enter')
    await p.waitForTimeout(300)
    await play('after typing to Kai in the Studio')
    await own()
    await play('in Play your own after a reload')
    await p.context().close()
  },
  phoneChrome: () => phone('Chrome', a.ctx.browser()),
  async first() {
    let b
    try {
      b = await dated(silent(webkit.launch()))
    } catch {
      return console.log('NOT RUN: the Safari engine is not installed')
    }
    try {
      await first(b)
    } finally {
      await b.close()
    }
  },
  async phoneStudio() {
    let b
    try {
      b = await dated(silent(webkit.launch()))
    } catch {
      return console.log('NOT RUN: the Safari engine is not installed')
    }
    try {
      await Promise.all(
        [
          [390, 664],
          [375, 553],
          [844, 390],
          [820, 1106],
        ].map((s) => pocket(b, ...s)),
      )
    } finally {
      await b.close()
    }
  },
  async phoneSizes() {
    let b
    try {
      b = await dated(silent(webkit.launch()))
    } catch {
      return console.log('NOT RUN: the Safari engine is not installed')
    }
    try {
      await Promise.all(
        [
          [390, 664],
          [430, 740],
          [440, 760],
          [1440, 900],
        ].map((s) => sizes(b, ...s)),
      )
    } finally {
      await b.close()
    }
  },
  gift: () => gift('Chrome', a.ctx.browser()),
  // A Mac opens a web page in Safari unless told otherwise.
  async safari() {
    let b
    try {
      b = await dated(silent(webkit.launch()))
    } catch {
      return console.log('NOT RUN: the Safari engine is not installed (npx playwright install webkit)')
    }
    try {
      await gift('Safari', b)
    } finally {
      await b.close()
    }
  },
}
const touchPage = async (browser, w = 430, h = 740, { gift = null, kai = false, ...more } = {}) => {
  const x = await browser.newContext({
      viewport: { width: w, height: h },
      ...(w < 700 ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
      ...more,
    }),
    p = await x.newPage()
  p.on('pageerror', (e) => a.errors.push(e.message))
  p.setDefaultTimeout(9000)
  await p.addInitScript(
    ([gift, kai]) => {
      if (kai)
        globalThis.CALLIOPE_LIVE = () =>
          (globalThis.kaiLive = Object.assign(new EventTarget(), { canSetVolume: true, volume: 0 }))
      if (gift) globalThis.PARLOR_GIFT = gift
    },
    [gift, kai],
  )
  await p.route('**/live/story.m4a', (r) => r.fulfill({ contentType: 'audio/wav', body: TONE }))
  await p.addInitScript(helpers)
  await p.goto(`${a.url}/parlor/`)
  await p.waitForFunction(() => window.parlor)
  return p
}
const began = (p) => p.waitForFunction(() => document.getElementById('cover').hidden && parlor.sing.on)
// The Sing screen with taps only.
async function phone(who, browser) {
  const p = await touchPage(browser),
    press = (t) => p.tap(`#sing button:visible:text-is("${t}")`),
    line = () => p.textContent('#s-say'),
    ask = async (t) => {
      await p.evaluate((t) => parlor.mate.send(t), t)
      await p.waitForTimeout(120)
    },
    look = () =>
      p.evaluate(() => ({
        bpm: parlor.room.arr.bpm,
        shift: parlor.room.arr.shift,
        title: parlor.room.arr.title,
        parts: parlor.room.band.map((t) => t.id).join(' '),
        playing: parlor.room.playing,
      }))
  await p.tap('#cover button:last-of-type')
  await began(p)
  c.ok(
    /Calliope, but you can call me Kai/.test(await line()) &&
      (await p.locator('.card-song').count()) === decemberSongs + 4,
    `${who}: one tap opens the songs`,
    await line(),
  )
  await p.tap('.card-song:has-text("Silent Night")')
  await p.waitForFunction(() => parlor.room.playing)
  let r = await look()
  c.ok(
    r.title === 'Silent Night' && r.parts === 'keys drums bass strings voices',
    `${who}: a second tap starts Silent Night with the band`,
    r,
  )
  await p.waitForFunction(() => /playing you in/.test(document.getElementById('s-words').textContent))
  c.ok(
    /Silent night/i.test(await p.textContent('#s-words')),
    `${who}: the first line is up during the introduction`,
  )
  const loud = await p.evaluate(async () => rms((await hear(1500))[0]))
  c.ok(loud > 0.01, `${who}: and it can be heard`, loud)
  await p.waitForFunction(() => document.querySelector('#s-words .now'))
  const word = await p.evaluate(async () => {
    const seen = []
    const end = performance.now() + 3500
    while (performance.now() < end) {
      const w = document.querySelector('#s-words .now')?.textContent,
        i = parlor.room.lessonIndex()
      if (w && w !== seen.at(-1)) seen.push(w)
      await wait(30)
    }
    return seen.join(' ')
  })
  c.ok(/^Silent night/.test(word), `${who}: the words light up in order`, word)
  await press('Lower')
  c.ok(
    (await look()).shift === -1 && /A little lower, now in B major/.test(await line()),
    `${who}: Lower moves the key`,
    await line(),
  )
  await press('Higher')
  const was = (await look()).bpm
  await press('Slower')
  c.ok((await look()).bpm < was && (await look()).shift === 0, `${who}: Slower and Higher too`)
  await press('Faster')
  await press('Bells')
  await press('Flute')
  await press('Horns')
  await press('Choir')
  r = await look()
  c.ok(
    /flute/.test(r.parts) && /horns/.test(r.parts) && /bells/.test(r.parts) && !/voices/.test(r.parts),
    `${who}: the band buttons bring players in and out`,
    r.parts,
  )
  await press('Everyone')
  c.ok((await look()).parts.split(' ').length === 8, `${who}: Everyone`)
  await p.selectOption('#s-sound', 'flute')
  const box = await p.locator('#s-keys').boundingBox()
  c.ok(
    (await p.evaluate(() => parlor.room.instrument)) === 'flute' &&
      (await p.evaluate(() => {
        const c = document.getElementById('s-keys')
        return c.clientWidth
      })) > 0,
    `${who}: her keys can be a flute`,
  )
  await p.evaluate(() => {
    window.got = []
    const f = parlor.engine.liveOn
    parlor.engine.liveOn = function (...v) {
      got.push(v[1])
      return f.apply(this, v)
    }
  })
  await p.touchscreen.tap(box.x + 12, box.y + box.height - 12)
  await p.waitForTimeout(80)
  c.ok(
    (await p.evaluate(() => got.join())) === '60' &&
      (await p.evaluate(() => parlor.engine.active.size)) === 0,
    `${who}: a key plays under a finger and lets go`,
  )
  // The Music slider changes what is heard, the dip for talking multiplies with it, and it is still there next time.
  const fader = (v) =>
      p.evaluate((v) => {
        const f = document.getElementById('s-music')
        f.value = v
        f.dispatchEvent(new Event('input'))
      }, v),
    loudness = () =>
      p.evaluate(async () => {
        await wait(350)
        return rms((await hear(2500))[0])
      })
  c.ok(
    (await p.inputValue('#s-music')) === '80' && !(await p.isVisible('#s-voice')),
    `${who}: a Music slider, and no Kai slider where there is no live Kai`,
  )
  await fader(100)
  const full = await loudness()
  await fader(30)
  const less = await loudness()
  await ask("Kai, I can't hear you")
  const after = await p.inputValue('#s-music')
  await ask('turn the music up')
  const up = await p.inputValue('#s-music')
  await p.evaluate(async () => {
    parlor.engine.duck(true, 0.18)
    await wait(400)
    parlor.engine.duck(false)
    await wait(400)
  })
  const kept = await p.evaluate(() => parlor.engine.master.gain.value / 0.55)
  c.ok(less < full * 0.3 && less > 0.0005, `${who}: Music turns the band down`, [full, less])
  c.ok(
    after === '5' && up === '25' && Math.abs(kept - 0.25 ** 1.6) < 0.01,
    `${who}: asking works too, and the dip for talking does not bring the music back up`,
    [after, up, kept],
  )
  await fader(80)
  // The sheet follows the song: the note being sung is lit, a key change redraws it, and Print makes a page of nothing else.
  const page = () =>
    p.evaluate(() => {
      const b = document.getElementById('s-page'),
        n = b.querySelector('.n.now')
      return {
        up: !!b.offsetParent && b.querySelectorAll('.row').length > 1,
        lit: n ? +n.dataset.i : -1,
        at: parlor.room.lessonIndex(),
        key: b.querySelector('.chord')?.textContent,
        clean: ['.word', '.chord', '.wash'].every(
          (q) => getComputedStyle(b.querySelector(q)).stroke === 'none',
        ),
        seen: n
          ? (() => {
              const x = n.getBoundingClientRect(),
                y = b.getBoundingClientRect()
              return x.top >= y.top - 2 && x.bottom <= y.bottom + 2
            })()
          : null,
      }
    })
  await press('Sheet music')
  await p.waitForFunction(() => document.querySelector('#s-page .n.now'))
  await p.waitForTimeout(700)
  const s1 = await page()
  await press('Lower')
  await p.waitForTimeout(500)
  const s2 = await page()
  await press('Higher')
  c.ok(
    s1.up && s1.clean && Math.abs(s1.lit - s1.at) <= 1 && s1.seen && s1.key && s2.key !== s1.key,
    `${who}: the sheet music follows the song and its key`,
    [s1, s2],
  )
  await press('Words')
  c.ok(
    !(await p.isVisible('#s-page')) && (await p.isVisible('#s-words')),
    `${who}: Words brings the words back`,
  )
  await ask('show me the sheet music')
  c.ok(await p.isVisible('#s-page'), `${who}: asking for it works too`)
  await p.evaluate(() => {
    window.printed = 0
    window.print = () => printed++
  })
  await press('Print')
  const paper = await p.evaluate(() => ({
    printed,
    lines: document.querySelectorAll('#print svg').length,
    more: document.querySelectorAll('#print p').length,
    playing: parlor.room.playing,
  }))
  await p.emulateMedia({ media: 'print' })
  const only = await p.evaluate(() =>
    [...document.body.children]
      .filter((e) => e.getClientRects().length)
      .map((e) => e.id)
      .join(),
  )
  await p.emulateMedia({ media: 'screen' })
  c.ok(
    paper.printed === 1 && paper.lines > 3 && paper.more === 2 && !paper.playing && only === 'print',
    `${who}: Print makes a page of the music and nothing else`,
    [paper, only],
  )
  await press('Words')
  await press('Play')
  await p.waitForFunction(() => parlor.room.playing)
  await press('Big words')
  c.ok(
    !(await p.isVisible('#s-parts')) && (await p.isVisible('#s-play')),
    `${who}: Big words leaves the words and Stop`,
  )
  await press('Buttons')
  // Lost: jump into the third line, ask, and be at the start of it again.
  await p.waitForFunction(() => parlor.room.lessonIndex() >= 17, null, { timeout: 45000 })
  const before = await p.evaluate(() => [parlor.room.arr.bpm, parlor.room.lessonIndex()])
  await ask("Kai, I'm lost")
  await p.waitForFunction((i) => parlor.room.lessonIndex() < i, before[1], { timeout: 6000 })
  const at = await p.evaluate(() => [parlor.room.arr.bpm, parlor.room.lessonIndex()])
  c.ok(
    at[0] < before[0] && at[1] >= 11 && at[1] <= 15,
    `${who}: lost, she goes back to the start of the line, slower`,
    [before, at, await line()],
  )
  await ask('fade into O Holy Night')
  c.ok(
    /Fading into O Holy Night/.test(await line()),
    `${who}: one request fades into the next song`,
    await line(),
  )
  await p.waitForFunction(() => parlor.room.arr.title === 'O Holy Night' && parlor.room.playing, null, {
    timeout: 15000,
  })
  await ask('a little lower')
  r = await look()
  c.ok(
    r.shift === -1 && r.parts.split(' ').length === 8,
    `${who}: the same players carry on, in a lower key`,
    r,
  )
  // The last bars of the last verse, then the end.
  await p.evaluate(() => {
    const { room, engine } = parlor
    room.setTempo(200)
    const a = room.arr,
      L = a.bars * a.bpb,
      at = engine.scheduler.nextBarBeat()
    engine.scheduler.accept(a, { at, origin: at - a.passes * L + 12 })
  })
  await p.waitForFunction(
    () => /verse 3 of 3/i.test(document.getElementById('s-words').textContent),
    null,
    { timeout: 9000 },
  )
  await p.waitForFunction(() => !parlor.room.playing, null, { timeout: 12000 })
  c.ok(
    /The end/.test(await p.textContent('#s-words')) &&
      (await p.isVisible('text=Next: Joy to the World')),
    `${who}: after the last verse it ends and offers another`,
    await line(),
  )
  await press('Sing it again')
  await p.waitForFunction(() => parlor.room.playing)
  await press('Stop')
  await p.waitForTimeout(150)
  c.ok(
    !(await look()).playing &&
      (await p.evaluate(async () => {
        await wait(1500)
        return rms((await hear(300))[0])
      })) < 0.002,
    `${who}: Stop is silent`,
  )
  for (const [t, re] of [
    ['play Memory from Cats', /do not have that one yet/],
    ['make me sound like a trumpet', /trumpet/i],
    ['give me the words', /words/],
    ['Calliope, stop', /./],
  ]) {
    await ask(t)
    c.ok(re.test(await line()), `${who}: "${t}"`, await line())
  }
  await press('Buttons')
  await p.tap('#s-back')
  await p.tap('.card-song:has-text("Play your own")')
  await p.waitForFunction(() => parlor.room.jam.on && parlor.room.playing)
  await p.evaluate((x) => follow(x), C)
  await p.waitForFunction(() => parlor.room.band.some((t) => t.id === 'bass'), null, { timeout: 25000 })
  c.ok(
    /You are in|[A-G]/.test(await p.textContent('#s-words')),
    `${who}: Play your own follows what she plays`,
    await p.textContent('#s-words'),
  )
  await p.evaluate(() => unfollow())
  await p.tap('#s-back')
  c.ok(
    (await p.isVisible('.card-song')) && !(await look()).playing && !(await look()).parts,
    `${who}: Songs goes back, stops, and sends the band home`,
  )
  await p.evaluate(() => {
    Object.defineProperty(parlor.speech, 'kind', { get: () => 'none' })
  })
  await p.tap('#s-kai')
  await p.fill('#s-type', 'play jingle bells')
  await p.tap('#s-ask button')
  await p.waitForFunction(() => parlor.room.arr.title === 'Jingle Bells' && parlor.room.playing)
  c.ok(true, `${who}: where a browser cannot listen, she can type`)
  await p.context().close()
}
// The Studio on a phone, upright and on its side, and on a tablet: fingers only, and every page fits the screen.
async function pocket(browser, w, h) {
  const p = await touchPage(browser, w, h, { isMobile: true, hasTouch: true }),
    who = `Studio at ${w} by ${h}`,
    page = (v) => p.tap(`#tabs [data-v=${v}]`),
    key = async (x = 0.06) => {
      const b = await p.locator('#keyboard').boundingBox()
      await p.touchscreen.tap(b.x + b.width * x, b.y + b.height - 10)
      await p.waitForTimeout(90)
    }
  // Nothing hangs off the screen, and nothing that should be there is missing. Rows and panels that scroll are judged by their own box.
  const fits = async (what, need) => {
    await p.waitForTimeout(150)
    const bad = await p.evaluate(
      (need) => {
        const out = []
        for (const q of need) {
          const e = document.querySelector(q),
            r = e?.getBoundingClientRect()
          if (!r?.width || !e.checkVisibility()) {
            out.push(`${q} missing`)
            continue
          }
          const x = r.left + r.width / 2,
            y = r.top + r.height / 2,
            hit = document.elementFromPoint(x, y)
          if (
            r.left < -1 ||
            r.top < -1 ||
            r.right > innerWidth + 1 ||
            r.bottom > innerHeight + 1 ||
            !(e.contains(hit) || hit?.contains(e))
          )
            out.push(
              `${q} ${[r.left, r.top, r.right, r.bottom].map(Math.round)} under ${hit?.id || hit?.className}`,
            )
        }
        return out
      },
      ['#sing-btn', '#lessons-btn', '#tabs', '#play', '#tap', ...need],
    )
    c.ok(!bad.length, `${who}: ${what} fits`, bad)
    await p.screenshot({ path: path.join(OUT, `parlor-studio-${w}-${what.replace(/ /g, '-')}.png`) })
  }
  await p.tap('#cover button:last-of-type')
  await began(p)
  c.ok(await p.isVisible('#s-studio'), `${who}: the Studio button is there`)
  await p.tap('#s-studio')
  await fits('Play', [
    '#tiles',
    '#keyboard',
    '#words .go button:first-child',
    '#words .go button:last-child',
  ])
  await p.evaluate(() => {
    window.got = []
    const f = parlor.engine.liveOn
    parlor.engine.liveOn = function (...v) {
      got.push(v[1])
      return f.apply(this, v)
    }
  })
  await key(0.01)
  const low = await p.evaluate(() => [got.join(), parlor.engine.active.size])
  c.ok(
    low[0] === (w < 700 ? '60' : '48') && low[1] === 0,
    `${who}: a key plays under a finger and lets go`,
    low,
  )
  c.ok(!/letters|Space/.test(await p.innerText('#app')), `${who}: no talk of computer keys`)
  await p.tap('.tile:has-text("Drums")')
  await p.waitForFunction(() => parlor.room.playing && parlor.room.band.some((t) => t.id === 'drums'))
  await p.tap('#play')
  await p.waitForFunction(() => !parlor.room.playing)
  c.ok(true, `${who}: a tile brings the drums in, and Stop stops`)
  await page('loops')
  await fits('Loops', ['#rec', '#keyboard', '#open', '#empty'])
  await p.evaluate(() => {
    parlor.room.empty()
    parlor.room.setTempo(200)
  })
  await p.tap('#rec')
  await p.waitForFunction(() => parlor.room.loops.state === 'recording', null, { timeout: 12000 })
  await key(0.1)
  await key(0.3)
  await p.tap('#rec')
  await p.waitForFunction(() => parlor.room.layers.length === 1, null, { timeout: 15000 })
  c.ok(await p.isVisible('.layer'), `${who}: a loop is recorded by touch`)
  await p.locator('#song').scrollIntoViewIfNeeded()
  await p.tap('#click [data-v=off]')
  c.ok(
    (await p.evaluate(() => parlor.room.options.click)) === 'off' &&
      (await p.isVisible('#count')) &&
      (await p.isVisible('#song')),
    `${who}: click, count in and Whole song are with the loops`,
  )
  await p.tap('#play')
  await page('sounds')
  await fits('Sounds', ['#packs', '#ins-list', '#sound-panel h3', '#keyboard'])
  await p.tap('#ins-list button:nth-child(2)')
  await p.waitForFunction(
    () => document.querySelector('#ins-list button:nth-child(2)').className === 'on',
  )
  c.ok(true, `${who}: another instrument is one tap`)
  await page('kai')
  await fits('Kai', ['#log', '#say', '#jam', '#mic'])
  await p.fill('#say', 'bring in the bass')
  await p.tap('#ask button')
  await p.waitForFunction(() => parlor.room.band.some((t) => t.id === 'bass'))
  await page('play')
  const said = await p.evaluate(() => [
    document.getElementById('latest').textContent,
    [...document.querySelectorAll('.msg.kai p')].at(-1).textContent,
  ])
  c.ok(
    said[0] && said[0] === said[1],
    `${who}: typing to Kai works, and her answer shows on the other pages`,
    said,
  )
  await page('loops')
  await p.tap('#lessons-btn')
  await p.tap('#lessons button:has-text("Silent Night")')
  await p.waitForFunction(() => /Silent/.test(document.getElementById('words').textContent))
  await fits('a lesson', ['#keyboard', '#words .sing', '#words .go button:last-child'])
  const span = await p.evaluate(() => parlor.room.lesson.notes.map((n) => n.pitch))
  await p.evaluate(() => {
    got.length = 0
  })
  await key(0.01)
  await key(0.99)
  const ends = await p.evaluate(() => [...got])
  c.ok(
    ends[0] <= Math.min(...span) && ends[1] >= Math.max(...span),
    `${who}: every note of the lesson is on the keys`,
    [ends, Math.min(...span), Math.max(...span)],
  )
  await p.tap('#words button:text-is("Sheet music")')
  await fits('the sheet', ['#keyboard', '#words .page', '#words .go button:last-child'])
  await p.tap('#sing-btn')
  c.ok(await p.evaluate(() => parlor.sing.on), `${who}: Sing goes back`)
  // A memory opens in the Studio with its music still going, and what is changed there is there on the way back.
  const now = () =>
      p.evaluate(() => ({
        playing: parlor.room.playing,
        title: parlor.room.arr.title,
        parts: parlor.room.band.map((t) => t.id).join(' '),
        own: parlor.room.layers.filter((x) => !x.id.startsWith('made-')).length,
        scene: parlor.sing.scenes.scene?.title ?? null,
      })),
    head = () =>
      p.evaluate(() => {
        const e = document.getElementById('sing'),
          r = [...document.querySelectorAll('#sing header button')]
            .filter((b) => b.offsetParent)
            .map((b) => b.getBoundingClientRect())
        return (
          e.scrollWidth <= innerWidth &&
          r.every((x, i) => x.right <= innerWidth && (!i || x.left >= r[i - 1].right))
        )
      })
  await p.evaluate(() => parlor.mate.send('take me back to a Chicago hip-hop festival in the pit'))
  await p.waitForFunction(() => parlor.room.playing && parlor.sing.scenes.scene)
  const s0 = await now()
  c.ok(
    (await p.isVisible('#s-studio')) && (await head()),
    `${who}: a scene has a Studio button, and the top row fits`,
  )
  await p.tap('#s-studio')
  await page('play')
  await p.waitForFunction(() =>
    /Your scene, opened up/.test(document.getElementById('words').textContent),
  )
  await fits('a scene', ['#tiles', '#keyboard', '#words .go button:last-child'])
  const s1 = await now()
  c.ok(
    s1.playing && s1.title === s0.title && s1.parts === s0.parts,
    `${who}: the scene carries on in the Studio with the same players`,
    [s0, s1],
  )
  await p.tap('.tile:has-text("Drums")')
  await p.waitForFunction(() => !parlor.room.band.some((t) => t.id === 'drums'))
  await page('loops')
  await p.tap('#play')
  await p.evaluate(() => parlor.room.setTempo(200))
  await p.tap('#rec')
  await p.waitForFunction(() => parlor.room.loops.state === 'recording', null, { timeout: 12000 })
  await key(0.1)
  await p.tap('#rec')
  await p.waitForFunction(() => parlor.room.layers.some((x) => !x.id.startsWith('made-')), null, {
    timeout: 20000,
  })
  await page('play')
  await p.tap('#words button:text-is("Back to the scene")')
  await p.waitForTimeout(200)
  const s2 = await now()
  c.ok(
    s2.playing &&
      s2.scene === s0.scene &&
      !/drums/.test(s2.parts) &&
      s2.own === 1 &&
      !(await p.isVisible('#s-change')) &&
      (await p.textContent('#s-words')).includes(s0.title),
    `${who}: back in the scene, the drums are still out and the loop is still there`,
    s2,
  )
  await p.tap('#s-studio')
  await p.evaluate(() => parlor.room.make({}))
  await p.waitForTimeout(200)
  c.ok(
    !/Your scene/.test(await p.textContent('#words')),
    `${who}: a new piece in the Studio is not called the scene`,
  )
  await p.tap('#sing-btn')
  await p.tap('#s-play')
  await p.waitForFunction(() => !parlor.room.playing)
  await p.evaluate(() => parlor.mate.send('take me back to Silent Night with my family'))
  await p.waitForFunction(() => parlor.room.playing && parlor.room.lesson)
  c.ok(
    (await p.isVisible('#s-studio')) && (await head()),
    `${who}: a memory of a song on the program has the button too`,
    await now(),
  )
  const crowd = []
  for (const k of ['on', 'has']) {
    await p.evaluate((k) => document.getElementById('s-rec').classList.add(k), k)
    if (k === 'on')
      await p.evaluate(() => {
        document.getElementById('s-rec').textContent = '3:28'
      })
    crowd.push(await head())
    await p.evaluate((k) => document.getElementById('s-rec').classList.remove(k), k)
  }
  await p.evaluate(() => parlor.mate.send('then Deck the Halls'))
  await p.waitForFunction(() => parlor.room.queue.length === 1)
  await p.waitForTimeout(150)
  crowd.push(await p.isVisible('#s-next'), await head())
  c.ok(
    crowd.every(Boolean),
    `${who}: and the top still fits while recording, with a take, and with a song to follow`,
    crowd,
  )
  await p.evaluate(() => {
    parlor.room.queue.length = 0
  })
  await p.screenshot({ path: path.join(OUT, `parlor-studio-${w}-song-memory.png`) })
  await p.tap('#s-studio')
  await p.waitForTimeout(200)
  c.ok(
    (await now()).playing && /Silent/.test(await p.textContent('#words')),
    `${who}: and the song carries on there`,
  )
  await p.context().close()
}
// Half a second of a plain tone stands in for her recording.
const TONE = (() => {
  const n = 48000,
    b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + n * 2, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(48000, 24)
  b.writeUInt32LE(96000, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i * 0.06)), 44 + i * 2)
  return b
})()
// Opening night: the sign, the curtain, who she is when asked, her story, and the way to the guide.
async function first(browser) {
  const p = await touchPage(browser, 390, 664, {
      gift: {
        above: 'Tonight, starring',
        title: 'Robin',
        message: 'Happy birthday. From Sam.',
        guide: 'guide/',
      },
    }),
    see = (id) => p.isVisible(id)
  c.ok(
    /^Tonight, starring\s+Robin\s+Happy birthday\. From Sam\.\s+Let's sing\s+Pick a song$/.test(
      (await p.innerText('#cover')).trim(),
    ),
    'first visit: the sign says who is starring, and from whom',
    await p.innerText('#cover'),
  )
  await p.tap('#cover button:last-of-type')
  await began(p)
  c.ok(
    (await see('#s-home')) && !(await see('#s-meet')),
    'first visit: Pick a song opens the curtain on the songs',
  )
  await p.tap('#s-who')
  c.ok(
    (await see('#s-meet')) &&
      !(await see('#s-home')) &&
      /beautiful voice/.test(await p.textContent('#s-meet')),
    'who Calliope is waits behind its button',
  )
  await p.waitForFunction(() => !document.getElementById('s-story').hidden)
  await p.tap('#s-story')
  await p.waitForFunction(() => parlor.sing.tale.src)
  const on = await p.evaluate(async () => rms((await hear(300))[0]))
  await p.waitForFunction(() => !parlor.sing.tale.src)
  c.ok(
    on > 0.01 && (await p.textContent('#s-story')) === 'Hear her story',
    'her story plays when asked, and the button comes back at the end',
    on,
  )
  await p.tap('#s-story')
  await p.waitForFunction(() => parlor.sing.tale.src)
  await p.tap('#s-pick')
  c.ok(
    (await p.evaluate(async () => {
      await wait(250)
      return !parlor.sing.tale.src && rms((await hear(200))[0])
    })) < 0.002 && (await see('#s-home')),
    'leaving the page stops her story',
  )
  await p.tap('#s-who')
  c.ok(await see('#s-meet'), 'Who is Calliope? opens it again')
  await p.tap('#s-back')
  await p.tap('.card-song:has-text("Silent Night")')
  await p.waitForFunction(() => parlor.room.playing)
  await p.tap('#s-back')
  await p.reload()
  await p.waitForFunction(() => window.parlor)
  await p.tap('#cover button:last-of-type')
  await began(p)
  c.ok((await see('#s-home')) && !(await see('#s-meet')), 'the second visit goes straight to the songs')
  await p.evaluate(() => (location.hash = 'k=abc'))
  await p.tap('#s-how')
  await p.waitForURL(/guide/)
  c.ok(
    /\/parlor\/guide\/#k=abc$/.test(p.url()),
    'Show me how opens the guide and keeps the way in',
    p.url(),
  )
  await p.context().close()
  const q = await touchPage(browser, 390, 664, { reducedMotion: 'reduce' })
  c.ok(!(await q.isVisible('#s-how')), 'no guide with the page, no button for it')
  await q.tap('#cover button:last-of-type')
  await q.waitForFunction(() => document.getElementById('cover').classList.contains('bye'))
  c.ok(!(await q.isVisible('#cover .sign')), 'with less motion asked for, the curtain is simply gone')
  await q.context().close()
}
// Every view at one size: all of it on the screen, except that the list of songs may run past the bottom, nothing on top of anything else, and every button big enough for a finger.
async function sizes(browser, w, h) {
  const p = await touchPage(browser, w, h, {
      kai: w > 400,
      gift: {
        above: 'Tonight, starring',
        title: 'Robin',
        message: 'Happy birthday. From Sam.',
        guide: 'guide/',
      },
    }),
    bad = [],
    look = async (view, root = 'sing') => {
      await p.waitForTimeout(250)
      await p.screenshot({ path: `${OUT}/sing-${w}-${view}.png` })
      bad.push(
        ...(
          await p.evaluate((root) => {
            const out = [],
              S = document.getElementById(root),
              all = [...S.querySelectorAll('button, select, input, canvas, p, h1, h2')].filter(
                (e) => e.offsetParent && !(e.matches('canvas') && e.closest('button')),
              ),
              R = (e) => e.getBoundingClientRect(),
              name = (e) => (e.id || e.textContent).slice(0, 24)
            if (
              (S.scrollHeight > innerHeight + 1 && !S.querySelector('#s-list')?.offsetParent) ||
              S.scrollWidth > innerWidth
            )
              out.push(`needs scrolling: ${S.scrollWidth} by ${S.scrollHeight}`)
            for (const e of all) {
              const r = R(e)
              if (
                r.left < -11 ||
                r.right > innerWidth + 11 ||
                r.top < -1 ||
                (r.bottom > innerHeight + 1 && !e.closest('#s-list'))
              )
                out.push(`${name(e)} is off the screen`)
              if (e.matches('button, select, input') && (r.height < 43.5 || r.width < 43.5))
                out.push(`${name(e)} is small: ${r.width.toFixed(0)} by ${r.height.toFixed(0)}`)
              if (e.scrollWidth > e.clientWidth + 1 && !e.matches('canvas'))
                out.push(`${name(e)} is cut off`)
            }
            for (let i = 0; i < all.length; i++)
              for (let j = i + 1; j < all.length; j++) {
                const [x, y] = [all[i], all[j]]
                if (x.contains(y) || y.contains(x)) continue
                const a = R(x),
                  b = R(y)
                if (
                  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
                )
                  out.push(`${name(x)} is over ${name(y)}`)
              }
            // Words must stand out from what is behind them. Where that is the stage or a shaded panel, its lightest color counts for light words and the sign's darkest for dark ones.
            const rgb = (s) => s.match(/[\d.]+/g).map(Number),
              light = ([r, g, b]) =>
                [r, g, b]
                  .map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
                  .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0),
              under = (e) => {
                for (let x = e; x && x !== S.parentElement; x = x.parentElement) {
                  if (x.matches('.board')) return [255, 230, 173]
                  const c = rgb(getComputedStyle(x).backgroundColor)
                  if ((c[3] ?? 1) > 0.85) return c
                }
                return [107, 35, 32]
              }
            for (const e of [
              ...S.querySelectorAll('button, select, p, h1, h2, span, small, strong'),
            ].filter(
              (e) =>
                e.offsetParent &&
                [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
            )) {
              const cs = getComputedStyle(e),
                [x, y] = [light(rgb(cs.color)), light(under(e))],
                ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
              if (ratio < (parseFloat(cs.fontSize) >= 24 ? 3 : 4.5))
                out.push(`${name(e)} is hard to read: ${ratio.toFixed(1)} to 1`)
            }
            if (/parlor|wren|midi|plug|usb|space bar|press space/i.test(S.innerText + document.title))
              out.push('an old name or a computer instruction is showing')
            return out
          }, root)
        ).map((x) => `${view}: ${x}`),
      )
    }
  await look('cover', 'cover')
  await p.click('#cover button:last-of-type')
  await began(p)
  await look('home')
  await p.click('#s-who')
  await p.waitForSelector('#s-story:visible')
  await look('meet')
  await p.click('#s-pick')
  for (const [k, t] of [
    ['silent', 'Silent Night'],
    ['hark', 'Hark!'],
    ['holy', 'O Holy Night'],
  ]) {
    await p.click(`.card-song:has-text("${t}")`)
    await p.waitForFunction(() => parlor.room.playing)
    await look(`${k}-intro`)
    if (k === 'holy') {
      await p.evaluate(() =>
        parlor.sing.line(
          'I know Silent Night, O Holy Night, Joy to the World, and more. Which one shall we sing?',
        ),
      )
      await look('holy-long')
      await p.click('#s-big')
      await look('holy-big')
    }
    await p.click('#s-back')
  }
  if (w > 400)
    c.ok(
      (await p.evaluate(() => {
        const was = kaiLive.volume,
          f = document.getElementById('s-voice')
        f.value = 40
        f.dispatchEvent(new Event('input'))
        const now = kaiLive.volume
        f.value = 100
        f.dispatchEvent(new Event('input'))
        return [was, now, kaiLive.volume].join()
      })) === '1,0.4,1',
      `${w} by ${h}: the Kai slider sets her volume`,
    )
  // The longest line of any song, in the smallest window it has to fit.
  await p.click('.card-song:has-text("O Holy Night")')
  await p.waitForFunction(() => parlor.room.playing)
  await p.evaluate(() => {
    const { room, engine } = parlor,
      a = room.arr,
      at = engine.scheduler.nextBarBeat()
    engine.scheduler.accept(a, { at, origin: at - 72 })
  })
  await p.waitForFunction(
    () => /divine, O night when/.test(document.getElementById('s-words').textContent),
    null,
    { timeout: 15000 },
  )
  await look('longest')
  await p.click('#s-back')
  await p.click('.card-song:has-text("Play your own")')
  await p.waitForFunction(() => parlor.room.playing)
  await look('own')
  await p.click('#s-chords')
  await look('chords-panel', 'chords')
  await p.click('#chords button:text-is("12 bar blues in E")')
  await p.waitForFunction(() => parlor.room.arr.bars === 12 && parlor.room.playing)
  await look('blues')
  await p.click('#s-back')
  await p.evaluate(() => parlor.mate.send('teach me Silent Night'))
  await p.waitForFunction(() => parlor.room.lesson)
  await look('learn')
  await p.evaluate(() => {
    for (const n of [...parlor.room.lesson.notes]) {
      parlor.engine.liveOn('t', n.pitch, 80, performance.now())
      parlor.engine.liveOff('t', performance.now())
    }
  })
  await p.waitForTimeout(200)
  c.ok(/whole thing/.test(await p.textContent('#s-words')), `${w} by ${h}: teach me works here too`)
  await look('learned')
  await p.evaluate(() => parlor.room.lesson && (parlor.room.lesson.i = 20))
  await p.click('#s-sheet')
  await p.waitForSelector('#s-page .n.now')
  await look('learn-sheet')
  await p.click('#s-back')
  await p.click('.card-song:has-text("Hark!")')
  await p.waitForFunction(() => parlor.room.playing)
  await p.click('#s-sheet')
  await p.waitForSelector('#s-page .row')
  await look('sheet')
  await p.click('#s-back')
  c.ok(
    !bad.length,
    `${w} by ${h}: every view fits, nothing overlaps, and every button is big enough`,
    bad,
  )
  await p.context().close()
}
async function gift(who, browser) {
  const file = path.join(OUT, `Calliope-test-${who}.html`),
    told = fs.existsSync(path.join(ROOT, 'public/live/story.m4a'))
  execFileSync(
    'node',
    [
      'gift/build.mjs',
      '--title',
      'Robin',
      '--message',
      'Happy birthday. From Sam.',
      ...(told ? ['--story', 'yes'] : []),
      '--out',
      file,
    ],
    { cwd: ROOT },
  )
  const x = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      offline: true,
      acceptDownloads: true,
    }),
    p = await x.newPage(),
    out = [],
    errs = []
  p.setDefaultTimeout(9000)
  p.on('request', (r) => /^(data|blob|file):/.test(r.url()) || out.push(r.url()))
  p.on('pageerror', (e) => errs.push(e.message))
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  await p.addInitScript(helpers)
  await p.goto(pathToFileURL(file).href)
  c.ok(
    /Tonight, starring\s+Robin.*Happy birthday\. From Sam/s.test(await p.innerText('#cover')),
    `${who}: the gift file opens from disk with its greeting`,
  )
  await p.click('#cover button:last-of-type')
  await began(p)
  c.ok(!(await p.isVisible('#s-how')), `${who}: no guide button`)
  await p.click('#s-who')
  c.ok(
    (await p.isVisible('#s-meet')) && (await p.isVisible('#s-story')) === told,
    `${who}: it says who Calliope is, with her story if there is one`,
  )
  if (await p.isVisible('#s-story')) {
    await p.click('#s-story')
    await p.waitForFunction(() => parlor.sing.tale.src)
    const t = await p.evaluate(async () => [
      parlor.sing.tale.sound.duration,
      rms((await hear(1500))[0]),
      document.getElementById('s-story').textContent,
    ])
    c.ok(
      t[0] > 15 && t[1] > 0.01 && t[2] === 'Stop',
      `${who}: her real recording opens and plays with the network off`,
      t,
    )
  }
  await p.click('#s-pick')
  await p.click('.card-song:has-text("Silent Night")')
  await p.waitForFunction(() => parlor.room.playing)
  c.ok(
    await p.evaluate(async () => rms((await hear(1200))[0]) > 0.01),
    `${who}: two clicks and the band is playing, with no server and no internet`,
  )
  await p.click('#s-back')
  await p.click('#s-studio')
  const loud = await p.evaluate(async () => {
    const h = hear(500)
    note([60, 64, 67], 480)
    return rms((await h)[0])
  })
  c.ok(loud > 0.01, `${who}: it plays with no server and no internet`, loud)
  await p.evaluate(() => parlor.room.setTempo(180))
  await seg(p, 'count', 'None')
  await seg(p, 'lengths', 'Any')
  await p.keyboard.press('Space')
  await p.waitForFunction(() => parlor.room.loops.state === 'recording')
  for (const k of ['a', 'd', 'g']) await p.keyboard.press(k, { delay: 150 })
  await p.keyboard.press('Space')
  await p.waitForFunction(() => parlor.room.layers.length === 1 && parlor.room.loops.state === 'idle')
  await p.click('#tiles .tile:has-text("Drums")')
  await p.click('#tiles .tile:has-text("Backing voices")')
  c.ok(
    (await p.evaluate(() => parlor.room.band.length)) === 2,
    `${who}: it loops, with drums and voices`,
  )
  const owl = await p.evaluate(async () => {
    const { room, engine } = parlor,
      was = room.instrument
    await room.setInstrument('owl')
    engine.liveOn('t', 64, 90, performance.now())
    const n = engine.nodes.get('live'),
      b = new Float32Array(1024),
      end = performance.now() + 900
    let best = 0
    while (performance.now() < end) {
      n.meter.getFloatTimeDomainData(b)
      best = Math.max(best, rms(b))
      await wait(15)
    }
    engine.liveOff('t')
    await room.setInstrument(was)
    return best
  })
  c.ok(owl > 0.02, `${who}: an owl hoots from inside the file, with no internet`, owl)
  await p.click('#save')
  await p.fill('#shelf input[type=text]', 'First one')
  await p.click('#shelf button:text-is("Save")')
  await p.reload()
  await enter(p)
  await p.click('#open')
  await p.click('.saved button:text-is("Open")')
  await p.waitForTimeout(150)
  await p.keyboard.press('Enter')
  await p.waitForTimeout(600)
  c.ok(
    await p.evaluate(
      async () =>
        parlor.room.layers.length === 1 &&
        parlor.room.band.length === 2 &&
        rms((await hear(900))[0]) > 0.005,
    ),
    `${who}: closed and opened again, the saved loop is there and plays`,
  )
  await p.click('#about-btn')
  c.ok(
    /MIT/.test(await p.textContent('#about pre')) &&
      /SIL OPEN FONT/i.test(await p.textContent('#about pre')),
    `${who}: the licences travel with it`,
  )
  c.ok(!out.length && !errs.length, `${who}: nothing was loaded from outside, and no errors`, [
    ...out,
    ...errs,
  ])
  await x.close()
  fs.rmSync(file)
}
// The long ones start first, so nothing is left waiting on them at the end.
const LONG = [
    'phoneSafari',
    'phoneChrome',
    'instruments',
    'modulators',
    'jam',
    'animals',
    'piano',
    'loops',
  ],
  pick = process.argv.slice(2).filter((x) => sections[x]),
  run = pick.length ? pick : [...LONG, ...Object.keys(sections).filter((x) => !LONG.includes(x))]
// Five at a time: these measure live sound, and a machine with no time to spare gives false readings.
const one = async (k) => {
  const t = Date.now()
  try {
    await sections[k]()
  } catch (e) {
    c.ok(false, `${k} stopped early: ${e.message.split('\n').slice(0, 2).join(' ')}`)
  }
  console.log(`-- ${k}: ${((Date.now() - t) / 1000).toFixed(0)} s`)
}
try {
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (run.length) await one(run.shift())
    }),
  )
  c.ok(!a.errors.length, 'no page errors', a.errors)
} finally {
  c.done()
  await a.close()
  process.exit()
}
