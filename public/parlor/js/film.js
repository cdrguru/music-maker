// A scene as a short video: the stage, its music and a few words, painted and recorded in this page. Nothing leaves it unless they save it or share it.
import { Look } from './look.js'
import { able, fileName } from './take.js'

// H.264 and AAC first, because phones, televisions and messages all play them.
export const VIDEO = [
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
]
// The size of the picture, and the size of the screen it is laid out for.
export const SHAPES = {
  tall: { name: 'Tall', size: [720, 1280], view: [405, 720] },
  wide: { name: 'Wide', size: [1280, 720], view: [1280, 720] },
}
export const SECONDS = 28
const ramp = (t, a, b) => {
  const v = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return v * v * (3 - 2 * v)
}
export const fades = (t, all = SECONDS) => ({
  picture: 1 - ramp(t, all - 1.5, all),
  curtain: 1 - ramp(t, 0.6, 2.8),
  title: ramp(t, 2, 3.4) * (1 - ramp(t, all - 5.6, all - 4.6)),
  credit: ramp(t, all - 4.4, all - 3.4),
  sound: ramp(t, 0, 0.25) * (1 - ramp(t, all - 2.2, all - 0.1)),
})
export function wrap(text, width, most) {
  const out = []
  let row = ''
  for (let w of String(text).trim().split(/\s+/).filter(Boolean)) {
    if (row && width(`${row} ${w}`) > most) {
      out.push(row)
      row = ''
    }
    while (width(w) > most && w.length > 1) {
      let n = w.length - 1
      while (n > 1 && width(w.slice(0, n)) > most) n--
      out.push(w.slice(0, n))
      w = w.slice(n)
    }
    row = row ? `${row} ${w}` : w
  }
  return row ? [...out, row] : out
}
// The same number of lines, as even as they can be, so one short word is not left by itself.
export function even(text, width, most) {
  const n = wrap(text, width, most).length
  if (n < 2) return wrap(text, width, most)
  let lo = most / n,
    hi = most
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2,
      rows = wrap(text, width, mid)
    if (rows.length <= n && rows.join(' ').length <= String(text).trim().length) hi = mid
    else lo = mid
  }
  return wrap(text, width, hi)
}
// One half of a red velvet curtain with a gold hem. It is drawn narrower as it is pulled aside, so the folds gather.
function velvet(w, h) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d'),
    n = 9
  c.width = w
  c.height = h
  for (let i = 0; i < n; i++) {
    const x = (i * w) / n,
      q = g.createLinearGradient(x, 0, x + w / n, 0)
    for (const [at, col] of [
      [0, '#2b030b'],
      [0.3, '#8f1528'],
      [0.52, '#c02a3f'],
      [0.75, '#7c1021'],
      [1, '#2b030b'],
    ])
      q.addColorStop(at, col)
    g.fillStyle = q
    g.fillRect(x, 0, w / n + 1, h)
  }
  const shade = g.createLinearGradient(0, 0, 0, h)
  shade.addColorStop(0, 'rgba(12,0,4,.6)')
  shade.addColorStop(0.35, 'rgba(12,0,4,0)')
  shade.addColorStop(1, 'rgba(12,0,4,.55)')
  g.fillStyle = shade
  g.fillRect(0, 0, w, h)
  const hem = g.createLinearGradient(w - 12, 0, w, 0)
  hem.addColorStop(0, '#8d5f1c')
  hem.addColorStop(0.5, '#f6d68a')
  hem.addColorStop(1, '#a8752a')
  g.fillStyle = hem
  g.fillRect(w - 12, 0, 12, h)
  return c
}

