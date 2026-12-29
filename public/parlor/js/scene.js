// Take me back: one question, then a scene that is already playing. The scene uses the same Stop, band buttons and keys as everything else on the Sing screen.
import { interpret, remix, reading, opening, realOne, MOODS, LIGHTS, EXAMPLES } from './memory.js'
import { Look } from './look.js'
import { listenForHum } from './hum.js'
import { SONGS } from './lessons.js'
import { PARTS } from './parts.js'
import { percent, titleOf } from './song.js'
import { hands, pack, unpack, add, findKept } from './kept.js'
import { INSTRUMENTS } from '../../js/catalog.js'

export const QUESTION = "What's a song that takes you back to a time you loved?"
const ASKING = {
  sky: ['#1a0a1c', '#4a1424', '#12060c'],
  lights: ['#ffcf7a', '#ff9d7a', '#ffe9c4'],
  parts: ['stars', 'dust'],
  energy: 0.2,
}
const NAMES = {
  keys: 'Piano',
  drums: 'Beat',
  bass: 'Bass',
  strings: 'Strings',
  voices: 'Choir',
  flute: 'Flute',
  horns: 'Horns',
  bells: 'Bells',
  guitar: 'Guitar',
}
export function makeScenes({
  $,
  el,
  guard,
  room,
  s,
  speech,
  store,
  line,
  draw,
  start,
  home,
  listen,
  quiet,
}) {
  const paint = new Look($('s-look')),
    x = {
      on: null,
      asking: false,
      now: {},
      plan: null,
      changing: false,
      took: null,
      hum: null,
      busy: false,
      beside: null,
      kept: null,
    }
  // The question
  function ask(text = '') {
    home()
    x.asking = true
    paint.set(ASKING)
    line('Tell me, and I will take you there.')
    draw()
    $('a-text').value = text
    if (matchMedia('(hover: hover)').matches) $('a-text').focus()
  }
  function clear() {
    // The scene's own players leave with it, so "Play your own" starts clean. Loops someone recorded over it stay.
    const only =
      x.on &&
      x.plan &&
      !x.busy &&
      !room.lesson &&
      room.arr.made &&
      room.arr.title === x.on.title &&
      room.arr.tracks.every((t) => t.id.startsWith('made-') || PARTS[t.id])
    x.hum?.stop()
    x.on = x.beside = x.plan = x.kept = room.scene = null
    x.asking = x.changing = false
    x.now = {}
    paint.set(null)
    if (only) {
      if (room.playing) room.stop()
      room.empty()
    }
  }
  // When something else takes the stage, another song or a new piece, the scene is over.
  // A loop recorded over it in the Studio makes it theirs, and it is still the scene as long as its own music is in there.
  const music = () =>
    room.arr.made ? room.arr.title === x.on.title : room.arr.tracks.some((t) => t.id.startsWith('made-'))
  const left = () => {
    if (!x.on || x.busy) return false
    const song = room.lesson?.song
    return song
      ? song.title !== x.on.guess?.have?.title && song.title !== x.beside?.title
      : !!x.plan && !music()
  }
  $('a-form').onsubmit = (e) => {
    e.preventDefault()
    $('a-text').blur()
    guard(() => enter($('a-text').value))()
  }
  $('a-more').append(
    ...EXAMPLES.map((t) =>
      el('button', { type: 'button', textContent: t, onclick: guard(() => enter(t)) }),
    ),
  )
  $('a-say').onclick = guard(async () => {
    if (speech.on) return speech.stop()
    if (speech.kind === 'none') {
      line('This browser cannot listen, but you can type it here.')
      return $('a-text').focus()
    }
    await listen()
  })
  $('a-hum').onclick = guard(async () => {
    if (x.hum) return x.hum.stop()
    if (speech.on) speech.stop()
    quiet()
    if (!store.get('humOk', false) && !(await consent())) return
    await room.wake()
    line('Hum the tune. Tap Done when you have finished.')
    $('a-hum').textContent = 'Done'
    $('a-hum').classList.add('live')
    try {
      x.hum = await listenForHum(room.engine, { level: (v) => $('a-hum').style.setProperty('--in', v) })
      const r = await x.hum.done
      x.hum = null
      if (!x.asking) return
      if (!r.song)
        return line(
          r.heard < 5
            ? 'I did not catch enough of the tune. Hum a little more, or tell me a word or two.'
            : `That is not close to one of the ${SONGS.length} songs I know by ear. Tell me a word or two about it.`,
        )
      await enter(r.song.title.split(' (')[0], { hummed: r })
    } finally {
      x.hum = null
      $('a-hum').textContent = 'Hum it'
      $('a-hum').classList.remove('live')
    }
  })
  const consent = () =>
    new Promise((ok) => {
      const d = $('ask-mic'),
        end = (v) => {
          if (v) store.set('humOk', true)
          d.close()
          ok(v)
        }
      d.replaceChildren(
        el('h3', { textContent: 'Hum a tune' }),
        el('p', {
          textContent:
            'I will turn on the microphone for a few seconds and look for the notes. The sound stays in this page. It is not saved or sent anywhere.',
        }),
        el(
          'div',
          { className: 'row' },
          el('button', {
            className: 'on',
            textContent: 'Turn on the microphone',
            onclick: () => end(true),
          }),
          el('button', { textContent: 'Not now', onclick: () => end(false) }),
        ),
      )
      d.oncancel = () => ok(false)
      d.showModal()
    })

  // How a scene first was: with the mood they named, if they named one.
  const began = (m) => (m.mood ? { mood: m.mood } : {})
  // From an answer to a scene that can be heard. Nothing here waits for a network or a model.
  async function enter(text, { hummed = null } = {}) {
    text = String(text ?? '').trim()
    if (!text) {
      line('A title, an artist, a place or a year. Anything helps.')
      return null
    }
    const t0 = performance.now(),
      m = interpret(text)
    if (hummed) {
      m.guess = { ...m.guess, sure: hummed.sure }
      m.said = []
      m.text = ''
      m.line =
        hummed.sure > 0.9 ? `That sounds like ${m.guess.title}. Here we go.` : `Is it ${m.guess.title}?`
    }
    x.busy = true
    try {
      if (room.lesson) {
        if (room.playing) room.stop()
        room.closeLesson()
      }
      clear()
      x.on = m
      x.now = began(m)
      room.scene = m
      s.meet = s.big = s.reads = s.done = false
      s.shown = ''
      if (m.guess?.have && m.guess.sure > 0.9) {
        s.own = false
        paint.set(m.look)
        await start(m.guess.have)
        line(m.line)
      } else {
        s.own = true
        await staged(true)
        line(m.line)
      }
    } finally {
      x.busy = false
    }
    x.took = performance.now() - t0
    draw()
    return m
  }
  // Puts the scene on: the first version, or what it has been changed into. Players the person sent out stay out, and so do their levels, key and speed.
  async function staged(fresh = false, hold = false, left = null) {
    const next = remix(x.on, x.now),
      was = x.plan,
      opts = { hold }
    if (left) {
      x.plan = { ...next.music }
      Object.assign(opts, left)
      next.music.bpm = Math.min(180, left.bpm)
    } else if (!fresh && was && room.arr.made) {
      const now = room.arr
      Object.assign(opts, hands(was, now))
      next.music.bpm = Math.max(50, Math.min(180, Math.round((next.music.bpm * now.bpm) / was.bpm)))
      x.plan = { ...next.music, bpm: Math.round((next.music.bpm * was.bpm) / now.bpm) }
    } else x.plan = next.music
    paint.set(next.look)
    const outer = x.busy
    x.busy = true
    try {
      await room.stage(next.music, opts)
    } finally {
      x.busy = outer
    }
    s.shown = ''
    draw()
  }
  async function change(what, hold) {
    if (!x.on || !x.plan) throw Error('Tell me a memory first.')
    const only = Object.keys(what).join() === 'light'
    Object.assign(x.now, what)
    if (only) {
      paint.set(remix(x.on, x.now).look)
      draw()
    } else await staged(false, hold)
  }
  async function original(hold) {
    if (!x.on || !x.plan) throw Error('Tell me a memory first.')
    x.now = began(x.on)
    await staged(true, hold)
    line('Back to the way it first was.')
  }
  // Told more, the reading is made again from everything they have said.
  async function more(text) {
    const t = String(text).trim()
    if (!t || !x.on) return
    const now = { ...x.now },
      m = await enter(`${x.on.text}. ${t}`)
    if (m && now.light && room.arr.made) {
      x.now.light = now.light
      paint.set(remix(m, x.now).look)
    }
    if (m) line(`I added that. ${reading(m).imagined}`)
  }

  // Memories they keep, in this browser. Keeping one again after a change replaces it.
  const all = () => store.get('kept', []),
    print = () => JSON.stringify([x.now, x.plan && room.arr.made ? hands(x.plan, room.arr) : null])
  function keep() {
    if (!x.on) throw Error('Tell me a memory first, under Take me back. Then I can keep it.')
    if (x.plan && !room.arr.made)
      throw Error(
        'You have recorded over this scene, so it is a loop of your own now. Save it in the Studio, under Loops.',
      )
    const r = pack({ scene: x.on, now: x.now, plan: x.plan, arr: room.arr })
    if (x.kept) r.id = x.kept.id
    if (!store.set('kept', add(all(), r)))
      throw Error('This browser would not keep it. It may be a private window.')
    x.kept = { id: r.id, as: print() }
    s.shown = ''
    draw()
    return 'Kept, in this browser. It is under Take me back, in My memories.'
  }
  async function reopen(r) {
    const u = unpack(r)
    if (!u?.left) {
      const m = await enter(r.text)
      if (m) x.kept = { id: r.id, as: print() }
      draw()
      return m
    }
    x.busy = true
    try {
      if (room.lesson) {
        if (room.playing) room.stop()
        room.closeLesson()
      }
      clear()
      x.on = room.scene = u.scene
      x.now = u.now
      s.meet = s.big = s.reads = s.done = false
      s.own = true
      s.shown = ''
      await staged(true, false, u.left)
      x.kept = { id: r.id, as: print() }
      line(`Welcome back. ${u.scene.title}, the way you left it.`)
    } finally {
      x.busy = false
    }
    draw()
    return u.scene
  }
  function memories() {
    const d = $('shelf'),
      list = all(),
      close = el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() })
    d.replaceChildren(
      el('h3', { textContent: 'My memories' }),
      el('p', {
        textContent: list.length
          ? 'Kept in this browser, and nowhere else.'
          : 'Nothing kept yet. Open a scene and tap Keep it.',
      }),
      ...list.map((r) => {
        const dot = el('i', { className: 'dot' })
        dot.style.setProperty('--dot', unpack(r)?.scene.look.lights[0] ?? '#ffcf7a')
        return el(
          'div',
          { className: 'saved kept' },
          dot,
          el(
            'span',
            {},
            r.title,
            el('small', {
              textContent: r.text || new Date(r.at).toLocaleDateString([], { dateStyle: 'medium' }),
            }),
          ),
          el('button', {
            type: 'button',
            textContent: 'Open',
            ariaLabel: `Open ${r.title}`,
            onclick: guard(() => {
              d.close()
              return reopen(r)
            }),
          }),
          el('button', {
            type: 'button',
            textContent: 'Remove',
            ariaLabel: `Remove ${r.title}`,
            onclick: (e) => {
              if (e.target.textContent === 'Remove') {
                e.target.textContent = 'Sure?'
                return
              }
              store.set(
                'kept',
                all().filter((q) => q.id !== r.id),
              )
              if (x.kept?.id === r.id) x.kept = null
              memories()
              draw()
            },
          }),
        )
      }),
      el('div', { className: 'row' }, close),
    )
    if (!d.open) d.showModal()
  }
  $('s-keep').onclick = guard(() => line(keep()))
  $('a-kept').onclick = guard(memories)
  room.keepScene = keep
  room.openMemory = async (name) => {
    const list = all()
    if (!list.length) throw Error('You have not kept a memory yet. Open a scene and tap Keep it.')
    const r = String(name ?? '').trim() ? findKept(list, name) : null
    if (r) {
      await reopen(r)
      return { did: `Memory: ${r.title}`, say: `Welcome back. ${r.title}, the way you left it.` }
    }
    memories()
    return {
      did: 'My memories',
      say: String(name ?? '').trim()
        ? 'I do not see that one. Here are the ones you kept.'
        : `You have kept ${list.length === 1 ? 'one' : list.length}. Pick one.`,
    }
  }

  // The panel that changes a scene
  const chip = (text, f) => el('button', { type: 'button', textContent: text, onclick: guard(f) }),
    moods = Object.entries(MOODS).map(([k, t]) => {
      const b = chip(t, () => change({ mood: x.now.mood === k ? null : k }))
      b.dataset.k = k
      return b
    }),
    lights = Object.keys(LIGHTS).map((k) => {
      const b = chip(k[0].toUpperCase() + k.slice(1), () =>
        change({ light: x.now.light === k ? null : k }),
      )
      b.dataset.k = k
      b.style.setProperty('--dot', LIGHTS[k][0])
      return b
    })
  $('c-moods').append(...moods)
  $('c-lights').append(...lights)
  $('c-first').onclick = guard(original)
  const energy = $('c-energy')
  energy.oninput = () => energy.style.setProperty('--v', `${energy.value}%`)
  energy.onchange = guard(() => change({ energy: energy.value / 100 }))
  $('c-more').onsubmit = (e) => {
    e.preventDefault()
    const t = $('c-detail').value
    $('c-detail').value = ''
    $('c-detail').blur()
    guard(() => more(t))()
  }
  $('s-change').onclick = () => {
    x.changing = !x.changing
    draw()
  }
  const rows = new Map()
  function players() {
    const now = room.arr,
      ids = [...new Set([...now.tracks.map((t) => t.id), ...Object.keys(x.plan?.band ?? {})])]
    for (const [id, r] of rows)
      if (!ids.includes(id)) {
        r.box.remove()
        rows.delete(id)
      }
    for (const id of ids) {
      const t = now.tracks.find((q) => q.id === id)
      let r = rows.get(id)
      if (!r) {
        const name = el('span'),
          input = el('input', { type: 'range', min: 0, max: 150, step: 5 }),
          out = el('b')
        input.onchange = guard(() => {
          room.setLevel(id, +input.value)
          draw()
        })
        input.oninput = () => {
          input.style.setProperty('--v', `${input.value / 1.5}%`)
          out.textContent = `${input.value}%`
        }
        r = { box: el('label', {}, name, input, out), name, input, out }
        rows.set(id, r)
        $('c-players').append(r.box)
      }
      const v = t ? percent(now, t) : 0,
        name = id.startsWith('made-')
          ? `${titleOf(t)}, ${INSTRUMENTS[t.instrument].name.toLowerCase()}`
          : (NAMES[id] ?? PARTS[id]?.name ?? titleOf(t))
      r.name.textContent = name
      r.input.setAttribute('aria-label', name)
      r.input.value = v
      r.input.style.setProperty('--v', `${v / 1.5}%`)
      r.out.textContent = v ? `${v}%` : 'Off'
    }
  }
  // Draws whatever of this the screen is showing.
  function show(view) {
    const scene = view === 'own' && !!x.on,
      live = view === 'ask' || ((scene || view === 'song') && !!paint.look)
    $('s-look').hidden = !live
    $('s-question').hidden = view !== 'ask'
    const whole = scene && !!room.arr.made
    $('s-change').hidden = !whole
    $('s-keep').hidden = !whole
    if (x.on) {
      const same = x.kept && x.kept.as === print()
      $('s-keep').textContent = same ? 'Kept' : 'Keep it'
      press($('s-keep'), !!same)
    }
    $('a-kept').hidden = view !== 'ask' || !all().length
    if (!whole) x.changing = false
    $('s-panel').hidden = !x.changing
    $('s-change').textContent = x.changing ? 'Done' : 'Change it'
    $('a-say').textContent = speech.on ? 'Listening' : 'Say it'
    if (x.changing) {
      for (const b of moods) press(b, x.now.mood === b.dataset.k)
      for (const b of lights) press(b, x.now.light === b.dataset.k)
      if (document.activeElement !== energy) {
        const v = Math.round((x.now.energy ?? remix(x.on, x.now).look.energy) * 100)
        energy.value = v
        energy.style.setProperty('--v', `${v}%`)
      }
      players()
    }
    return { live, scene, changing: x.changing }
  }
  const press = (b, on) => {
    b.classList.toggle('on', on)
    b.setAttribute('aria-pressed', on)
  }
  // The middle of the screen: what they said, what was imagined, and that it is an interpretation.
  function words(box) {
    const m = x.on,
      g = m.guess,
      r = reading(m),
      unsure = g?.title && g.sure <= 0.8,
      real = !unsure && navigator.onLine !== false && realOne(g),
      near = !unsure && m.near && SONGS.find((q) => q.title.startsWith(m.near)),
      changed = ['mood', 'light', 'energy', 'lead'].some(
        (k) => (x.now[k] ?? null) !== (began(m)[k] ?? null),
      ),
      key = `scene${m.text}${m.title}${g?.title}${g?.sure}${changed}`
    if (key === s.shown) return
    s.shown = key
    box.replaceChildren(
      el('p', {
        className: 'verse',
        textContent: changed
          ? 'Your version. The original is one tap away in Change it.'
          : 'My picture of it, not a record of what happened',
      }),
      el('p', { className: 'now-line', textContent: m.title }),
      el('p', { className: 'next-line', textContent: `${r.said} ${r.imagined}`.trim() }),
      ...(unsure
        ? [el('div', { className: 'pair' }, chip("Yes, that's it", yes), chip('No', no))]
        : near
          ? [
              el(
                'div',
                { className: 'pair' },
                chip(`Sing ${near.title.split(' (')[0]}`, () => {
                  line(`${near.title.split(' (')[0]}. I will play you in.`)
                  s.own = false
                  x.beside = near
                  return start(near)
                }),
              ),
            ]
          : []),
      ...(real
        ? [
            el(
              'div',
              { className: 'pair' },
              el('a', {
                href: real.url,
                target: '_blank',
                rel: 'noopener noreferrer',
                textContent: real.text,
                onclick: () => {
                  if (room.playing) room.stop()
                  draw()
                },
              }),
            ),
          ]
        : []),
    )
  }
  async function yes() {
    const g = x.on.guess
    if (g.have) {
      s.own = false
      return start(g.have)
    }
    g.sure = 0.98
    x.on.line = opening(x.on)
    line(x.on.line)
    s.shown = ''
    draw()
  }
  function no() {
    const t = x.on.text
    ask(t)
    line('Then tell me a little more. An artist, a line, a place or a year.')
  }

  // The same, asked for out loud or by another agent.
  // Asked for in words, or by another program: safe to repeat, and only a new memory starts the music. A change that comes after Stop stays quiet.
  room.sceneNow = () => ({ mood: x.now.mood ?? null, light: x.now.light ?? null })
  room.scenes = async ({ memory, mood, light, original: first }) => {
    if (!s.on) throw Error('Scenes are on the Sing screen, under Take me back.')
    if (memory) {
      const m = await enter(memory)
      return { did: `Scene: ${m.title}`, say: m.line }
    }
    if (x.on && x.plan && !room.arr.made && music())
      throw Error(
        'You have recorded over this scene, so it is yours now. Tell me the memory again to start it fresh.',
      )
    if (!x.on || !room.arr.made) throw Error('Tell me a memory first, and then I can change it.')
    const hold = !room.playing
    if (first) {
      await original(hold)
      return { did: 'The original scene', say: 'Back to the way it first was.' }
    }
    if (!mood && !light) throw Error('Tell me what to change: the mood or the lights.')
    if (mood && !MOODS[mood])
      throw Error(`I can make it ${Object.values(MOODS).join(', ').toLowerCase()}.`)
    if (light && !LIGHTS[light]) throw Error(`I can make the lights ${Object.keys(LIGHTS).join(', ')}.`)
    if ((!mood || x.now.mood === mood) && (!light || x.now.light === light))
      return { did: 'Already so', say: 'It is already like that.' }
    await change({ ...(mood ? { mood } : {}), ...(light ? { light } : {}) }, hold)
    return {
      did: [mood && MOODS[mood], light && `Lights ${light}`].filter(Boolean).join(', '),
      say: `${mood ? `${MOODS[mood]} it is.` : `The lights are ${light}.`}`,
    }
  }
  return {
    x,
    paint,
    left,
    ask,
    enter,
    keep,
    memories,
    reopen,
    change,
    original,
    more,
    clear,
    show,
    words,
    frame: (now, beat) => {
      if (!$('s-look').hidden) paint.draw(now, beat)
    },
    get asking() {
      return x.asking
    },
    get scene() {
      return x.on
    },
    get open() {
      return x.on && x.plan && !room.lesson && music() ? x.on : null
    },
  }
}
