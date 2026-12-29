// From the app's folder: node listen/capture.mjs <saved-session-id>
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
const id = process.argv[2]
if (!/^[a-z0-9-]{3,60}$/.test(id)) throw Error('Supply a saved session ID')
const dir = 'tests/browser/out/listen/' + id
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage()
  p.on('pageerror', console.error)
  await p.goto('http://127.0.0.1:4747/')
  await p.click('#own')
  const meta = await p.evaluate(async (id) => {
    const { engine: e, session: s } = musicmaker
    await musicmaker.openSession(id)
    const ctx = e.ctx,
      rate = ctx.sampleRate,
      a = s.arr
    const duration = (a.bars * a.bpb * 60) / a.bpm
    const taps = (window.taps = [])
    function tap(node, name, channel = 0) {
      const rec = new AudioWorkletNode(ctx, 'mm-recorder')
      node.connect(rec, channel)
      rec.connect(ctx.destination) // silent recorder output
      const blocks = []
      rec.port.onmessage = ({ data }) => blocks.push(data)
      taps.push({ name, blocks, rec })
    }
    const split = ctx.createChannelSplitter(2)
    e.meter.connect(split)
    tap(split, 'left')
    tap(split, 'right', 1)
    for (const [name, node] of e.nodes) if (name !== 'live') tap(node.pan, name)
    const start = e.startSource.bind(e)
    e.startSource = (key, ...args) => {
      start(key, ...args)
      if (e.sources.has(key) && !taps.some((t) => t.name === key)) tap(e.sources.get(key).g, key)
    }
    e.trace = []
    e.play(a)
    return {
      name: s.name,
      rate,
      duration,
      start: e.scheduler.timeAt(0),
      bpm: a.bpm,
      bpb: a.bpb,
      bars: a.bars,
    }
  }, id)
  await p.waitForFunction((m) => musicmaker.engine.ctx.currentTime > m.start + m.duration + 0.15, meta, {
    timeout: meta.duration * 2000 + 15000,
  })
  const result = await p.evaluate((m) => {
    const e = musicmaker.engine
    e.panic()
    const n = Math.round(m.duration * m.rate)
    window.samples = taps.map(({ name, blocks }) => {
      const x = new Float32Array(n)
      let covered = 0
      for (const { t, pcm } of blocks) {
        const at = Math.round((t - m.start) * m.rate)
        if (at >= n || at + pcm.length <= 0) continue
        const clip = pcm.subarray(Math.max(0, -at), n - at)
        x.set(clip, Math.max(0, at))
        covered += clip.length
      }
      if ((name === 'left' || name === 'right') && covered !== n)
        throw Error('Incomplete master capture')
      return x
    })
    return {
      tracks: taps.map((t) => t.name),
      notes: e.trace.filter((t) => t.time < m.start + m.duration && t.pitch != null),
    }
  }, meta)
  for (const i of result.tracks.keys()) {
    const encoded = await p.evaluate((i) => {
      const bytes = new Uint8Array(samples[i].buffer)
      let s = ''
      for (let k = 0; k < bytes.length; k += 16384)
        s += String.fromCharCode(...bytes.subarray(k, k + 16384))
      return btoa(s)
    }, i)
    await writeFile(dir + '/' + i + '.f32', Buffer.from(encoded, 'base64'))
  }
  await writeFile(dir + '/capture.json', JSON.stringify({ ...meta, ...result }))
  console.log(dir, result.tracks, result.notes.length)
} finally {
  await browser.close()
}
