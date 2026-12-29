// Recordings people keep. Everything is made in this page, and nothing leaves it unless they save it or share it.
// AAC first, because every phone plays it. Plain audio/mp4 can come out as Opus, which some do not.
export const AUDIO = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']
export const able = (list) =>
  typeof MediaRecorder === 'undefined'
    ? null
    : (list.find((t) => MediaRecorder.isTypeSupported(t)) ?? null)
export const extension = (type) =>
  type.includes('mp4') ? (type.startsWith('video') ? 'mp4' : 'm4a') : 'webm'
export const fileName = (title, more, type) =>
  `${[
    title
      .replace(/[^\p{L}\p{N}' ,-]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Calliope',
    more,
  ]
    .filter(Boolean)
    .join(', ')}.${extension(type)}`
export const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
// A singer hears the band a moment after it leaves the page, and the voice takes a moment more to come back. In the recording the band waits that long, so the two line up.
const EVEN = 0.006 // the compressor on the voice holds it this long
export const lag = ({ output, base, input }) =>
  Math.min(
    0.5,
    Math.max(
      0,
      (output > 0 ? output : (base > 0 ? base : 0) + 0.02) + (input >= 0 ? input : 0.012) + EVEN,
    ),
  )

// The microphone and the band, mixed into one recording. The voice goes to the recording only, never to the speakers.
export async function openVoice(engine, { headphones, type }) {
  if (!navigator.mediaDevices?.getUserMedia)
    throw Error('This browser cannot listen, so it cannot record you.')
  const session = (t) => {
    try {
      if (navigator.audioSession) navigator.audioSession.type = t
    } catch {}
  }
  let stream
  session('play-and-record')
  // Without headphones the microphone hears the band too, so the browser is asked to take it out.
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: !headphones, noiseSuppression: false, autoGainControl: true },
    })
  } catch (e) {
    session('playback')
    throw Error(
      e.name === 'NotAllowedError'
        ? 'The microphone is not allowed for this page yet. Allow it, then tap Record again.'
        : 'I could not reach a microphone.',
    )
  }
  const { ctx } = engine,
    N = (k, set = {}) => {
      const n = ctx[`create${k}`]()
      for (const [p, v] of Object.entries(set))
        n[p] instanceof AudioParam ? (n[p].value = v) : (n[p] = v)
      return n
    }
  const mic = ctx.createMediaStreamSource(stream),
    low = N('BiquadFilter', { type: 'highpass', frequency: 90 }),
    even = N('DynamicsCompressor', { threshold: -26, ratio: 3, attack: 0.006, release: 0.18, knee: 12 }),
    voice = N('Gain', { gain: 0.85 }),
    sum = N('DynamicsCompressor', { threshold: -4, ratio: 18, knee: 3, attack: 0.002, release: 0.12 }),
    room = N('Convolver', { buffer: hall(ctx) }),
    wet = N('Gain', { gain: 0.22 }),
    ear = N('Analyser', { fftSize: 1024 }),
    out = ctx.createMediaStreamDestination()
  const wait = ctx.createDelay(1),
    band = N('Gain', { gain: Math.min(3, Math.max(0.6, 0.62 / (engine.musicLevel || 0.62))) })
  wait.delayTime.value = lag({
    output: ctx.outputLatency,
    base: ctx.baseLatency,
    input: stream.getAudioTracks()[0].getSettings?.().latency,
  })
  mic.connect(low).connect(even).connect(voice).connect(sum).connect(out)
  voice.connect(room).connect(wet).connect(sum)
  mic.connect(ear)
  engine.gate.connect(band).connect(wait).connect(sum)
  const rec = new MediaRecorder(out.stream, { mimeType: type, audioBitsPerSecond: 192000 }),
    parts = [],
    buf = new Float32Array(1024),
    from = ctx.currentTime
  let loud = 0
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data)
  const close = () => {
    engine.gate.disconnect(band)
    mic.disconnect()
    for (const t of stream.getTracks()) t.stop()
    session('playback')
  }
  return {
    begin() {
      rec.start(1000)
    },
    get seconds() {
      return ctx.currentTime - from
    },
    wait: wait.delayTime.value,
    level() {
      ear.getFloatTimeDomainData(buf)
      let e = 0
      for (const v of buf) e += v * v
      const now = Math.sqrt(e / buf.length)
      loud = Math.max(loud, now)
      return now
    },
    stop() {
      const seconds = ctx.currentTime - from
      return new Promise((ok) => {
        const end = () => {
          close()
          ok({ blob: new Blob(parts, { type: type.split(';')[0] }), type, seconds, heard: loud > 0.006 })
        }
        if (rec.state === 'inactive') return end()
        rec.onstop = end
        rec.stop()
      })
    },
  }
}
function hall(ctx) {
  const n = Math.floor(ctx.sampleRate * 1.3),
    b = ctx.createBuffer(2, n, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const x = b.getChannelData(c)
    let last = 0
    for (let i = 0; i < n; i++) {
      last += 0.35 * (Math.random() * 2 - 1 - last)
      x[i] = last * Math.exp((-5.5 * i) / n)
    }
  }
  return b
}

