// The Sing screen: what opens first, on a phone or a computer. Pick a song, and the band plays while the words light up.
// Every button here does something Kai can also be asked for, so the app is whole even where a browser cannot listen.
import { NAME, FULL, called } from './mate.js'
import { Orb } from './orb.js'
import { Keyboard } from './keyboard.js'
import { PARTS } from './parts.js'
import {
  CAROLS,
  OTHERS,
  carolTime,
  after as comesAfter,
  INTRO,
  lines,
  melody,
  program,
} from './lessons.js'
import { LINEUP } from './room.js'
import { Sheet, printSheet } from './sheet.js'
import { makeScenes } from './scene.js'
import { openGiftMaker } from './giftmaker.js'
import { makeTakes } from './take.js'
import { makeKey } from './mykey.js'
import { makeChords } from './chords.js'
import { makeBirthday, SONG as BIRTHDAY } from './birthday.js'
import { makeFilm } from './film.js'
import { ANIMALS } from './animals.js'
import { INSTRUMENTS } from '../../js/catalog.js'

const MEET = 'Before we sing, here is who I am.'
export const HELLO = `Hi, I'm ${FULL}, but you can call me ${NAME}. Pick a song, or tap me and tell me what we're singing.`
const WIDE = 1100,
  KEY = 44
const BUTTONS = [
  ['keys', 'Piano'],
  ['drums', 'Beat'],
  ['bass', 'Bass'],
  ['strings', 'Strings'],
  ['voices', 'Choir'],
  ['flute', 'Flute'],
  ['horns', 'Horns'],
  ['bells', 'Bells'],
  ['everyone', 'Everyone'],
]
const SOUNDS = [
    'concert_grand',
    'electric_piano',
    'organ',
    'flute',
    'clarinet',
    'trumpet',
    'horns',
    'strings',
    'choir',
    'nylon_guitar',
  ],
  WHITE = [0, 2, 4, 5, 7, 9, 11]
