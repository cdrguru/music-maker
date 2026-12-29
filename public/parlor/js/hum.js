// Humming: find the notes in a voice, then the song on the program they fit best. All of it on this computer. It knows only the songs that are here, and says so.
import { SONGS, melody } from './lessons.js'

// The pitch of a short piece of sound as a MIDI number with a fraction, or null when nobody is humming.
export function pitch(x, rate, top = 900) {
  let e = 0
  for (const v of x) e += v * v
  if (Math.sqrt(e / x.length) < 0.008) return null
  const lo = Math.floor(rate / top),
    hi = Math.min(Math.floor(rate / 75), Math.floor(x.length / 2)),
    n = x.length - hi,
    d = new Float32Array(hi + 1)
  let sum = 0
  for (let tau = 1; tau <= hi; tau++) {
    let s = 0
    for (let i = 0; i < n; i += 2) {
      const q = x[i] - x[i + tau]
      s += q * q
    }
    sum += s
    d[tau] = sum ? (s * tau) / sum : 1
  }
  let at = -1
  for (let tau = lo; tau < hi; tau++)
    if (d[tau] < 0.18) {
      while (tau + 1 < hi && d[tau + 1] < d[tau]) tau++
      at = tau
      break
    }
  if (at < 0) return null
  const [a, b, c] = [d[at - 1], d[at], d[at + 1]],
    fine = at + (a + c - 2 * b ? (a - c) / (2 * (a + c - 2 * b)) : 0)
  return 69 + 12 * Math.log2(rate / fine / 440)
}
// Frames of pitch to notes. A slide or a wobble stays one note, a real step starts another.
export function notes(frames, step = 0.03) {
  const out = []
  let cur = null,
    gap = 0
  const mid = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)],
    end = () => {
      if (cur && cur.p.length * step >= 0.1) out.push({ pitch: mid(cur.p), dur: cur.p.length * step })
      cur = null
    }
  const smooth = frames.map((p, i) => {
    const l = frames.slice(Math.max(0, i - 2), i + 3).filter((v) => v !== null)
    return p === null || l.length < 2 ? null : mid(l)
  })
  for (const p of smooth) {
    if (p === null) {
      if (++gap > 2) end()
      continue
    }
    gap = 0
    if (cur && Math.abs(p - mid(cur.p.slice(-9))) > 0.65) end()
    ;(cur ??= { p: [] }).p.push(p)
  }
  end()
  return out
}
const joined = (l) =>
  l.reduce((out, p) => {
    if (!out.length || Math.abs(out.at(-1) - p) > 0.6) out.push(p)
    return out
  }, [])
const TUNES = SONGS.map((song) => ({ song, p: joined(melody(song).map((n) => n.pitch)) }))
// How far a hum is from a tune, in any key, starting anywhere. Zero is perfect. A missed or an extra note costs less than a wrong one held against the tune.
function distance(h, s) {
  let best = 1
  const shifts = new Set()
  for (const a of h.slice(0, 3)) for (const b of s) shifts.add(Math.round((b - a) * 2) / 2)
  for (const by of shifts) {
    let row = new Array(s.length + 1).fill(0)
    for (const p of h) {
      const next = [row[0] + 0.7]
      for (let j = 1; j <= s.length; j++)
        next[j] = Math.min(
          row[j - 1] + Math.min(1, Math.max(0, Math.abs(p + by - s[j - 1]) - 0.35) / 1.6),
          row[j] + 0.7,
          next[j - 1] + 0.7,
        )
      row = next
    }
    best = Math.min(best, Math.min(...row) / h.length)
  }
  return best
}
export function match(hummed) {
  const h = joined(hummed.map((n) => n.pitch))
  if (h.length < 5) return { song: null, sure: 0, heard: h.length }
  const all = TUNES.map((x) => ({ song: x.song, d: distance(h, x.p) })).sort((a, b) => a.d - b.d),
    [a, b] = all,
    lead = b.d - a.d
  const sure = a.d < 0.2 && lead > 0.1 ? 0.92 : a.d < 0.32 && lead > 0.04 ? 0.65 : 0
  return { song: sure ? a.song : null, sure, heard: h.length, d: a.d, lead }
}
// Listens for one hum. The microphone is on only for this, and the sound is never kept or sent.
export async function listenForHum(engine, { seconds = 9, level = () => {} } = {}) {
  if (!navigator.mediaDevices?.getUserMedia)
    throw Error('This browser cannot listen. Type a word or two about the song instead.')
  let stream
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'
  } catch {}
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
    })
  } catch (e) {
    throw Error(
      e.name === 'NotAllowedError'
        ? 'The microphone is not allowed for this page yet. You can type a word or two instead.'
        : 'I could not reach a microphone. You can type a word or two instead.',
    )
  }
  const { ctx } = engine,
    src = ctx.createMediaStreamSource(stream),
    an = ctx.createAnalyser(),
    buf = new Float32Array((an.fftSize = 2048)),
    frames = []
  src.connect(an)
  let stop
  const done = new Promise((ok) => {
    let still = 0
    const t0 = performance.now()
    const finish = () => {
      clearInterval(timer)
      src.disconnect()
      for (const t of stream.getTracks()) t.stop()
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback'
      } catch {}
      ok(match(notes(frames)))
    }
    stop = finish
    const timer = setInterval(() => {
      an.getFloatTimeDomainData(buf)
      const p = pitch(buf, ctx.sampleRate)
      const due = Math.floor((performance.now() - t0) / 30)
      while (frames.length < due) frames.push(p)
      level(p === null ? 0 : 1)
      still = p === null ? still + 1 : 0
      const sang = frames.filter((f) => f !== null).length
      if (performance.now() - t0 > seconds * 1000 || (sang > 60 && still > 45)) finish()
    }, 30)
  })
  return { done, stop: () => stop() }
}