export function makeTakes({ $, el, guard, room, engine, line, draw, quiet, song, again }) {
  const d = $('take'),
    t = { rec: null, song: null, last: null, timer: 0, busy: false },
    type = able(AUDIO),
    name = (x) => x.title.split(' (')[0]
  const button = (textContent, go, on) =>
      el('button', { type: 'button', textContent, className: on ? 'on' : '', onclick: guard(go) }),
    open = (...kids) => {
      d.replaceChildren(...kids)
      if (!d.open) d.showModal()
    }
  function ask() {
    const x = song()
    if (!x) throw Error('Pick a song first, and then I can record you.')
    if (!type) throw Error('This browser cannot record. A newer Chrome, Edge or Safari can.')
    if (t.rec || t.busy) return
    if (t.last) return review(t.last)
    open(
      el('h3', { textContent: 'Sing it and keep it' }),
      el('p', {
        textContent: `I turn on the microphone, play ${name(x)} from the top, and record you with the band. It stays on this device unless you save it or share it.`,
      }),
      el('p', {
        textContent:
          'Are you wearing headphones? They sound best, because then the microphone hears only you.',
      }),
      el(
        'div',
        { className: 'row' },
        button('Yes, headphones on', () => begin(x, true), true),
        button('No headphones', () => begin(x, false)),
        button('Not now', () => d.close()),
      ),
    )
  }
  async function begin(x, headphones) {
    if (t.busy) return
    t.busy = true
    d.close()
    quiet()
    try {
      await room.wake()
      const rec = await openVoice(engine, { headphones, type })
      if (room.playing) room.stop()
      t.song = x
      forget()
      t.rec = rec
      rec.begin()
      line(`Recording. I will play you in.`)
      try {
        await again(x)
      } catch (e) {
        t.rec = null
        await rec.stop()
        throw e
      }
    } finally {
      t.busy = false
    }
    let over = 0
    // It ends with the song, with Stop, or when they go somewhere else.
    t.timer = setInterval(() => {
      if (!t.rec) return clearInterval(t.timer)
      const on = t.rec.level()
      $('s-rec').style.setProperty('--loud', Math.min(1, on * 8).toFixed(2))
      show()
      if (room.playing && song() === x) {
        over = 0
        return
      }
      if (++over > (song() === x ? 14 : 2)) finish()
    }, 100)
    draw()
  }
  async function finish() {
    const rec = t.rec
    if (!rec) return
    clearInterval(t.timer)
    t.rec = null
    const r = await rec.stop()
    draw()
    if (r.seconds < 5) return line('That one was too short to keep. Tap Record to try again.')
    t.last = {
      kind: 'audio',
      title: `${name(t.song)}, with you`,
      file: new File([r.blob], fileName(name(t.song), 'with me', r.type), { type: r.blob.type }),
      note: r.heard
        ? 'It is on this device only. Save it to keep it, because it goes when this page closes.'
        : 'I could not hear a voice on this one. Check the microphone, then sing it again.',
      forget,
      again: () => {
        const x = t.song
        if (song() !== x)
          return again(x).then(() => {
            room.stop()
            ask()
          })
        ask()
      },
    }
    review(t.last)
  }
  function forget() {
    if (t.last?.url) URL.revokeObjectURL(t.last.url)
    t.last = null
  }
  // Hear or watch it, then keep it, share it, or throw it away.
  function review(r) {
    if (room.playing) room.stop()
    r.url ??= URL.createObjectURL(r.file)
    const player = el(r.kind, { controls: true, src: r.url, playsInline: true })
    player.setAttribute('aria-label', r.title)
    if (r.poster) player.poster = r.poster
    const bin = button('Throw it away', () => {
      if (bin.textContent !== 'Sure?') {
        bin.textContent = 'Sure?'
        return
      }
      player.pause()
      d.close()
      r.forget()
      line('It is gone.')
      draw()
    })
    const save = button(
        'Save it',
        () => {
          const a = el('a', { href: r.url, download: r.file.name })
          a.click()
          note.textContent = `Saved as ${r.file.name}.`
        },
        true,
      ),
      note = el('p', { textContent: r.note })
    const share = navigator.canShare?.({ files: [r.file] })
      ? [
          button('Share', async () => {
            try {
              await navigator.share({ files: [r.file], title: r.title })
            } catch (e) {
              if (e.name !== 'AbortError')
                throw Error('Sharing did not open here. Save it, then attach the file to a message.')
            }
          }),
        ]
      : []
    open(
      el('h3', { textContent: r.title }),
      player,
      note,
      el(
        'div',
        { className: 'row' },
        save,
        ...share,
        button(r.kind === 'audio' ? 'Sing it again' : 'Make another', () => {
          player.pause()
          d.close()
          r.forget()
          return r.again()
        }),
        bin,
        button('Close', () => d.close()),
      ),
    )
  }
  d.addEventListener('close', () => {
    for (const m of d.querySelectorAll('audio, video')) m.pause()
    draw()
  })
  function show() {
    const b = $('s-rec')
    b.classList.toggle('on', !!t.rec)
    b.classList.toggle('has', !t.rec && !!t.last)
    b.setAttribute('aria-pressed', !!t.rec)
    b.textContent = t.rec ? clock(t.rec.seconds) : t.last ? 'My take' : 'Record'
    b.setAttribute(
      'aria-label',
      t.rec
        ? 'Recording. Tap to stop'
        : t.last
          ? 'Hear what you recorded'
          : 'Record my voice with the band',
    )
  }
  $('s-rec').onclick = guard(() => (t.rec ? room.stop() : ask()))
  room.canRecord = !!type
  room.recordVoice = () => {
    ask()
    return t.last
      ? 'Here is the one you made.'
      : 'Are you wearing headphones? Tap your answer, and we start from the top.'
  }
  return {
    t,
    ask,
    review,
    show,
    finish,
    get on() {
      return !!t.rec
    },
    get can() {
      return !!type
    },
  }
}