const AFTER = [
  'That was a good one. Another?',
  'I liked that. What shall we sing next?',
  'Beautiful song. Again, or a new one?',
]
export const short = (s) => s.title.split(' (')[0]
const spoken = (key) => key?.replace(/([A-G])b\b/, '$1 flat').replace(/([A-G])#/, '$1 sharp')

export function makeSing({
  $,
  el,
  icon,
  guard,
  room,
  engine,
  speech,
  mate,
  ui,
  aloud,
  writes,
  down,
  up,
  listen,
  askLive,
  live,
  story,
  guide,
  store,
  crossed = () => {},
}) {
  const orb = new Orb($('s-orb')),
    board = new Keyboard($('s-keys'), { down, up }),
    lit = new Map(),
    glow = new Set()
  const s = {
    on: false,
    own: false,
    meet: false,
    big: false,
    reads: false,
    done: false,
    shown: '',
    rows: null,
    rowsFor: '',
    sung: 0,
    lock: null,
  }
  const going = () => !!(room.arr.vamp || room.arr.jam) // chords going round under the player: named by them, or from the jam book
  const song = () => room.lesson?.song ?? null,
    view = () => (song() ? 'song' : scenes.asking ? 'ask' : s.own ? 'own' : s.meet ? 'meet' : 'home')

  // The songs
  const card = (name, sign, small, go) =>
    el(
      'button',
      { className: 'card-song', onclick: guard(go) },
      icon(sign),
      el('span', {}, name, small ? el('small', { textContent: small }) : null),
    )
  const cards = (name, list) => [
    el('h3', { textContent: name }),
    ...list.map((x) =>
      card(short(x), x.icon, null, () => {
        if (x.title === BIRTHDAY) return birthday.open()
        scenes.clear()
        return start(x)
      }),
    ),
  ]
  // Carols come first in their season and last outside it, always under their own name. The two cards that are not songs follow the first group, where a phone still shows them.
  let season = null
  function list() {
    const now = carolTime()
    if (now === season) return
    season = now
    const carols = cards('Carols', CAROLS),
      groups = [
        cards(
          'Old favorites',
          OTHERS.filter((x) => !x.show),
        ),
        cards(
          'Broadway',
          OTHERS.filter((x) => x.show),
        ),
      ],
      [first, ...rest] = now ? [carols, ...groups] : [...groups, carols]
    $('s-list').replaceChildren(
      ...first,
      card('Pick one for me', 'you', null, pickOne),
      card('Play your own', 'keys', `${NAME} follows you`, own),
      card('Find my key', 'voices', 'Sing two notes', () => myKey.open()),
      card('Name the chords', 'guitar', 'And get a band', () => named.open()),
      ...rest.flat(),
    )
  }
  const coming = (x) =>
    `${short(x)}${x.title === BIRTHDAY && room.dear ? `, for ${room.dear}` : ''}${room.tuned(x).shift ? ', in your key' : ''}. I will play you in.`
  async function start(x) {
    s.own = s.meet = false
    s.done = false
    room.lineup = LINEUP
    line(coming(x))
    await room.sing(x)
  }
  async function pickOne() {
    scenes.clear()
    const x = room.choose()
    await start(x)
    line(`How about ${short(x)}? I will play you in.`)
  }
  // Three things to tap, under what she just said. They ask for it in words, so what is offered is what she can do.
  function offer(list) {
    const box = $('s-offers')
    box.replaceChildren(
      ...list.slice(0, 4).map(([label, ask]) =>
        el('button', {
          type: 'button',
          textContent: label,
          onclick: guard(() => {
            offer([])
            return mate.send(ask)
          }),
        }),
      ),
    )
    box.hidden = !list.length
    s.offers = list.length
    for (const [k, on] of [
      ['offering', s.offers > 0],
      ['many', s.offers > 3],
    ])
      $('sing').classList.toggle(k, on)
  }
  // The whole program, or any part of it, one song after another.
  async function startRow(list) {
    scenes.clear()
    s.own = s.meet = s.done = false
    room.lineup = LINEUP
    const songs = await room.row(list)
    line(
      songs.length > 1
        ? `${short(songs[0])}, and ${songs.length - 1} more after it. I will play you in.`
        : `${short(songs[0])}. I will play you in.`,
    )
  }
  $('s-all').onclick = guard(() => startRow(['every song']))
  $('s-next').onclick = guard(async () => {
    const x = room.queue[0]
    await room.skip()
    if (x) line(`${short(x)} is next.`)
  })
  async function own() {
    scenes.clear()
    if (room.playing) room.stop()
    room.closeLesson()
    if (room.arr.bpm < 84) room.setTempo(96)
    s.own = true
    s.meet = false
    draw()
    await room.startJam()
    line('Play anything on the keys. I am listening for you.')
    draw()
  }
  function home() {
    scenes.clear()
    if (room.playing) room.stop()
    room.closeLesson()
    if (s.own && room.band.length && !room.layers.length) room.empty() // the band goes home, recorded loops stay
    s.own = s.meet = s.big = s.reads = s.done = false
    line(HELLO)
    draw()
  }
  $('s-back').onclick = $('s-pick').onclick = guard(home)

  // Who she is, and her own telling of it when a recording is packed with the page.
  function meet() {
    s.meet = true
    line(MEET)
    draw()
    story.has().then((ok) => {
      $('s-story').hidden = !ok
    })
  }
  const tale = { src: null, sound: null, busy: false }
  function hush() {
    const x = tale.src
    tale.src = null
    if (x) {
      x.onended = null
      x.stop()
      x.disconnect()
    }
    $('s-story').textContent = 'Hear her story'
  }
  $('s-who').onclick = guard(meet)
  $('s-story').onclick = guard(async () => {
    if (tale.src) return hush()
    if (tale.busy) return
    tale.busy = true
    try {
      if (talk.state !== 'off') live.close()
      if (speech.on) speech.stop()
      await room.wake()
      tale.sound ??= await engine.ctx.decodeAudioData(await story.load())
      if (view() !== 'meet' || !s.on) return
      const x = engine.ctx.createBufferSource(),
        g = engine.ctx.createGain()
      g.gain.value = 0.9
      x.buffer = tale.sound
      x.connect(g).connect(engine.gate)
      x.onended = hush
      tale.src = x
      x.start()
      $('s-story').textContent = 'Stop'
    } finally {
      tale.busy = false
    }
  })
  // The guide is a page of its own beside this one. The part of the address after # is the way in, so it goes along.
  $('s-how').onclick = () => {
    location.href = guide + location.hash
  }

  // The controls
  $('s-play').onclick = guard(async () => {
    s.done = false
    if (room.playing) {
      live?.cut?.()
      room.stop()
      engine.panic()
      return draw()
    } // a held or stuck key stops too
    if (view() !== 'own' || scenes.scene || going())
      return room.lesson && !room.arr.chart ? room.lessonBand() : room.toggle()
    if (room.playing) {
      room.stop()
      draw()
    } else await own()
  })
  const turn = (f) =>
    guard(async () => {
      const r = await f()
      if (r) line(`${r}.`)
      draw()
    })
  $('s-slower').onclick = turn(() => {
    room.setTempo(room.arr.bpm * 0.92)
    return 'A little slower'
  })
  $('s-faster').onclick = turn(() => {
    room.setTempo(room.arr.bpm * 1.08)
    return 'A little faster'
  })
  $('s-lower').onclick = turn(() => spoken(room.transpose(-1)))
  $('s-higher').onclick = turn(() => spoken(room.transpose(1)))
  // The note to come in on, and a button for each verse. The one that is lit starts that verse again.
  $('s-note').onclick = turn(async () => {
    const x = await room.firstNote()
    return `${room.playing ? 'Your next note' : 'Your first note'} is ${x.name}, on "${x.words}"`
  })
  const verses = { box: $('s-verses'), of: null, list: [] },
    toVerse = (to) =>
      turn(async () => {
        s.done = false
        return room.verse(to)
      })
  function drawVerses(x) {
    const n = x.verses.length
    if (verses.of !== x.title) {
      verses.of = x.title
      verses.list =
        n < 2
          ? [el('button', { textContent: 'From the top', onclick: toVerse('1') })]
          : x.verses.map((_, i) =>
              el('button', {
                textContent: `${i + 1}`,
                onclick: guard(() => toVerse(verses.at === i ? 'again' : `${i + 1}`)()),
              }),
            )
      verses.box.replaceChildren(
        ...(n < 2 ? [] : [el('span', { textContent: 'Verse' })]),
        ...verses.list,
      )
    }
    const at = n > 1 && room.arr.chart ? (room.place()?.pass ?? room.left) % n : -1
    if (at === verses.at && verses.drawn === x.title) return
    verses.at = at
    verses.drawn = x.title
    if (n > 1)
      verses.list.forEach((b, i) => {
        b.classList.toggle('on', i === at)
        b.setAttribute('aria-label', i === at ? `Verse ${i + 1} again` : `Verse ${i + 1}`)
      })
  }
  const has = (id) => room.band.some((t) => t.id === id),
    crew = BUTTONS.map(([id]) => id).filter((id) => id in PARTS),
    all = () => crew.every(has) // the parts this screen has a button for
  const tiles = BUTTONS.map(([id, name]) => {
    const b = el(
      'button',
      {
        className: 'part',
        onclick: guard(async () => {
          if (id !== 'everyone') room.part(id, has(id) ? 'off' : 'on')
          else if (all()) for (const p of ['flute', 'horns', 'bells']) room.part(p, 'off')
          else for (const p of crew) if (!has(p)) room.part(p, 'on')
          if (!room.playing && view() === 'own') await room.play()
          draw()
        }),
      },
      icon(id),
      name,
    )
    b.style.setProperty('--c', PARTS[id]?.color ?? '#ffc27a')
    b.dataset.part = id
    return b
  })
  $('s-parts').append(...tiles)
  const pick = $('s-sound')
  pick.append(
    ...SOUNDS.map((id) => el('option', { value: id, textContent: INSTRUMENTS[id].name })),
    el(
      'optgroup',
      { label: 'Animals' },
      ...ANIMALS.map((id) => el('option', { value: id, textContent: INSTRUMENTS[id].name })),
    ),
  )
  pick.onchange = guard(() => room.setInstrument(pick.value))
  // How loud the music is, and how loud Kai is where a page may set that. An iPhone leaves it to the buttons on its side, so there the music makes room for her.
  const levels = { music: store.get('music', 80), kai: store.get('kai', 100) },
    faders = { music: [$('s-music'), $('t-music')], kai: [$('s-voice'), $('t-voice')] }
  for (const f of faders.kai) f.parentElement.hidden = !live?.canSetVolume
  $('t-levels').hidden = !live
  const talk = { state: 'off', said: '', missed: -1e9, still: false },
    voice = () => {
      if (live?.canSetVolume) live.volume = talk.still ? 0 : levels.kai / 100
    }
  function level(what, v) {
    levels[what] = Math.min(100, Math.max(0, Math.round(v)))
    store.set(what, levels[what])
    for (const f of faders[what]) {
      f.value = levels[what]
      f.style.setProperty('--v', `${levels[what]}%`)
    }
    if (what === 'kai') voice()
    else if (s.on || live) engine.setMusic(levels.music)
  }
  for (const [what, list] of Object.entries(faders)) {
    for (const f of list) {
      f.oninput = () => level(what, +f.value)
      f.onpointerup = () => f.blur()
    }
    level(what, levels[what])
  }
  // The same, asked for out loud.
  room.musicLevel = () => levels.music
  room.level = (what, up, exact) => {
    if (!s.on && !live) return null
    if (Number.isFinite(exact) && what === 'music') {
      level('music', exact)
      return `The music is at ${levels.music} percent`
    }
    if (what === 'kai') {
      const was = levels.music
      if (live?.canSetVolume && (!up || levels.kai < 100)) level('kai', levels.kai + (up ? 25 : -25))
      if (!up)
        return live?.canSetVolume
          ? 'I will keep my voice down'
          : 'The buttons on the side of the phone turn me down'
      level('music', was - 25)
      return 'The music is down, so you can hear me'
    }
    const at = levels.music
    if (at === (up ? 100 : 0))
      return up
        ? 'That is as loud as the music goes. Your own volume buttons do the rest'
        : 'The music is all the way down'
    level('music', at + (up ? 20 : -20))
    return up ? 'The music is up a little' : 'The music is down a little'
  }
  $('s-big').onclick = () => big(!s.big)
  function big(on) {
    s.big = on && !!song()
    if (s.big) s.reads = false
    s.shown = ''
    draw()
  }
  // The sheet takes the place of the words and the band buttons. Play, the key, the speed and the volume stay.
  const sheet = new Sheet($('s-page')),
    reading = () => s.reads && !s.done && !!song(),
    where = () => {
      const p = room.place()
      return p ? Math.min(p.pass, room.arr.passes - 1) % song().verses.length : 0
    },
    moved = () => (room.arr.chart ? (room.arr.shift ?? 0) : room.lesson.shift)
  function notes(on) {
    s.reads = on && !!song()
    if (s.reads) {
      s.big = s.done = false
    }
    s.shown = ''
    draw()
  }
  $('s-sheet').onclick = () => notes(!s.reads)
  $('s-print').onclick = guard(() => {
    const v = where()
    if (room.playing) room.stop()
    printSheet(song(), v, moved())
  })

  // Talking
  // A live Kai, when this copy of the page has one, talks and listens until she is tapped again. Without one, or without the internet, one tap hears one request.
  const hearing = () => speech.on || talk.state !== 'off'
  live?.addEventListener('state', ({ detail }) => {
    if (detail.state === 'talking') talk.said = ''
    talk.state = detail.state
    if (!s.on) return
    engine.duck(detail.state === 'talking', 0.18)
    draw()
  })
  // While the band plays, the open microphone hears her singing. Only words meant for Kai are shown.
  live?.addEventListener('heard', ({ detail }) => {
    if (s.on && detail.text && (!room.playing || called(detail.text))) line(detail.text, true)
  })
  live?.addEventListener('said', ({ detail }) => {
    talk.said += detail.text ?? ''
    if (s.on && talk.said.trim()) line(talk.said.trim())
  })
  live?.addEventListener('problem', ({ detail }) => {
    if (s.on) line(detail.text)
  })
  $('s-kai').onclick = guard(async () => {
    hush()
    if (speech.talking) return speech.quiet()
    if (live && talk.state !== 'off') return live.close()
    if (live && navigator.onLine !== false && !speech.on && performance.now() - talk.missed > 120000) {
      return askLive(async () => {
        try {
          await live.open()
        } catch (e) {
          if (e.name === 'NotAllowedError') return
          talk.missed = performance.now()
          line(e.say ?? 'I could not connect. Tap me once more, and I will listen another way.')
        }
      })
    }
    if (speech.on) return speech.stop()
    if (speech.kind === 'none') {
      $('s-ask').hidden = false
      $('s-type').focus()
      return line('This browser cannot listen, but you can type to me, and every button works.')
    }
    await listen()
  })
  $('s-ask').onsubmit = (e) => {
    e.preventDefault()
    const t = $('s-type').value.trim()
    if (!t) return
    $('s-type').value = ''
    $('s-type').blur()
    mate.send(t)
  }
  speech.addEventListener('state', () => {
    if (!s.on) return
    engine.duck(speech.on)
    if (speech.on) line(writes ? `I am listening. ${writes}` : 'I am listening.')
    draw()
  })
  speech.addEventListener('talking', () => {
    if (s.on) draw()
  })
  speech.addEventListener('partial', ({ detail }) => {
    if (s.on && detail) line(detail, true)
  })
  function line(text, hearing = false) {
    offer([])
    $('s-say').textContent = text
    $('s-say').classList.toggle('hearing', hearing)
  }

  // Take me back: one question, then a scene.
  const scenes = makeScenes({
    $,
    el,
    guard,
    room,
    s,
    speech,
    store,
    line: (t, h) => {
      line(t, h)
      if (s.aloud && t && !h) aloud(t)
    },
    draw: () => draw(),
    start,
    home,
    listen,
    quiet: () => {
      hush()
      speech.quiet()
      if (talk.state !== 'off') live.close()
    },
  })
  // Sing it and keep it. Recording always starts from the top of the song.
  const takes = makeTakes({
    $,
    el,
    guard,
    room,
    engine,
    line,
    draw: () => draw(),
    song,
    quiet: () => {
      hush()
      if (speech.on) speech.stop()
      speech.quiet()
      if (talk.state !== 'off') live.close()
    },
    again: async (x) => {
      s.done = false
      s.shown = ''
      if (room.playing) room.stop()
      await room.sing(x)
    },
  })
  const myKey = makeKey({
    $,
    el,
    guard,
    room,
    songs: program,
    line,
    draw: () => draw(),
    quiet: () => {
      hush()
      if (speech.on) speech.stop()
      speech.quiet()
      if (talk.state !== 'off') live.close()
    },
  })
  room.findKey = () => myKey.open()
  const named = makeChords({ $, el, guard, room, ask: (t) => mate.send(t) })
  $('s-chords').onclick = guard(() => named.open())
  const birthday = makeBirthday({
    $,
    el,
    guard,
    room,
    done: (who) => {
      s.own = s.meet = s.done = false
      line(who ? `Happy birthday, ${who}.` : 'Happy birthday.')
      draw()
    },
  })
  $('s-dear').onclick = guard(() => birthday.open())
  const film = makeFilm({
    $,
    el,
    guard,
    room,
    engine,
    line,
    draw: () => draw(),
    quiet: () => {
      hush()
      if (speech.on) speech.stop()
      speech.quiet()
      if (talk.state !== 'off') live.close()
    },
    scenes,
    review: takes.review,
  })
  $('s-back-to').onclick = $('m-back-to').onclick = guard(() => scenes.ask())
  $('s-gift').onclick = guard(() => {
    home()
    return openGiftMaker(room, { guard, store })
  })
  // What was heard goes to the question while it is being asked, unless it is a way out.
  function heard(text) {
    if (!s.on || view() !== 'ask' || !text) return false
    if (/^\W*(stop|cancel|never ?mind|go back|home|back to the songs)\W*$/i.test(text)) home()
    else
      guard(async () => {
        s.aloud = true
        try {
          await scenes.enter(text)
        } finally {
          s.aloud = false
        }
      })()
    return true
  }

  // A phone should play with its ringer switched off and stay awake during a song. Safari's own speech recognition works in this setting too, tried on a real iPhone. The live voice changes it for itself, and changes it back.
  function phone() {
    try {
      if (navigator.audioSession && talk.state === 'off') navigator.audioSession.type = 'playback'
    } catch {}
  }
  async function awake() {
    const want = s.on && room.playing && !document.hidden
    if (want === !!s.lock) return
    if (!want) {
      const l = s.lock
      s.lock = null
      return l.release?.().catch(() => {})
    }
    s.lock = {}
    try {
      const l = await navigator.wakeLock.request('screen')
      s.lock = l
      l.addEventListener('release', () => {
        if (s.lock === l) s.lock = null
      })
    } catch {
      s.lock = null
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) s.lock = null
    else awake()
  })

  room.addEventListener('sung', () => {
    s.done = true
    s.shown = ''
    line(AFTER[s.sung++ % AFTER.length])
    draw()
  })
  room.addEventListener('following', ({ detail: x }) => {
    s.done = false
    s.shown = ''
    line(coming(x))
  })
  room.addEventListener('words', ({ detail }) => {
    if (!s.on) show()
    big(detail)
  })
  room.addEventListener('sheet', ({ detail }) => {
    if (s.on) notes(detail)
  })
  for (const e of ['song', 'transport', 'lesson', 'jam', 'sound'])
    room.addEventListener(e, () => {
      if (room.playing) s.done = false
      if (s.on) draw()
    })

  // Which keys show: as many as fit with room for a fingertip, or the whole tune when she is learning it.
  function keys() {
    const l = room.lesson,
      w = $('s-keys').clientWidth,
      learning = l && !l.band && !room.arr.chart
    let lo = 60,
      hi
    if (learning) {
      const p = l.notes.map((n) => n.pitch)
      lo = Math.min(...p)
      hi = Math.max(...p)
      if (!WHITE.includes(lo % 12)) lo--
      if (!WHITE.includes(hi % 12)) hi++
      if (hi - lo < 12) hi = lo + 12
      if (!WHITE.includes(hi % 12)) hi++
    } else {
      const n = Math.max(7, Math.min(22, Math.floor(w / KEY)))
      if (n > 14) lo = 48
      hi = lo + 12 * Math.floor((n - 1) / 7) + WHITE[(n - 1) % 7]
    }
    if (board.lo !== lo || board.hi !== hi) board.span(lo, hi)
  }

  function draw() {
    if (!s.on) return
    if (scenes.left()) {
      const own = s.own
      scenes.clear()
      s.own = own
    }
    if ((room.jam.on || (going() && room.playing)) && !song()) s.own = true
    const v = view(),
      playing = room.playing,
      x = song(),
      look = scenes.show(v),
      key = room.arr.tracks.length ? spoken(room.arr.harmony.key?.name) : null
    $('sing').className =
      `v-${v}${guide ? ' guided' : ''}${s.big ? ' big' : ''}${reading() ? ' notes' : ''}${x && !room.lesson.band && !room.arr.chart ? ' learning' : ''}${hearing() ? ' hearing' : ''}${s.offers ? ' offering' : ''}${s.offers > 3 ? ' many' : ''}${look.live ? ' lit' : ''}${look.scene ? ' scene' : ''}${look.changing ? ' changing' : ''}`
    $('s-title').textContent = x
      ? short(x)
      : ({
          own: look.scene
            ? 'Your scene'
            : going()
              ? room.arr.title.replace(/^./, (c) => c.toUpperCase())
              : 'Play your own',
          ask: 'Take me back',
          meet: `Who is ${FULL}?`,
        }[v] ?? FULL)
    $('s-back').hidden = v === 'home'
    $('s-studio').hidden = v !== 'home' && !(scenes.scene && (v === 'own' || v === 'song'))
    $('s-who').hidden = v !== 'home'
    $('s-how').hidden = v !== 'home' || !guide
    $('s-big').hidden = v !== 'song' || reading()
    $('s-next').hidden = v !== 'song' || !room.queue.length
    if (room.queue.length) {
      const n = `Next: ${short(room.queue[0])}`
      $('s-next').title = n
      $('s-next').setAttribute('aria-label', n)
    }
    $('s-rec').hidden = v !== 'song' || !takes.can || (!!room.queue.length && !takes.on)
    takes.show()
    film.show(v === 'own' && !!scenes.scene && !!room.arr.made)
    $('s-big').textContent = s.big ? 'Buttons' : 'Big words'
    $('s-sheet').hidden = v !== 'song' || s.done
    $('s-sheet').textContent = reading() ? 'Words' : 'Sheet music'
    $('s-print').hidden = $('s-page').hidden = !reading()
    $('s-words').hidden = reading()
    if (v === 'home') list()
    $('s-home').hidden = v !== 'home'
    $('s-meet').hidden = v !== 'meet'
    $('s-song').hidden = v === 'home' || v === 'meet' || v === 'ask'
    $('s-doors').hidden = v !== 'home'
    if (v !== 'meet') hush()
    $('s-tap').textContent =
      talk.state !== 'off'
        ? ({ connecting: 'One moment', thinking: 'Thinking', talking: NAME }[talk.state] ?? 'Listening')
        : speech.talking
          ? NAME
          : speech.on
            ? 'Listening'
            : speech.kind === 'none'
              ? `Type to ${NAME}`
              : `Tap to talk to ${NAME}`
    if (v === 'home' || v === 'meet' || v === 'ask') return awake()
    $('s-play').textContent = playing ? 'Stop' : 'Play'
    $('s-play').classList.toggle('on', playing)
    $('s-play').setAttribute('aria-pressed', playing)
    $('s-key').textContent = [
      key ? `Key of ${key}` : null,
      `${Math.round(room.arr.bpm)} beats a minute`,
      room.queue.length ? `then ${short(room.queue[0])}` : null,
    ]
      .filter(Boolean)
      .join(', ')
    $('s-note').parentElement.hidden = !x
    if (x) drawVerses(x)
    $('s-dear').hidden = x?.title !== BIRTHDAY
    $('s-dear').textContent = room.dear ? 'New name' : 'Add a name'
    $('s-chords').parentElement.hidden = v !== 'own' || !!look.scene
    $('s-chords').textContent = room.arr.vamp ? 'Change the chords' : 'Name the chords'
    for (const b of tiles) {
      const on = b.dataset.part === 'everyone' ? all() : has(b.dataset.part)
      b.classList.toggle('in', on)
      b.setAttribute('aria-pressed', on)
    }
    if (![...pick.options].some((o) => o.value === room.instrument))
      pick.append(
        el('option', { value: room.instrument, textContent: INSTRUMENTS[room.instrument].name }),
      )
    pick.value = room.instrument
    awake()
  }

  // The words, a line at a time, with the one to sing now lit.
  function words(index) {
    const x = song(),
      box = $('s-words')
    if (!x && scenes.scene) return scenes.words(box)
    // Chords that were named: the one now, how far round it is, and the one that comes next.
    if (!x && room.arr.vamp) {
      const { harmony: h, bpb, bars } = room.arr,
        p = room.playing ? engine.scheduler.position() : null,
        bar = p ? Math.max(0, Math.floor(p.inLoop / bpb + 1e-6)) % bars : 0,
        at = h.chords[bar],
        then = [...h.chords.slice(bar + 1), ...h.chords].find((c) => c.name !== at?.name),
        k = `vamp${room.arr.title}${h.chords.map((c) => c.name)}${bar}${!!p}`
      if (k === s.shown || !at) return
      s.shown = k
      return box.replaceChildren(
        el('p', {
          className: 'verse',
          textContent: p ? `Bar ${bar + 1} of ${bars}` : 'Press Play to go round again',
        }),
        el('p', { className: 'now-line', textContent: spoken(at.name) }),
        el('p', {
          className: 'next-line',
          textContent: then ? `Next, ${spoken(then.name)}` : 'And round again',
        }),
      )
    }
    if (!x) {
      const h = room.arr.harmony,
        p = room.playing ? engine.scheduler.position() : null,
        at =
          p &&
          h.chords.find(
            (c) => c.root !== null && p.inLoop >= c.start - 0.01 && p.inLoop < c.start + c.dur,
          ),
        k = `own${at?.name}${h.key?.name}${room.playing}`
      if (k !== s.shown) {
        s.shown = k
        box.replaceChildren(
          el('p', {
            className: 'verse',
            textContent: h.key ? `You are in ${spoken(h.key.name)}` : 'Play your own',
          }),
          el('p', {
            className: 'now-line',
            textContent: at
              ? spoken(at.name)
              : room.playing
                ? 'Play anything.'
                : 'Press Play, then play anything.',
          }),
        )
      }
      return
    }
    if (s.done) {
      if (s.shown === 'done') return
      s.shown = 'done'
      const next = comesAfter(x.title)
      return box.replaceChildren(
        el('p', { className: 'verse', textContent: 'The end' }),
        el(
          'div',
          { className: 'again' },
          el('button', {
            textContent: 'Sing it again',
            onclick: guard(() => {
              s.done = false
              return room.lessonBand()
            }),
          }),
          el('button', {
            textContent: `Next: ${short(next)}`,
            onclick: guard(() => {
              s.done = false
              line(coming(next))
              return room.sing(next)
            }),
          }),
        ),
      )
    }
    const l = room.lesson,
      place = room.place(),
      verse = place ? Math.min(place.pass, room.arr.passes - 1) % x.verses.length : 0
    if (s.rowsFor !== x.title + (x.to ?? '') + verse) {
      s.rowsFor = x.title + (x.to ?? '') + verse
      s.rows = lines(x, verse)
      s.notes = melody(x, verse)
    }
    const b = place ? place.beat - INTRO * x.bpb : null,
      now = b === null ? index : s.notes.findLastIndex((n) => n.start <= b + 0.05),
      soon = b === null ? now : s.notes.findLastIndex((n) => n.start <= b + 0.6)
    drawVerses(x)
    if (reading()) return sheet.show(x, verse, moved(), now)
    const row = Math.max(
        0,
        s.rows.findLastIndex((r) => r[0].from <= Math.max(0, soon)),
      ),
      lead = b !== null && now < 0,
      after = room.queue[0],
      last = !!after && !!place && place.pass >= room.arr.passes - 1,
      k = `${s.rowsFor}|${last}|${row}|${now}|${lead}|${s.big}|${!!place}|${l.done}`
    if (k === s.shown) return
    s.shown = k
    const learned = l.done && !l.band && !room.arr.chart,
      much = room.arr.passes > 1 && x.verses.length > 1,
      head = learned
        ? 'You played the whole thing. Press Play for the band.'
        : lead
          ? place.pass
            ? `Verse ${place.pass + 1} is coming`
            : `${NAME} is playing you in`
          : much
            ? `Verse ${(place?.pass ?? 0) + 1} of ${x.verses.length}`
            : !place && !l.band && !room.arr.chart
              ? 'Press the glowing key, or press Play for the band'
              : x.by
    // A phone has no room for the title beside the buttons, so it goes with the verse.
    const named =
        last && !lead
          ? `Last verse. Next: ${short(after)}`
          : innerWidth >= 700 || lead || head[0] === 'P'
            ? head
            : `${short(x)}, ${head[0] === 'V' ? head.toLowerCase() : head}`,
      say = (r) => r.map((w) => w.text).join(' ')
    box.replaceChildren(
      el('p', { className: 'verse', textContent: named }),
      el(
        'p',
        { className: 'now-line' },
        ...s.rows[row].flatMap((w) => [
          el('span', {
            className: w.from <= now && now <= w.to ? 'now' : w.to < now ? 'past' : '',
            textContent: w.text,
          }),
          ' ',
        ]),
      ),
      ...s.rows
        .slice(row + 1, row + (s.big ? 4 : 2))
        .map((r) => el('p', { className: 'next-line', textContent: say(r) })),
    )
  }

  function frame(now, t) {
    orb.mood =
      ui.thinking || talk.state === 'thinking'
        ? 'think'
        : talk.state === 'talking' || speech.talking || tale.src
          ? 'speak'
          : hearing()
            ? 'listen'
            : now < ui.talkUntil || room.playing
              ? 'speak'
              : 'rest'
    orb.draw(now, engine.ctx ? engine.level('master') : 0)
    const at = room.playing ? engine.scheduler.position(t) : null
    if (!film.on) scenes.frame(now, at ? at.inLoop : null)
    if (['home', 'meet', 'ask'].includes(view())) return
    const index = room.lessonIndex()
    words(index)
    if (s.big || !$('s-keys').offsetParent) return
    keys()
    lit.clear()
    glow.clear()
    for (const p of ui.keys.values()) lit.set(p, '#ff9d4d')
    if (now < room.noted?.until) lit.set(room.noted.pitch, '#ffd36e')
    const l = room.lesson,
      learning = l && !l.band && !room.arr.chart,
      p = room.playing ? engine.scheduler.position(t) : null
    if (p) {
      const c = room.arr.harmony.chords.find(
        (c) => c.root !== null && p.inLoop >= c.start - 0.01 && p.inLoop < c.start + c.dur,
      )
      if (c) for (let q = board.lo; q <= board.hi; q++) if (c.pcs.includes(q % 12)) glow.add(q)
    }
    board.draw(
      lit,
      learning ? (l.notes[index]?.pitch ?? null) : null,
      0.5 + 0.5 * Math.sin(now / 260),
      glow,
    )
  }
  function show() {
    s.on = true
    s.shown = ''
    $('sing').hidden = false
    $('app').inert = true
    mate.c.simple = true
    engine.setMusic(levels.music)
    phone()
    if (!room.lesson && room.playing) s.own = true
    draw()
    crossed()
  }
  function hide() {
    s.on = false
    hush()
    $('sing').hidden = true
    $('app').inert = false
    mate.c.simple = false
    engine.setMusic(live ? levels.music : 100)
    engine.duck(false)
    awake()
    crossed()
  }
  $('s-studio').onclick = () => hide()
  return {
    s,
    talk,
    voice,
    scenes,
    takes,
    film,
    myKey,
    heard,
    level,
    get view() {
      return view()
    },
    show,
    hide,
    meet,
    tale,
    levels,
    frame,
    line,
    offer,
    coming,
    draw,
    home,
    start,
    startRow,
    get on() {
      return s.on
    },
  }
}