export function makeFilm({ $, el, guard, room, engine, line, draw, quiet, scenes, review }) {
  const d = $('film'),
    type = able(VIDEO),
    can =
      !!type && typeof HTMLCanvasElement !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream
  const f = {
    shape: innerWidth > innerHeight ? 'wide' : 'tall',
    words: '',
    job: null,
    last: null,
    raf: 0,
    look: null,
    cloth: null,
  }
  const canvas = el('canvas'),
    back = document.createElement('canvas'),
    g = canvas.getContext('2d')
  const button = (textContent, go, on) =>
      el('button', { type: 'button', textContent, className: on ? 'on' : '', onclick: guard(go) }),
    press = (b, on) => {
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', on)
    }
  function shape(k) {
    f.shape = k
    const {
      size: [w, h],
      view,
    } = SHAPES[k]
    canvas.width = w
    canvas.height = h
    f.cloth = velvet(Math.round(w / 2), h)
    f.look = new Look(back)
    f.look.size = [...view, w / view[0]]
    f.look.set(scenes.paint.look)
  }
  // One frame, t seconds in.
  function paint(now, t) {
    const [w, h] = SHAPES[f.shape].size,
      a = fades(t),
      at = room.playing ? engine.scheduler.position() : null,
      wide = f.shape === 'wide'
    f.look.draw(now, at ? at.inLoop : null)
    if (!back.width) return
    g.globalAlpha = 1
    g.fillStyle = '#0a0408'
    g.fillRect(0, 0, w, h)
    g.globalAlpha = a.picture
    g.drawImage(back, 0, 0, w, h)
    const half = w * ((wide ? 0.075 : 0.07) + a.curtain * (0.5 - (wide ? 0.075 : 0.07))) + 1
    g.drawImage(f.cloth, 0, 0, half, h)
    g.save()
    g.translate(w, 0)
    g.scale(-1, 1)
    g.drawImage(f.cloth, 0, 0, half, h)
    g.restore()
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.shadowColor = 'rgba(0,0,0,.75)'
    g.shadowBlur = 22
    let size = wide ? 76 : 66
    const font = () => {
        g.font = `700 ${size}px 'Libre Baskerville', Georgia, serif`
      },
      most = w * 0.76
    font()
    let rows = wrap(f.words, (s) => g.measureText(s).width, most)
    while (rows.length > (wide ? 3 : 5) && size > 34) {
      size -= 4
      font()
      rows = wrap(f.words, (s) => g.measureText(s).width, most)
    }
    rows = even(f.words, (s) => g.measureText(s).width, most)
    g.fillStyle = '#fff3d9'
    g.globalAlpha = a.title * a.picture
    rows.forEach((r, i) => g.fillText(r, w / 2, h * 0.42 + (i - (rows.length - 1) / 2) * size * 1.28))
    g.font = `600 ${wide ? 30 : 28}px 'DM Sans', system-ui, sans-serif`
    g.fillStyle = '#ffd99a'
    g.globalAlpha = a.credit * a.picture
    g.fillText('Music and picture made by', w / 2, h * 0.42 - 34)
    g.font = `400 ${wide ? 74 : 68}px Limelight, 'Libre Baskerville', serif`
    g.fillText('Calliope', w / 2, h * 0.42 + 26)
    g.shadowBlur = 0
    g.globalAlpha = 1
  }
  const ready = () => scenes.scene && !room.lesson && room.arr.made
  function ask() {
    if (!ready())
      throw Error('Videos are made from a scene. Tell me a memory first, under Take me back.')
    if (!can) throw Error('This browser cannot make a video. A newer Chrome, Edge or Safari can.')
    if (f.job) return
    if (f.last) return review(f.last)
    f.words = scenes.scene.title.slice(0, 60)
    shape(f.shape)
    const words = el('input', { type: 'text', maxLength: 60, value: f.words, autocomplete: 'off' })
    words.oninput = () => (f.words = words.value)
    const kinds = Object.entries(SHAPES).map(([k, x]) => {
      const b = button(x.name, () => {
        shape(k)
        for (const [q, o] of kinds) press(o, q === k)
      })
      press(b, k === f.shape)
      return [k, b]
    })
    d.replaceChildren(
      el('h3', { textContent: 'Make a video of this' }),
      canvas,
      el('label', {}, 'Words on the video', words),
      el('div', { className: 'row' }, ...kinds.map(([, b]) => b)),
      el('p', {
        textContent: `It takes ${SECONDS} seconds. Only these words go on it, and it stays on this device unless you save it or share it.`,
      }),
      el(
        'div',
        { className: 'row' },
        button('Make the video', make, true),
        button('Not now', () => d.close()),
      ),
    )
    d.showModal()
    look()
  }
  // While they choose, the picture shows how it will look with the words up.
  function look() {
    cancelAnimationFrame(f.raf)
    const step = (now) => {
      if (!d.open || f.job) return
      paint(now, 6)
      f.raf = requestAnimationFrame(step)
    }
    f.raf = requestAnimationFrame(step)
  }
  async function make() {
    if (f.job) return
    if (!ready()) {
      d.close()
      throw Error('The scene is over. Open it again, then make the video.')
    }
    quiet()
    f.words = f.words.trim()
    const title = f.words || scenes.scene.title,
      job = (f.job = { rec: null, parts: [], over: null }),
      { ctx } = engine
    const note = el('p', { textContent: 'Raising the curtain.' }),
      out = ctx.createMediaStreamDestination(),
      loud = ctx.createGain(),
      hush = () => {
        if (document.hidden)
          end('The video stopped because this page was put away. Try again and keep it on the screen.')
      }
    note.setAttribute('aria-live', 'off')
    d.replaceChildren(
      el('h3', { textContent: 'Making your video' }),
      canvas,
      note,
      el(
        'div',
        { className: 'row' },
        button('Cancel', () => end('No video was made.')),
      ),
    )
    const end = (why) => {
      if (job.over) return
      job.over = why
      cancelAnimationFrame(f.raf)
      document.removeEventListener('visibilitychange', hush)
      if (job.rec && job.rec.state !== 'inactive') job.rec.stop()
      else done()
    }
    const done = () => {
      engine.gate.disconnect(loud)
      loud.disconnect()
      for (const t of job.stream?.getTracks() ?? []) t.stop()
      f.job = null
      if (room.playing) room.stop()
      d.close()
      draw()
      if (job.over !== 'whole') return line(job.over)
      const file = new File(
        [new Blob(job.parts, { type: type.split(';')[0] })],
        fileName(title, '', type),
        { type: type.split(';')[0] },
      )
      f.last = {
        kind: 'video',
        title,
        file,
        poster: job.poster,
        note: 'It is on this device only. Save it to keep it, because it goes when this page closes.',
        again: () => ask(),
        forget,
      }
      review(f.last)
    }
    engine.gate.connect(loud).connect(out)
    loud.gain.value = 0
    document.addEventListener('visibilitychange', hush)
    try {
      await document.fonts?.ready
      if (room.playing) room.stop()
      paint(performance.now(), 0)
      job.stream = new MediaStream([
        ...canvas.captureStream(30).getVideoTracks(),
        ...out.stream.getAudioTracks(),
      ])
      job.rec = new MediaRecorder(job.stream, {
        mimeType: type,
        videoBitsPerSecond: 4e6,
        audioBitsPerSecond: 192000,
      })
      job.rec.ondataavailable = (e) => e.data.size && job.parts.push(e.data)
      job.rec.onstop = done
      job.rec.onerror = () => end('This browser stopped the video before it was done.')
      await room.play()
      if (job.over) return
      job.rec.start(1000)
    } catch (e) {
      job.over ??= 'x'
      cancelAnimationFrame(f.raf)
      document.removeEventListener('visibilitychange', hush)
      engine.gate.disconnect(loud)
      f.job = null
      d.close()
      throw e
    }
    const from = ctx.currentTime,
      full = Math.min(3, Math.max(0.6, 0.62 / (engine.musicLevel || 0.62)))
    const step = (now) => {
      if (job.over) return
      const t = ctx.currentTime - from
      if (t >= SECONDS) return end('whole')
      if (!room.playing && t > 1) return end('The music stopped, so the video did too.')
      paint(now, t)
      if (t > 6 && !job.poster) job.poster = canvas.toDataURL('image/jpeg', 0.8)
      loud.gain.setTargetAtTime(fades(t).sound * full, ctx.currentTime, 0.02)
      const s = `${Math.floor(t)} of ${SECONDS} seconds`
      if (note.textContent !== s) note.textContent = s
      f.raf = requestAnimationFrame(step)
    }
    f.raf = requestAnimationFrame(step)
  }
  function forget() {
    if (f.last?.url) URL.revokeObjectURL(f.last.url)
    f.last = null
  }
  d.addEventListener('cancel', (e) => {
    if (f.job) e.preventDefault()
  })
  d.addEventListener('close', () => {
    cancelAnimationFrame(f.raf)
    draw()
  })
  function show(on) {
    const b = $('s-video')
    b.hidden = !on || !can
    press(b, !!f.last)
    b.setAttribute('aria-label', f.last ? 'Watch the video you made' : 'Make a video of this scene')
  }
  $('s-video').onclick = guard(ask)
  room.makeVideo = () => {
    ask()
    return f.last
      ? 'Here is the one you made.'
      : 'Choose the words and the shape, then tap Make the video.'
  }
  return {
    f,
    ask,
    make,
    show,
    forget,
    get on() {
      return !!f.job
    },
  }
}
