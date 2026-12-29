// Your key. One low note and one high note say what a voice can reach, and every song then opens where it fits. All of it in this page.
import { melody } from './lessons.js'
import { pitch } from './hum.js'

const MOST = 7,
  FRAME = 0.03,
  HOLD = 27 // a note held for eight tenths of a second counts
export const isVoice = (v) =>
  !!v && [v.lo, v.hi].every((x) => Number.isInteger(x) && x >= 24 && x <= 100) && v.hi - v.lo >= 5
// Two notes in either order. Null when they are nearly the same, because then they say nothing about a range.
export const voiceOf = (a, b) => {
  const v = { lo: Math.min(a, b), hi: Math.max(a, b) }
  return isVoice(v) ? v : null
}
// How many half steps to move a song so that it sits inside a voice. A lower voice sings the same notes octaves down, so octaves do not count.
// A song that fits stays as near to its own key as it can. One that is wider than the voice goes where the least is out of reach, and a note too high counts for more than one too low.
export function fit(song, { lo, hi }) {
  const p = melody(song).map((n) => n.pitch),
    low = Math.min(...p),
    high = Math.max(...p)
  let best = { cost: Infinity, by: 0 }
  for (let away = 0; away <= MOST; away++)
    for (const by of away ? [-away, away] : [0])
      for (let o = -36; o <= 24; o += 12) {
        const cost = 1.5 * Math.max(0, high + by + o - hi) + Math.max(0, lo - low - by - o)
        if (cost < best.cost) best = { cost, by }
      }
  return best.by
}
export const fits = (song, { lo, hi }) => {
  const p = melody(song).map((n) => n.pitch)
  return Math.max(...p) - Math.min(...p) <= hi - lo
}
// The note being held at the end of some frames of pitch, or null. A wobble is still one note. Talking, a slide and silence are not.
export function steady(frames, need = HOLD) {
  if (frames.length < need) return null
  const l = frames.slice(-need),
    on = l.filter((p) => p !== null)
  if (on.length < need * 0.9) return null
  const mid = [...on].sort((a, b) => a - b)[Math.floor(on.length / 2)]
  return on.filter((p) => Math.abs(p - mid) < 0.75).length >= on.length * 0.9 ? Math.round(mid) : null
}

// The microphone, open for the two notes and closed after them. Nothing it hears is kept or sent.
async function ears(engine) {
  if (!navigator.mediaDevices?.getUserMedia)
    throw Error(
      'This browser cannot listen. Lower and Higher do the same job, and I remember them for each song.',
    )
  const session = (t) => {
    try {
      if (navigator.audioSession) navigator.audioSession.type = t
    } catch {}
  }
  let stream
  session('play-and-record')
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
    })
  } catch (e) {
    session('playback')
    throw Error(
      e.name === 'NotAllowedError'
        ? 'The microphone is not allowed for this page yet. Lower and Higher do the same job, and I remember them for each song.'
        : 'I could not reach a microphone. Lower and Higher do the same job.',
    )
  }
  const { ctx } = engine,
    src = ctx.createMediaStreamSource(stream),
    an = ctx.createAnalyser(),
    buf = new Float32Array((an.fftSize = 2048))
  src.connect(an)
  let timer = 0
  return {
    // One held note. It hears the note change, and waits for quiet first, so the end of the last note is not taken for this one.
    note(seen, seconds = 15) {
      return new Promise((ok) => {
        const t0 = performance.now(),
          frames = []
        let ready = false,
          last = t0
        clearInterval(timer)
        timer = setInterval(() => {
          an.getFloatTimeDomainData(buf)
          const p = pitch(buf, ctx.sampleRate, 1400)
          if (!ready) {
            if (p !== null && performance.now() - t0 < 4000) return
            ready = true
          }
          // A slow phone looks less often, so each look counts for the time since the last one.
          const at = performance.now()
          for (let i = Math.min(4, Math.max(1, Math.round((at - last) / (FRAME * 1000)))); i > 0; i--)
            frames.push(p)
          last = at
          const held = steady(frames),
            n =
              frames.length - 1 - frames.findLastIndex((x) => x === null || Math.abs(x - (p ?? 0)) > 0.9)
          seen(p, Math.min(1, n / HOLD))
          if (held !== null) {
            clearInterval(timer)
            ok(held)
          } else if (performance.now() - t0 > seconds * 1000) {
            clearInterval(timer)
            ok(null)
          }
        }, FRAME * 1000)
      })
    },
    close() {
      clearInterval(timer)
      src.disconnect()
      for (const t of stream.getTracks()) t.stop()
      session('playback')
    },
  }
}
const NAMES = ['C', 'C sharp', 'D', 'E flat', 'E', 'F', 'F sharp', 'G', 'A flat', 'A', 'B flat', 'B'],
  called = (p) => NAMES[((p % 12) + 12) % 12],
  an = (x) => (/^[AEF]/.test(x) ? 'an' : 'a')

