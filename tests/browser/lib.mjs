// Starts a private copy of MusicMaker and a Chromium with a simulated MIDI port. No real mic or keyboard is touched.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const OUT = path.join(ROOT, 'tests/browser/out')
fs.mkdirSync(OUT, { recursive: true })

export function chromePath() {
  if (fs.existsSync(chromium.executablePath())) return undefined
  const base = path.join(os.homedir(), 'Library/Caches/ms-playwright')
  for (const d of fs
    .readdirSync(base)
    .filter((x) => /^chromium-\d+$/.test(x))
    .sort()
    .reverse())
    for (const s of fs.readdirSync(path.join(base, d))) {
      const p = path.join(
        base,
        d,
        s,
        'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
      )
      if (fs.existsSync(p)) return p
    }
  throw Error('No Chromium found. Run: npx playwright install chromium')
}
const fakeMidi = () => {
  class Port extends EventTarget {
    constructor(id, name) {
      super()
      Object.assign(this, {
        id,
        name,
        type: 'input',
        state: 'connected',
        connection: 'open',
        onmidimessage: null,
      })
    }
  }
  const port = new Port('sim-1', 'Simulated Keyboard'),
    access = { inputs: new Map([[port.id, port]]), outputs: new Map(), onstatechange: null }
  navigator.requestMIDIAccess = async () => access
  window.sim = {
    send: (...data) =>
      port.onmidimessage?.({ data: new Uint8Array(data), timeStamp: performance.now() }),
    unplug: () => {
      port.state = 'disconnected'
      access.onstatechange?.({ port })
    },
    plug: () => {
      port.state = 'connected'
      access.onstatechange?.({ port })
    },
    // Plays events [{beat, data}] against the app's own clock, the way a player follows the click.
    play: (events) => {
      const e = window.musicmaker.engine,
        t = setInterval(() => {
          const b = e.scheduler.beatAt(e.ctx.currentTime - e.latency) - (e.scheduler.rec?.startBeat ?? 0)
          while (events.length && events[0].beat <= b) window.sim.send(...events.shift().data)
          if (!events.length) clearInterval(t)
        }, 2)
    },
  }
}
export async function start({
  port,
  mic,
  speech = false,
  llm = 'http://127.0.0.1:9/v1',
  env = {},
  viewport = { width: 1440, height: 900 },
  path: at = '',
  ready = () => window.musicmaker?.agent.status.stt,
}) {
  const sessions = fs.mkdtempSync(path.join(os.tmpdir(), 'musicmaker-test-'))
  const srv = spawn('node', ['server/server.mjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: port,
      MUSICMAKER_SESSIONS: sessions,
      ...(speech ? {} : { MUSICMAKER_NO_SPEECH: '1' }),
      ...(llm ? { MUSICMAKER_LLM_URL: llm } : {}),
      ...env,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  // However this run ends, broken or stopped, its server and its temporary songs go with it.
  const clear = () => {
      srv.kill()
      fs.rmSync(sessions, { recursive: true, force: true })
    },
    stop = () => process.exit(1)
  process.on('exit', clear)
  for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.once(s, stop)
  await new Promise((ok, no) => {
    srv.stdout.on('data', (d) => {
      if (/answered/.test(d)) process.stdout.write(d)
      if (/ready/.test(d)) ok()
    })
    srv.on('exit', () => no(Error('server did not start')))
  })
  const silence = path.join(OUT, 'silence.wav')
  if (!fs.existsSync(silence)) {
    const b = Buffer.alloc(44 + 96000)
    b.write('RIFF')
    b.writeUInt32LE(36 + 96000, 4)
    b.write('WAVEfmt ', 8)
    b.writeUInt32LE(16, 16)
    b.writeUInt16LE(1, 20)
    b.writeUInt16LE(1, 22)
    b.writeUInt32LE(48000, 24)
    b.writeUInt32LE(96000, 28)
    b.writeUInt16LE(2, 32)
    b.writeUInt16LE(16, 34)
    b.write('data', 36)
    b.writeUInt32LE(96000, 40)
    fs.writeFileSync(silence, b)
  }
  const browser = await chromium.launch({
    executablePath: chromePath(),
    args: [
      '--mute-audio',
      '--autoplay-policy=no-user-gesture-required',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${mic ?? silence}`,
    ],
  })
  const ctx = await browser.newContext({ viewport, acceptDownloads: true, permissions: ['microphone'] }),
    page = await ctx.newPage(),
    errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/50[0-9]|status of 4/.test(m.text())) errors.push(m.text())
  })
  await page.addInitScript(fakeMidi)
  await page.goto(`http://127.0.0.1:${port}${at}`)
  await page.waitForFunction(ready)
  return {
    page,
    ctx,
    fakeMidi,
    errors,
    sessions,
    url: `http://127.0.0.1:${port}`,
    async close() {
      await browser.close()
      clear()
      process.off('exit', clear)
      for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.off(s, stop)
    },
  }
}
export const events = (take) =>
  [
    ...take.notes.flatMap((n) => [
      { beat: n.start, data: [0x90, n.pitch, n.vel] },
      { beat: n.start + n.dur, data: [0x80, n.pitch, 0] },
    ]),
    ...(take.pedal ?? []).map((p) => ({ beat: p.beat, data: [0xb0, 64, p.down ? 127 : 0] })),
  ].sort((a, b) => a.beat - b.beat)
// Peak level per track over a window, read from the live audio graph.
export const levels = (page, ms, ids) =>
  page.evaluate(
    async ([ms, ids]) => {
      const e = window.musicmaker.engine,
        out = Object.fromEntries(ids.map((i) => [i, 0])),
        end = performance.now() + ms
      while (performance.now() < end) {
        for (const i of ids) out[i] = Math.max(out[i], e.level(i))
        await new Promise((r) => setTimeout(r, 15))
      }
      return out
    },
    [ms, ids],
  )
export const until = (page, f, arg, timeout = 30000) =>
  page.waitForFunction(f, arg, { timeout, polling: 20 })

export function checker(name) {
  const bad = []
  let n = 0
  return {
    ok(cond, what, got) {
      n++
      if (!cond) bad.push(what)
      console.log(
        `${cond ? '  ok  ' : ' FAIL '} ${what}${got === undefined ? '' : `  [${typeof got === 'string' ? got : JSON.stringify(got)}]`}`,
      )
    },
    done() {
      console.log(`${name}: ${n - bad.length} of ${n} passed`)
      if (bad.length) process.exitCode = 1
    },
  }
}
export const say = async (p, text) => {
  const n = await p.evaluate(() => document.querySelectorAll('.msg:not(.me)').length)
  await p.fill('#say', text)
  await p.press('#say', 'Enter')
  await p.waitForFunction((n) => document.querySelectorAll('.msg:not(.me)').length > n, n, {
    timeout: 60000,
  })
  return p.evaluate(() => [...document.querySelectorAll('.msg')].at(-1).innerText)
}
export const arr = (p) => p.evaluate(() => JSON.parse(JSON.stringify(musicmaker.session.arr)))
export const speechReady = async (p) => {
  for (let i = 0; i < 200; i++) {
    const h = await p.evaluate(async () => (await fetch('/api/health')).json())
    if (h.tts.state === 'ready' && h.stt.state === 'ready') return
    if (h.tts.state === 'failed' || h.stt.state === 'failed')
      throw Error('Local speech worker failed to load.')
    await new Promise((r) => setTimeout(r, 400))
  }
  throw Error('Speech did not start.')
}
// Tests never reach the speakers. Chrome has a switch for it. Safari's engine has none, so every sound on its way out passes a gain of zero.
// Anything a test measures is read before that point.
const mute = () => {
  const real = AudioNode.prototype.connect,
    outs = new Map()
  globalThis.muted = { outs, sent: 0 }
  AudioNode.prototype.connect = function (to, ...rest) {
    if (!(to instanceof AudioDestinationNode) || !(to.context instanceof AudioContext))
      return real.call(this, to, ...rest)
    let g = outs.get(to.context)
    if (!g) {
      g = to.context.createGain()
      g.gain.value = 0
      real.call(g, to)
      outs.set(to.context, g)
    }
    muted.sent++
    real.call(this, g, ...rest)
    return to
  }
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function () {
    this.muted = true
    return play.call(this)
  }
}
export async function silent(launch) {
  const b = await launch,
    make = b.newContext.bind(b)
  b.newContext = async (o) => {
    const x = await make(o)
    await x.addInitScript(mute)
    return x
  }
  return b
}