export function makeKey({ $, el, guard, room, songs, line, draw, quiet }) {
  const d = $('find-key'),
    k = { mic: null, run: 0 },
    button = (textContent, go, on) =>
      el('button', { type: 'button', textContent, className: on ? 'on' : '', onclick: guard(go) }),
    p = (textContent) => el('p', { textContent })
  const show = (...kids) => {
      d.replaceChildren(...kids)
      if (!d.open) d.showModal()
    },
    row = (...l) => el('div', { className: 'row' }, ...l)
  const shut = () => {
      k.run++
      k.mic?.close()
      k.mic = null
    },
    away = () => {
      shut()
      if (d.open) d.close()
    }
  d.addEventListener('close', shut)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && k.mic) away()
  })
  function open() {
    const v = room.voice()
    if (v) return found(v)
    ask()
    return 'Sing me one low note and one high note, and every song opens where you can sing it.'
  }
  const ask = (more) =>
    show(
      el('h3', { textContent: 'Find my key' }),
      p(
        more ??
          'Sing one low note and one high note. Every song then opens where your voice is comfortable.',
      ),
      p(
        'I turn on the microphone for those two notes only. The sound stays in this page. It is not saved or sent anywhere.',
      ),
      row(button('Turn on the microphone', listen, true), button('Not now', away)),
    )
  async function listen() {
    shut()
    quiet()
    if (room.playing) room.stop()
    await room.wake()
    const run = k.run
    let mic
    try {
      mic = await ears(room.engine)
    } catch (e) {
      return run === k.run && d.open ? ask(e.message) : null
    }
    if (run !== k.run || !d.open) return mic.close()
    k.mic = mic
    const one = async (title, how) => {
      const head = el('h3', { textContent: title }),
        now = el('strong', { textContent: '\u2013' }),
        ring = el('div', { className: 'k-ring' }, now)
      ring.setAttribute('role', 'status')
      show(head, p(how), ring, row(button('Not now', away)))
      return mic.note((q, held) => {
        now.textContent = q === null ? '\u2013' : called(Math.round(q))
        ring.style.setProperty('--held', held.toFixed(2))
      })
    }
    const low = await one('Sing a low note', 'As low as is easy. Any sound will do, like ah. Hold it.')
    if (run !== k.run) return
    if (low === null) return missed()
    const high = await one(
      'Now a high note',
      `Your low note was ${an(called(low))} ${called(low)}. Now as high as is easy. Hold it.`,
    )
    if (run !== k.run) return
    shut()
    if (high === null) return missed()
    const v = voiceOf(low, high)
    if (!v)
      return ask(
        'Those two notes were nearly the same. Once more, one low and one high, as far apart as is easy.',
      )
    room.voice(v)
    draw()
    line('Found it. Every song now opens where you can sing it.')
    found(v)
  }
  const missed = () => {
    shut()
    ask('I did not hear one steady note. Come a little closer, and hold each one for a second or two.')
  }
  function found(v) {
    const wide = songs().filter((s) => !fits(s, v)).length
    show(
      el('h3', { textContent: 'Your key' }),
      p(
        `You sing from a low ${called(v.lo)} to a high ${called(v.hi)}. ${wide ? `Every song opens as close to that as it can. ${wide === 1 ? 'One reaches' : `${wide} reach`} a little further than your voice.` : 'Every song opens where that fits.'}`,
      ),
      p('Lower and Higher still move a song, and I remember that for each one.'),
      row(
        button('Done', away, true),
        button('Sing them again', () => ask()),
        button('Forget it', () => {
          room.voice(null)
          away()
          line('Forgotten. Every song is back in its own key.')
          draw()
        }),
      ),
    )
    return 'Here is your key.'
  }
  return { open, away }
}
