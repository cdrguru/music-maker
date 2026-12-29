// The screen. Everything it does goes through the room, and everything it shows is read back from the room.
import { Room } from './room.js'
import { Mate, NAME, FULL, read } from './mate.js'
import { makeSing, HELLO, short } from './sing.js'
import { makeControl } from './control.js'
import { studioTalk } from './talk.js'
import { Sheet, printSheet } from './sheet.js'
import { Speech } from './speech.js'
import { Orb } from './orb.js'
import { Scope } from './scope.js'
import { Timeline, colorFor } from './timeline.js'
import { Keyboard, ROW } from './keyboard.js'
import { PARTS } from './parts.js'
import { PACKS, ABOUT, PRESETS, packOf, sliders, toPos, toValue, isPiano } from './packs.js'
import { MODS } from './fx.js'
import { SONGS } from './lessons.js'
import { nameOf } from './song.js'
import { INSTRUMENTS } from '../../js/catalog.js'
import { noteName } from '../../js/theory.js'
import { audible } from '../../js/session.js'

const $ = (id) => document.getElementById(id),
  GIFT = globalThis.PARLOR_GIFT ?? null,
  STANDALONE = !!globalThis.PARLOR_ASSETS
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...kids.filter((k) => k !== null && k !== undefined))
  return e
}
const icon = (id) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    u = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  u.setAttribute('href', `#i-${id}`)
  s.append(u)
  return s
}
const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem(`parlor.${k}`)) ?? d
    } catch {
      return d
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(`parlor.${k}`, JSON.stringify(v))
      return true
    } catch {
      return false
    }
  },
}

const room = new Room(),
  mate = new Mate(room),
  speech = new Speech(room),
  { engine, session } = room
const ui = {
  view: 'music',
  input: store.get('input', 'computer'),
  octave: 0,
  touch: store.get('touch', 'played'),
  hand: store.get('hand', 'loudness'),
  hold: false,
  loud: 1,
  talkUntil: 0,
  thinking: false,
  trail: [],
  keys: new Map(),
}
const orb = new Orb($('orb')),
  scope = new Scope($('scope')),
  timeline = new Timeline($('timeline'))

// A phone or a tablet: played with fingers, so no letters on the keys and no talk of the space bar.
const fingers = () => !matchMedia('(hover: hover) and (pointer: fine)').matches,
  narrow = () => innerWidth < 700
// Small helpers for the controls
const press = (seg, value) => {
  for (const b of $(seg).querySelectorAll('button')) {
    const on = b.dataset.v === String(value)
    b.classList.toggle('on', on)
    b.setAttribute('aria-pressed', on)
  }
}
const onSeg = (seg, f) =>
  $(seg).addEventListener('click', (e) => {
    const v = e.target.closest('button')?.dataset.v
    if (v !== undefined) f(v)
  })
const guard =
  (f) =>
  async (...a) => {
    try {
      await f(...a)
    } catch (e) {
      note(e.message)
    }
  }
function slider(host, label, spec, get, set) {
  const out = el('b'),
    input = el('input', { type: 'range', min: 0, max: 1000 }),
    paint = () => {
      const v = get(),
        p = toPos(spec, v)
      if (document.activeElement !== input || !input.matches(':active'))
        input.value = Math.round(p * 1000)
      input.style.setProperty('--at', `${p * 100}%`)
      out.textContent = spec[5](v)
      input.setAttribute('aria-valuetext', out.textContent)
    }
  input.setAttribute('aria-label', label)
  input.oninput = () => {
    set(toValue(spec, input.value / 1000))
    paint()
  }
  input.ondblclick = () => {
    if (spec[4] !== undefined) {
      set(spec[4])
      input.value = toPos(spec, spec[4]) * 1000
      paint()
    }
  }
  host.replaceChildren(el('span', {}, label, out), input)
  paint()
  return paint
}

// Chat
let steps = 0
function say(who, text, { bad, wait, tools, ms } = {}) {
  const box = el('div', {
      className: `msg ${who === 'you' ? 'you' : 'kai'}${bad ? ' bad' : ''}${wait ? ' wait' : ''}`,
    }),
    body = el('div', {}, el('h2', { textContent: who === 'you' ? 'You' : NAME }))
  if (tools?.length) {
    const done = tools.filter((t) => t.ok).length,
      d = el(
        'details',
        {},
        el(
          'summary',
          {},
          el('i', { textContent: done === tools.length ? '\u2713' : '!' }),
          `Worked through ${tools.length} tool${tools.length > 1 ? 's' : ''}`,
          el('time', {
            textContent: ms < 1000 ? `${Math.max(1, Math.round(ms))}ms` : `${(ms / 1000).toFixed(1)}s`,
          }),
        ),
      )
    for (const t of tools)
      d.append(el('div', { textContent: `${t.name[0].toUpperCase()}${t.name.slice(1)}: ${t.text}` }))
    body.append(d)
  }
  if (text) body.append(el('p', { textContent: text }))
  box.append(icon(who === 'you' ? 'you' : 'kai'), body)
  $('log').append(box)
  while ($('log').children.length > 120) $('log').firstChild.remove()
  $('log').scrollTop = 1e9
  if (who !== 'you' && text && !wait) $('latest').textContent = text
  if (who !== 'you' && text && !wait && sing.on) sing.line(text)
  if (who !== 'you' && text && !wait)
    ui.talkUntil = performance.now() + Math.min(6500, 900 + text.length * 48)
  return box
}
const note = (text) => say('kai', text, { bad: true })
// What was asked out loud is answered out loud. A loop being recorded is left alone.
const aloud = (text) => {
  if (room.loops.state === 'idle') speech.say(text)
}
let spoken = false
mate.addEventListener('user', ({ detail }) => {
  spoken = detail.source === 'voice'
  speech.quiet()
  say('you', detail.text)
  ui.t0 = performance.now()
  steps = 0
})
mate.addEventListener('thinking', ({ detail }) => {
  ui.thinking = detail.on
  ui.waiting?.remove()
  ui.waiting = detail.on ? say('kai', 'Thinking', { wait: true }) : null
})
mate.addEventListener('reply', ({ detail: r }) => {
  const tools = mate.c.trail.slice(steps)
  steps = mate.c.trail.length
  ui.waiting?.remove()
  say('kai', r.text || (r.receipt ? `${r.receipt}.` : 'Done.'), {
    bad: r.error,
    tools,
    ms: performance.now() - (ui.t0 ?? performance.now()),
  })
  sing.offer(r.offers ?? [])
  if (spoken && !r.cancelled) aloud(r.text || (r.receipt ? `${r.receipt}.` : 'Done.'))
})
mate.addEventListener('overheard', ({ detail }) => {
  $('heard').textContent = detail.text
})
room.addEventListener('joined', ({ detail: p }) =>
  say(
    'kai',
    p.includes('voices')
      ? 'Soft voices are coming in on your melody, and the low strings take the turn after.'
      : p[0] === 'bass'
        ? 'Got your chords. Bass is coming in under you.'
        : `${PARTS[p[0]].name} coming in.`,
  ),
)
room.addEventListener('sung', () => {
  if (!sing.on) say('kai', 'That was the whole song.')
})
room.addEventListener('notice', ({ detail }) => note(detail))
room.addEventListener('faded', () => say('kai', 'And out.'))
room.addEventListener('ended', () => say('kai', 'That was the whole song.'))
$('ask').onsubmit = (e) => {
  e.preventDefault()
  const t = $('say').value.trim()
  if (!t) return
  $('say').value = ''
  $('say').blur()
  mate.send(t)
}
$('type').onclick = () => {
  const show = $('ask').hidden
  $('ask').hidden = !show
  $('type').classList.toggle('on', show)
  $('type').setAttribute('aria-pressed', show)
  if (show) $('say').focus()
}

// Talking
const askFirst = (text, key, go) => {
  const d = $('ask-mic')
  d.replaceChildren(
    el('h3', { textContent: `Talk to ${NAME}` }),
    el('p', { textContent: text }),
    el(
      'div',
      { className: 'row' },
      el('button', {
        className: 'on',
        textContent: 'Turn on the microphone',
        onclick: () => {
          store.set(key, true)
          d.close()
          guard(go)()
        },
      }),
      el('button', { textContent: 'Not now', onclick: () => d.close() }),
    ),
  )
  d.showModal()
}
async function mic(how) {
  if (speech.on) return speech.stop()
  if (speech.kind === 'browser' && !store.get('micOk', false)) {
    return askFirst(
      'While I listen, your browser turns what you say into words by sending the sound to the company that makes it: Apple for Safari, Google for Chrome, Microsoft for Edge. Everything else stays in this page.',
      'micOk',
      () => speech.start(how),
    )
  }
  await speech.start(how)
  if (WRITES && !sing.on && !ui.toldWrites) {
    ui.toldWrites = true
    say('kai', WRITES)
  }
}
$('mic').onclick = guard(() => (studio ? studio.mic() : mic()))
speech.addEventListener('heard', ({ detail }) => {
  $('heard').textContent = ''
  if (sing.heard(detail.text)) return
  mate.send(detail.text, { epoch: detail.epoch, source: 'voice', tapped: speech.once || speech.first })
  speech.first = false
})
speech.addEventListener('partial', ({ detail }) => {
  $('heard').textContent = detail
})
speech.addEventListener('problem', ({ detail }) => note(detail))
speech.addEventListener('talking', ({ detail }) =>
  engine.duck(detail || (sing.on && speech.on), detail ? 0.18 : undefined),
)
room.addEventListener('loops', () => {
  if (room.loops.state !== 'idle') speech.quiet()
})
speech.addEventListener('state', () => {
  $('mic').classList.toggle('on', speech.on)
  $('mic').setAttribute('aria-pressed', speech.on)
  if (speech.on && !$('heard').textContent) $('heard').textContent = 'Listening'
  if (!speech.on) $('heard').textContent = ''
})
$('jam').onclick = guard(async () => {
  if (room.jam.on) {
    room.jam.stop()
    drawTransport()
    return say('kai', 'I will hold what we have.')
  }
  const said = await room.startJam()
  say('kai', `${said}. Play. I am listening for you.`)
  drawTransport()
})

// Left column and instruments
let pack = PACKS[0]
function drawPacks() {
  $('pack-name').textContent = pack.name
  $('pack-count').textContent = `${pack.items.length} instruments`
  $('packs').replaceChildren(
    ...PACKS.map((p) =>
      el('button', {
        textContent: p.name,
        className: p === pack ? 'on' : '',
        onclick: guard(async () => {
          pack = p
          await room.setInstrument(p.items[0])
        }),
      }),
    ),
  )
  $('ins-list').replaceChildren(
    ...pack.items.map((id) =>
      el(
        'button',
        { className: id === room.instrument ? 'on' : '', onclick: guard(() => room.setInstrument(id)) },
        INSTRUMENTS[id].name,
        el('small', { textContent: ABOUT[id][0] }),
      ),
    ),
  )
}
let painters = []
function soundControls(ins, host) {
  const box = el('div', { className: `sliders${isPiano(ins) ? '' : ' plain'}` }),
    made = sliders(ins).map((spec) => {
      const l = el('label', { className: 'slide' })
      box.append(l)
      return slider(
        l,
        spec[1],
        spec,
        () => engine.sound(ins)[spec[0]],
        (v) => {
          engine.setSound(ins, { [spec[0]]: v, preset: null })
          drawPresets()
        },
      )
    })
  host.append(box)
  return made
}
const holds = (ins) => {
  const seg = el('div', { className: 'seg small' })
  for (const [v, t] of [
    [true, 'Keeps going'],
    [false, 'Plays once'],
  ])
    seg.append(
      el('button', {
        textContent: t,
        className: engine.sound(ins).hold === v ? 'on' : '',
        onclick: () => room.setSound({ hold: v }, ins),
      }),
    )
  return el('div', { className: 'row' }, el('h2', { textContent: 'While held' }), seg)
}
function drawPresets() {
  for (const b of document.querySelectorAll('#presets button'))
    b.classList.toggle('on', b.textContent === engine.sound(room.instrument).preset)
}
function drawSound() {
  const id = room.instrument,
    ins = INSTRUMENTS[id],
    [from, about, credit] = ABOUT[id]
  pack = packOf(id)
  drawPacks()
  $('ins-name').textContent = ins.name
  $('ins-from').textContent = from
  $('ins-about').textContent = about
  $('space-hint').textContent = `Space records ${ins.name.toLowerCase()}.`
  const p = $('sound-panel'),
    head = el(
      'div',
      { className: 'row' },
      el('h2', { textContent: isPiano(id) ? 'Piano' : 'Instrument' }),
      el('h3', { textContent: ins.name }),
    )
  p.replaceChildren(head)
  if (isPiano(id)) {
    const s = el('div', { className: 'seg', id: 'presets' })
    for (const k of Object.keys(PRESETS))
      s.append(el('button', { textContent: k, onclick: () => room.preset(k) }))
    head.append(s)
  } else head.append(holds(id))
  painters = soundControls(id, p)
  if (credit) p.append(el('p', { className: 'credit', textContent: credit }))
  drawPresets()
  drawMods()
  if (ui.view === 'instruments') drawInstruments()
}
function drawInstruments() {
  $('instruments').replaceChildren(
    ...PACKS.map((k) =>
      el(
        'section',
        {},
        el('h3', { textContent: k.name }),
        el(
          'div',
          { className: 'cards' },
          ...k.items.map((id) => {
            const c = el(
              'div',
              { className: `ins${id === room.instrument ? ' on' : ''}` },
              el(
                'div',
                { className: 'row' },
                el('h3', { textContent: INSTRUMENTS[id].name }),
                el('button', {
                  textContent: id === room.instrument ? 'Playing this' : 'Play this',
                  className: id === room.instrument ? 'on' : '',
                  onclick: guard(() => room.setInstrument(id)),
                }),
              ),
              el('p', { textContent: ABOUT[id][1] }),
            )
            if (!isPiano(id)) c.append(holds(id))
            soundControls(id, c)
            return c
          }),
        ),
      ),
    ),
  )
}
onSeg('scope-mode', (v) => {
  scope.mode = v
  press('scope-mode', v)
})
onSeg('view', (v) => {
  ui.view = v
  press('view', v)
  $('music').hidden = v !== 'music'
  $('instruments').hidden = v === 'music'
  if (v !== 'music') drawInstruments()
})

// On a narrow screen the Studio is four pages: play, loops, sounds and the chat. A wide one shows them all and never sees these buttons.
function tab(v) {
  $('app').dataset.tab = v
  press('tabs', v)
  document.querySelector('.panels').scrollTop = 0
  if (ui.view !== 'music') $('view').querySelector('[data-v=music]').click()
  if (v === 'kai') $('log').scrollTop = 1e9
}
onSeg('tabs', tab)
// The click, the count in and Whole song have no room beside Play on a narrow screen, so they sit with the loop settings there.
const wide = matchMedia('(min-width: 1100px)'),
  extras = [$('click').parentElement, $('count').parentElement, $('song')]
function settle() {
  if (wide.matches) {
    $('tap').after(extras[0])
    $('click-loud').after(extras[1], extras[2])
  } else document.querySelector('#loop-maker .opts').append(...extras)
}
wide.addEventListener('change', settle)
settle()
$('latest').onclick = () => tab('kai')

// Modulators
const modButtons = new Map(
  MODS.map(([id, name, , tip]) => [
    id,
    el('button', {
      textContent: name,
      title: tip,
      onclick: guard(async () => {
        await room.wake()
        room.setMod(id, !room.modState(id).on)
      }),
    }),
  ]),
)
$('mods').append(...modButtons.values())
function drawMods() {
  for (const [id, b] of modButtons) {
    const on = room.modState(id).on
    b.classList.toggle('on', on)
    b.setAttribute('aria-pressed', on)
  }
}
for (const [id, name, d] of MODS) {
  const l = el('label', { className: 'slide' })
  $('mod-panel').append(l)
  slider(
    l,
    name,
    [id, name, 0, 100, d, (v) => `${Math.round(v)}%`],
    () => room.modState(id).amount,
    (v) => room.setMod(id, undefined, v),
  )
}

// Menus: one open at a time, closed by a click elsewhere or Escape
const MENUS = [
  ['lessons-btn', 'lessons'],
  ['mod-sliders', 'mod-panel'],
  ['hand-btn', 'hand'],
  ['feel-btn', 'feel'],
]
const shut = (but) => {
  for (const [b, m] of MENUS)
    if (m !== but) {
      $(m).hidden = true
      $(b).setAttribute('aria-expanded', false)
    }
}
for (const [b, m] of MENUS)
  $(b).onclick = () => {
    shut(m)
    $(m).hidden = !$(m).hidden
    $(b).setAttribute('aria-expanded', !$(m).hidden)
    $(b).classList.toggle('on', m === 'mod-panel' && !$(m).hidden)
  }
addEventListener('pointerdown', (e) => {
  if (!MENUS.some(([b, m]) => $(b).contains(e.target) || $(m).contains(e.target))) shut()
})
$('lessons').append(
  el('p', { textContent: 'One lit key at a time. It waits for you.' }),
  ...SONGS.map((s) =>
    el(
      'button',
      {
        className: 'item',
        onclick: guard(async () => {
          shut()
          if (ui.view !== 'music') $('view').querySelector('[data-v=music]').click()
          tab('play')
          await room.openLesson(s)
        }),
      },
      short(s),
      el('small', { textContent: s.by }),
    ),
  ),
)

// Loops
$('rec').onclick = guard(() => room.record())
onSeg('kind', (v) => {
  room.options.kind = v
  press('kind', v)
})
onSeg('lengths', (v) => {
  room.options.lengths = v
  press('lengths', v)
})
onSeg('quantize', (v) => session.edit([{ op: 'tighten', on: v === 'on' }]))
const paintTight = slider(
  $('tight'),
  'Tightness',
  ['t', 'Tightness', 0, 100, 75, (v) => `${Math.round(v)}%`],
  () => room.arr.quantize.strength * 100,
  (v) => session.edit([{ op: 'tighten', strength: v / 100 }], { group: 'tight' }),
)
$('empty').onclick = guard(() => {
  room.empty()
  say('kai', 'A clean page. Undo brings the last one back.')
})
function drawLoops() {
  const s = room.loops.state,
    b = $('rec'),
    first = b.firstElementChild,
    small = b.lastElementChild
  b.className = s === 'idle' ? '' : s === 'armed' ? 'armed' : 'live'
  first.textContent = {
    idle: room.layers.length ? 'Add a layer' : 'Record a loop',
    armed: 'Get ready',
    recording: 'Finish loop',
    closing: 'Closing',
  }[s]
  small.textContent = s === 'armed' ? 'Space to cancel' : 'Space'
  const L = room.arr.bars * room.arr.bpb
  $('layers').replaceChildren(
    ...(room.layers.length
      ? room.layers.map((t) => {
          const lo = Math.min(...t.notes.map((n) => n.pitch)),
            hi = Math.max(...t.notes.map((n) => n.pitch), lo + 6),
            strip = el('i'),
            row = el('div', { className: `layer${t.mute ? ' off' : ''}` })
          row.style.setProperty('--c', colorFor(t))
          for (const n of t.notes) {
            const u = el('u')
            u.style.cssText = `left:${(n.start / L) * 100}%;width:${Math.max(0.6, (n.dur / L) * 100)}%;top:${1.5 + (1 - (n.pitch - lo) / (hi - lo)) * 11}px`
            strip.append(u)
          }
          row.append(
            el('span', {
              textContent: nameOf(t),
              title: `${t.bars} bars of ${INSTRUMENTS[t.instrument].name.toLowerCase()}`,
            }),
            strip,
            el('button', {
              textContent: t.mute ? 'Off' : 'On',
              ariaLabel: `${nameOf(t)} on or off`,
              onclick: guard(() => session.edit([{ op: 'layer_set', id: t.id, mute: !t.mute }])),
            }),
            el('button', {
              textContent: '\u00d7',
              ariaLabel: `Remove ${nameOf(t)}`,
              onclick: guard(() => session.edit([{ op: 'layer_set', id: t.id, remove: true }])),
            }),
          )
          return row
        })
      : [
          el('p', {
            className: 'dim',
            textContent: fingers()
              ? 'Tap Record a loop, play for a few bars, and tap it again. What you played goes round.'
              : 'Press Space, play for a few bars, and press Space again. What you played goes round.',
          }),
        ]),
  )
}

// Closing a window gives the keys back to the music, so Space and Enter do not press the last button again.
for (const d of document.querySelectorAll('dialog'))
  d.addEventListener('close', () => setTimeout(() => document.activeElement?.blur()))

// Saving
const saved = () => store.get('saved', [])
function shelf(mode) {
  const d = $('shelf'),
    all = saved(),
    key = room.reading().key,
    name = el('input', {
      type: 'text',
      value: session.name === 'My loop' && key ? `Loop in ${key}` : session.name,
      ariaLabel: 'Name',
      maxLength: 60,
    })
  const file = el('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: true,
    onchange: guard(async () => {
      const f = file.files[0]
      if (!f) return
      d.close()
      let data
      try {
        data = JSON.parse(await f.text())
      } catch {
        throw Error('That file is not a Calliope loop.')
      }
      room.open(data)
      say('kai', `${session.name} is open. Press Play.`)
    }),
  })
  const list = all.map((x) =>
    el(
      'div',
      { className: 'saved' },
      el(
        'span',
        {},
        x.name,
        el('small', {
          textContent: new Date(x.savedAt).toLocaleString([], {
            dateStyle: 'medium',
            timeStyle: 'short',
          }),
        }),
      ),
      el('button', {
        textContent: 'Open',
        onclick: guard(() => {
          d.close()
          room.open(x)
          say('kai', `${x.name} is open. Press Play.`)
        }),
      }),
      el('button', {
        textContent: 'Remove',
        onclick: (e) => {
          if (e.target.textContent === 'Remove') {
            e.target.textContent = 'Sure?'
            return
          }
          store.set(
            'saved',
            saved().filter((y) => y.savedAt !== x.savedAt),
          )
          shelf(mode)
        },
      }),
    ),
  )
  const keep = guard(() => {
    const data = room.save(name.value.trim() || 'My loop')
    if (!store.set('saved', [data, ...saved().filter((x) => x.id !== data.id)].slice(0, 60)))
      throw Error('This browser would not keep it. Use Save to a file instead.')
    d.close()
    say('kai', `Saved as ${session.name}.`)
  })
  d.replaceChildren(
    el('h3', { textContent: mode === 'save' ? 'Save this loop' : 'Your loops' }),
    ...(mode === 'save'
      ? [
          el(
            'div',
            { className: 'row' },
            name,
            el('button', { className: 'on', textContent: 'Save', onclick: keep }),
          ),
          el(
            'div',
            { className: 'row' },
            el('button', {
              textContent: 'Save to a file',
              onclick: () => {
                const x = room.save(name.value.trim() || 'My loop')
                give(
                  new Blob([JSON.stringify(x)], { type: 'application/json' }),
                  `${session.name.replace(/[^\w ]+/g, '').trim() || 'loop'}.calliope.json`,
                )
                d.close()
              },
            }),
            el('button', { textContent: 'Cancel', onclick: () => d.close() }),
          ),
        ]
      : [
          ...(list.length ? list : [el('p', { textContent: 'Nothing saved yet.' })]),
          el(
            'div',
            { className: 'row' },
            el('button', { textContent: 'Open a file', onclick: () => file.click() }),
            el('button', { textContent: 'Close', onclick: () => d.close() }),
            file,
          ),
        ]),
  )
  if (!d.open) d.showModal()
  if (mode === 'save') {
    name.focus()
    name.select()
    name.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        keep()
      }
    }
  }
}
function give(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 20000)
}
$('save').onclick = () => shelf('save')
$('open').onclick = () => shelf('open')
$('tape').onclick = guard(async () => {
  await room.wake()
  if (!engine.tape) {
    engine.startTape()
    $('tape').classList.add('on')
    $('tape').setAttribute('aria-pressed', true)
    $('tape-time').hidden = false
    return
  }
  const t = await engine.stopTape()
  $('tape').classList.remove('on')
  $('tape').setAttribute('aria-pressed', false)
  $('tape-time').hidden = true
  const d = new Date(),
    name = `Calliope ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${d.getHours()}.${String(d.getMinutes()).padStart(2, '0')}.${t.ext}`
  give(t.blob, name)
  say('kai', `Your recording is in your Downloads folder: ${name}.`)
})

// Transport
const playStop = guard(() => {
  if (room.playing) {
    live?.cut?.()
    speech.quiet()
  }
  return room.toggle()
})
$('play').onclick = playStop
$('tap').onclick = guard(() => room.tap())
$('song').onclick = guard(async () => {
  say('kai', `${await room.wholeSong()}.`)
})
const paintTempo = slider(
  $('tempo'),
  'Tempo',
  ['tempo', 'Tempo', 50, 200, 96, (v) => `${Math.round(v)} beats a minute`],
  () => room.arr.bpm,
  (v) => room.setTempo(v),
)
const paintLoud = slider(
  $('click-loud'),
  'Click loudness',
  ['c', 'Click loudness', 0, 100, 50, (v) => `${Math.round(v)}%`],
  () => room.options.clickLoud,
  (v) => room.setClickLoud(v),
)
onSeg('click', (v) => room.setClick(v))
onSeg('count', (v) => {
  room.options.countIn = +v
  press('count', v)
})
function drawSettings() {
  const o = room.options
  press('kind', o.kind)
  press('lengths', o.lengths)
  press('click', o.click)
  press('count', o.countIn)
  paintLoud()
}
function drawTransport() {
  const p = room.playing,
    b = $('play')
  b.classList.toggle('on', p)
  b.firstElementChild.textContent = p ? 'Stop' : 'Play'
  b.nextElementSibling.classList.toggle('idle', !p)
  $('jam').classList.toggle('on', room.jam.on)
  $('jam').setAttribute('aria-pressed', room.jam.on)
  const on = !!room.arr.song
  $('song').classList.toggle('on', on)
  $('song').setAttribute('aria-pressed', on)
  $('mode').textContent = on ? 'Song' : 'Loop'
  $('bpb').textContent = room.arr.bpb
  if ($('beats').children.length !== room.arr.bpb)
    $('beats').replaceChildren(...Array.from({ length: room.arr.bpb }, () => el('i')))
}
const tiles = new Map(
  Object.entries(PARTS).map(([id, p]) => {
    const b = el(
      'button',
      {
        className: 'tile',
        title: `Bring the ${p.name.toLowerCase()} in or out`,
        onclick: guard(async () => {
          const on = room.band.some((t) => t.id === id),
            r = room.part(id, on ? 'off' : 'on')
          void r
          if (!on && !room.playing) await room.play()
        }),
      },
      icon(id),
      p.name,
    )
    b.style.setProperty('--c', p.color)
    return [id, b]
  }),
)
$('tiles').append(
  ...['drums', 'keys', 'strings', 'bass', 'voices', 'flute', 'horns', 'bells', 'guitar'].map((id) =>
    tiles.get(id),
  ),
)
$('tall').onclick = () => {
  const on = $('music').classList.toggle('tall')
  $('tall').setAttribute('aria-expanded', on)
}

// The words on the stage: a welcome, your chords, or the lesson
let stage = ''
const leaf = new Sheet(el('div', { className: 'page' }))
room.addEventListener('sheet', ({ detail }) => {
  if (!sing.on) {
    ui.notes = detail
    stage = ''
  }
})
function drawWords(pos, index) {
  const reads = !!ui.notes && !!room.lesson,
    sung = () => {
      const x = room.lesson,
        p = room.place()
      return [
        x.song,
        p ? Math.min(p.pass, room.arr.passes - 1) % x.song.verses.length : 0,
        room.arr.chart ? (room.arr.shift ?? 0) : x.shift,
      ]
    }
  const l = room.lesson,
    scene = sing.scenes.open,
    chords = room.arr.harmony.chords.filter((c) => c.root !== null),
    at = pos ? chords.findIndex((c) => pos.inLoop >= c.start - 0.01 && pos.inLoop < c.start + c.dur) : -1
  const key = l
    ? `l${l.song.title}${reads ? '' : index}${l.band}${!!l.demo}${l.done}${l.misses > 2}${reads}`
    : scene
      ? `s${scene.title}${room.playing}`
      : room.arr.made
        ? `m${room.arr.title}${room.playing}${room.arr.harmony.key?.name}`
        : chords.length
          ? `c${chords.map((c) => c.name)}${at}${room.arr.harmony.key?.name}`
          : `w${room.playing}${room.loops.state}`
  if (reads) leaf.show(...sung(), index)
  if (key === stage) return
  stage = key
  $('words').classList.toggle('reads', reads)
  $('music').classList.toggle('reading', reads)
  $('music').classList.toggle('learning', !!l)
  const box = $('words'),
    go = (...b) => el('div', { className: 'go' }, ...b),
    btn = (t, f, on) => el('button', { textContent: t, className: on ? 'on' : '', onclick: guard(f) })
  if (l) {
    const song = l.notes,
      i = Math.min(song.length - 1, Math.max(0, index))
    let a = i
    while (a > 0 && !/[.!?]$/.test(song[a - 1].word)) a--
    let z = i
    while (z < song.length - 1 && !/[.!?]$/.test(song[z].word)) z++
    if (z - a > 16) {
      a = Math.max(a, Math.min(i - 6, z - 16))
      z = Math.min(z, a + 16)
    }
    while (z < song.length - 1 && !song[z + 1].word) z++
    const line = el('div', { className: 'sing' })
    let shown = i
    while (shown > 0 && !song[shown].word) shown--
    for (let n = a; n <= z; n++)
      if (song[n].word)
        line.append(
          el('span', {
            className: index >= 0 && n === shown && !l.done ? 'now' : n < shown || l.done ? 'past' : '',
            textContent: song[n].word.replace(/-$/, ''),
          }),
          /-$/.test(song[n].word) ? '' : ' ',
        )
    const note1 = l.notes[l.i],
      computer = ui.input === 'computer' && !fingers(),
      cap =
        computer && note1
          ? Object.entries(ROW)
              .find(([, v]) => 60 + v === note1.pitch)?.[0]
              .replace('Key', '')
              .replace('Semicolon', ';')
              .replace('Quote', "'")
          : null
    const top = reads ? [leaf.box] : [el('h3', { textContent: l.song.title }), line],
      sheet = [
        btn(reads ? 'Words' : 'Sheet music', () => {
          ui.notes = !reads
          stage = ''
        }),
        ...(reads
          ? [
              btn('Print', () => {
                const x = sung()
                if (room.playing) room.stop()
                printSheet(...x)
              }),
            ]
          : []),
      ]
    box.replaceChildren(
      ...top,
      el('p', {
        textContent: l.done
          ? 'You played the whole thing. Now try it with the band.'
          : l.demo
            ? 'Listen first. The keys light up as it goes.'
            : l.band
              ? 'The band is playing. The lit key is the tune.'
              : reads
                ? 'Press the lit key. Take your time.'
                : cap
                  ? `Press the lit key: ${cap}. Take your time.`
                  : `Next note: ${noteName(note1.pitch).replace(/-?\d+$/, '')}. Take your time.`,
      }),
      go(
        btn(l.demo ? 'Stop' : 'Hear it', () => room.demo(), !!l.demo),
        btn('With the band', () => (l.band ? room.stop() : room.lessonBand()), l.band),
        btn('Start over', () => {
          room.stop()
          l.i = 0
          l.misses = 0
        }),
        ...sheet,
        btn('Close', () => room.closeLesson()),
      ),
    )
  } else if (scene) {
    // A scene from Take me back, opened up: the same music, still going, with everything in it to change.
    box.replaceChildren(
      el('h3', { textContent: scene.title }),
      el('p', {
        textContent: 'Your scene, opened up. Change the players and the sounds, or play over it.',
      }),
      go(
        btn('Back to the scene', () => sing.show()),
        ...(room.playing ? [] : [btn('Play it again', () => room.play())]),
      ),
    )
  } else if (room.arr.made) {
    const again = btn(room.playing ? 'Play something new' : 'Play it again', () =>
      room.playing ? room.make({}) : room.play(),
    )
    box.replaceChildren(
      el('h3', { textContent: room.arr.title }),
      el('p', {
        textContent: room.playing
          ? `${NAME} is playing this for you. Ask for anything you like.`
          : `${NAME} made this one up for you.`,
      }),
      go(again, ...(room.playing ? [] : [btn('Play something new', () => room.make({}))])),
    )
  } else if (chords.length) {
    const line = el('div', { className: 'chart' })
    chords
      .slice(0, 24)
      .forEach((c, i) =>
        line.append(
          el('span', {
            className: i === at ? 'now' : '',
            textContent: c.quality === '5' ? c.name.slice(0, -1) : c.name,
          }),
        ),
      )
    box.replaceChildren(
      el('h2', {
        textContent: room.arr.jam?.title
          ? `Jamming on ${room.arr.jam.title}`
          : room.arr.harmony.key
            ? `You are in ${room.arr.harmony.key.name}`
            : 'Your chords',
      }),
      line,
    )
  } else if (room.playing)
    box.replaceChildren(
      el('h3', {
        textContent: room.loops.state === 'idle' ? 'Go on, I am listening.' : 'Recording your loop.',
      }),
      el('p', {
        textContent:
          room.loops.state === 'idle'
            ? 'Play a few bars of anything. Bass comes in once I know your chords.'
            : fingers()
              ? 'Tap Finish loop, on the Loops page, when you want it to go round.'
              : 'Press Space when you want it to go round.',
      }),
    )
  else
    box.replaceChildren(
      el('h3', { textContent: 'Play something.' }),
      el('p', {
        className: 'hint',
        textContent: fingers()
          ? `Tap the keys below. ${NAME} plays along when you ask.`
          : ui.input === 'computer'
            ? `The letters on the keys below are the letters on your keyboard. ${NAME} plays along when you ask.`
            : `Your keyboard is ready. ${NAME} plays along when you ask.`,
      }),
      go(
        btn(`Jam with ${NAME}`, () => $('jam').click()),
        btn('Play something for me', () => room.make({})),
        btn('Sing a carol', () => sing.show()),
        btn('Record a loop', () => {
          tab('loops')
          return room.record()
        }),
      ),
    )
}

// The Sing screen
// A copy of the page with a live Kai sets this before the app starts. She gets the same tools as everyone else, and the page never holds a key.
const live =
  globalThis.CALLIOPE_LIVE?.({
    act: async (name, args) => {
      const [r] = await mate.c.run([{ name, args }], { epoch: session.epoch })
      if (!r.ok) throw Error(r.error)
      return { done: r.say || r.changes?.join('. ') || 'Done' }
    },
    state: () => mate.c.context(),
    read: (text) => read(text, mate.c.context()),
  }) ?? null
// Her story, read aloud: one recording, packed into the file when there is one.
const STORY = 'live/story.m4a',
  story = {
    load: () => engine.asset(STORY),
    has: async () =>
      STANDALONE
        ? !!globalThis.PARLOR_ASSETS[STORY]
        : fetch(engine.url(STORY), { method: 'HEAD' }).then(
            (r) => r.ok,
            () => false,
          ),
  }
// The Mac app without a key: she can hear, and answers in writing. It says so, and where to change it.
const WRITES =
  !live && globalThis.webkit?.messageHandlers?.voice
    ? "I will answer in writing. To hear me talk, choose Kai's Voice in the menu at the top of the screen and add a key."
    : ''
const where = live?.where ?? 'Microsoft',
  okLive = where === 'Microsoft' ? 'liveOk' : `liveOk.${where}` // Each company is asked about by name.
const askLive = (go, how = `Tap ${NAME} to talk, and tap again when you are done.`) =>
  store.get(okLive, false)
    ? go()
    : askFirst(
        `${how} Until then the microphone stays on, and what it hears goes to a voice service at ${where}. It turns itself off after a minute and a half of quiet.`,
        okLive,
        go,
      )
let studio = null
room.store = store
const sing = makeSing({
  crossed: () => studio?.settle(),
  askLive,
  store,
  story,
  guide: GIFT?.guide ?? '',
  live,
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
  writes: WRITES,
  down: (...a) => down(...a),
  up: (...a) => up(...a),
  listen: () => mic({ once: true }),
})
if (live)
  studio = studioTalk({
    $,
    live,
    room,
    engine,
    speech,
    sing,
    say,
    note,
    ui,
    askLive,
    fallback: () => mic(),
  })
$('sing-btn').onclick = () => sing.show()

// Playing: mouse, computer keys, or a piano keyboard over USB
const board = new Keyboard($('keyboard'), {
  down: (k, p, v, t) => down(k, p, v, t),
  up: (k, t) => up(k, t),
})
const touch = (v) =>
  ui.touch === 'light' ? Math.round(127 * (v / 127) ** 0.6) : ui.touch === 'even' ? 88 : v
function down(key, pitch, vel, time) {
  wakeUp()
  ui.keys.set(key, pitch)
  engine.liveOn(key, pitch, touch(vel), time)
  orb.pluck(vel)
}
function up(key, time) {
  ui.keys.delete(key)
  engine.liveOff(key, time)
}
function wakeUp() {
  if (engine.ctx?.state !== 'running') room.wake().catch((e) => note(e.message))
}
const typing = (e) => e.target.closest?.('input:not([type=range]), textarea, select, dialog'),
  tabbed = (e) => e.target.matches?.('button:focus-visible, summary:focus-visible')
addEventListener('keydown', (e) => {
  if (!$('cover').hidden && !$('cover').classList.contains('bye')) {
    if (e.key.length === 1 || e.key === 'Enter') {
      e.preventDefault()
      begin(!!document.activeElement?.matches('#cover .pick'))
    }
    return
  }
  if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) {
    if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ' && !typing(e)) {
      e.preventDefault()
      guard(() => {
        say('kai', `${e.shiftKey ? room.redo() : room.undo()}.`)
      })()
    }
    return
  }
  if (e.code === 'Escape') {
    shut()
    live?.cut?.()
    speech.quiet()
    engine.panic()
    room.stop()
    return
  }
  if ((e.code === 'Space' || e.code === 'Enter') && tabbed(e)) return
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat) {
      if (sing.on) $('s-play').offsetParent && $('s-play').click()
      else guard(() => room.record())()
    }
    return
  }
  if (e.code === 'Enter') {
    e.preventDefault()
    if (!e.repeat && sing.on) $('s-play').offsetParent && $('s-play').click()
    else if (!e.repeat) playStop()
    return
  }
  if (e.target.type !== 'range') {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault()
      return shift(e.code === 'ArrowLeft' ? -1 : 1)
    }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault()
      return freeHand(null, e.code === 'ArrowUp' ? 0.05 : -0.05)
    }
  }
  // The letter keys always play, also with a piano keyboard chosen. That choice is remembered, and without this the letters on the keys could do nothing.
  if (e.code in ROW) {
    e.preventDefault()
    if (!e.repeat) down(`computer:${e.code}`, 60 + ROW[e.code] + ui.octave * 12, 88, e.timeStamp)
  }
})
addEventListener('keyup', (e) => {
  if (e.code in ROW) up(`computer:${e.code}`, e.timeStamp)
})
addEventListener('blur', () => {
  for (const k of [...ui.keys.keys()]) if (k.startsWith('computer:')) up(k)
})
addEventListener('click', (e) => {
  if (e.detail) e.target.closest?.('button')?.blur()
})
addEventListener('change', (e) => {
  if (e.target.matches('input[type=range], select')) e.target.blur()
})
function shift(by) {
  ui.octave = Math.max(-3, Math.min(3, ui.octave + by))
  for (const k of [...ui.keys.keys()]) up(k)
  drawKeys()
}
$('oct-down').onclick = () => shift(-1)
$('oct-up').onclick = () => shift(1)
// Fingers need wide keys: ten white ones on a phone, three octaves on a tablet, and always every note of the lesson.
function shapeKeys() {
  if (!fingers() || (ui.input !== 'computer' && !narrow()))
    return board.shape(ui.input === 'computer', ui.octave)
  const by = ui.octave * 12,
    own = room.lesson?.notes.map((n) => n.pitch) ?? [],
    black = (p) => [1, 3, 6, 8, 10].includes(p % 12)
  let lo = Math.min(narrow() ? 60 : 48, ...own) + by,
    hi = Math.max(narrow() ? 76 : 84, ...own) + by
  if (black(lo)) lo--
  if (black(hi)) hi++
  board.span(lo, hi)
}
addEventListener('resize', shapeKeys)
function drawKeys() {
  $('octave').textContent = ui.octave
    ? `Octave: ${Math.abs(ui.octave)} ${ui.octave > 0 ? 'up' : 'down'}`
    : 'Octave: as played'
  shapeKeys()
  press('input', ui.input)
  drawDevice()
  stage = ''
}
$('keys-btn').onclick = () => {
  const shutNow = $('keys').classList.toggle('shut')
  $('keys-btn').setAttribute('aria-expanded', !shutNow)
}

// What the arrows and the wheel do, and how the keys respond
const HANDS = {
  loudness: [
    'Whole song loudness',
    () => ui.loud,
    (v) => {
      ui.loud = v
      engine.setMaster(v)
    },
  ],
  brightness: ['Brightness', () => pos('brightness'), (v) => put('brightness', v)],
  room: ['Room', () => pos('room'), (v) => put('room', v)],
}
const spec = (k) => sliders(room.instrument).find(([x]) => x === k),
  pos = (k) => toPos(spec(k), engine.sound(room.instrument)[k]),
  put = (k, v) => {
    engine.setSound(room.instrument, { [k]: toValue(spec(k), v) })
    painters.forEach((f) => f())
  }
function freeHand(value, step) {
  const [, get, set] = HANDS[ui.hand]
  const v = Math.max(0, Math.min(1, value ?? get() + step))
  set(v)
  $('hand-now').textContent = `${HANDS[ui.hand][0].toLowerCase()} ${Math.round(v * 100)}%`
  clearTimeout(ui.handT)
  ui.handT = setTimeout(drawHand, 1600)
}
function drawHand() {
  $('hand-now').textContent = HANDS[ui.hand][0].toLowerCase()
  $('feel-now').textContent = `hold ${ui.hold ? 'on' : 'off'}`
  $('hand').replaceChildren(
    el('p', { textContent: 'The up and down arrows, or the wheel on a piano keyboard, change:' }),
    ...Object.entries(HANDS).map(([k, [name]]) =>
      el('button', {
        className: `item${k === ui.hand ? ' on' : ''}`,
        textContent: name,
        onclick: () => {
          ui.hand = k
          store.set('hand', k)
          shut()
          drawHand()
        },
      }),
    ),
  )
  const seg = (opts, now, f) =>
    el(
      'div',
      { className: 'seg' },
      ...opts.map(([v, t]) =>
        el('button', {
          textContent: t,
          className: v === now ? 'on' : '',
          onclick: () => {
            f(v)
            drawHand()
          },
        }),
      ),
    )
  $('feel').replaceChildren(
    el('p', { textContent: 'Hold keeps notes ringing, like the right pedal.' }),
    seg(
      [
        [true, 'Hold on'],
        [false, 'Hold off'],
      ],
      ui.hold,
      (v) => {
        ui.hold = v
        wakeUp()
        engine.pedal('hold', v)
      },
    ),
    el('p', { textContent: 'Touch: how hard you have to play.' }),
    seg(
      [
        ['played', 'As played'],
        ['light', 'Light'],
        ['even', 'All the same'],
      ],
      ui.touch,
      (v) => {
        ui.touch = v
        store.set('touch', v)
      },
    ),
  )
}
const midi = { access: null }
function drawDevice() {
  const ins = midi.access ? [...midi.access.inputs.values()].filter((i) => i.state === 'connected') : []
  $('device').textContent =
    ui.input === 'computer'
      ? 'The keys A to K play. Left and right arrows change octave.'
      : ins.length
        ? `MIDI keyboard: ${ins.map((i) => i.name).join(', ')}`
        : 'No MIDI keyboard yet.'
  return ins
}
async function connect() {
  if (midi.access) return drawDevice()
  if (!navigator.requestMIDIAccess)
    throw Error('A MIDI keyboard needs Chrome or Edge. The keys on screen work here.')
  try {
    midi.access = await navigator.requestMIDIAccess({ sysex: false })
  } catch {
    throw Error(
      'The browser did not allow the MIDI keyboard. Click the icon beside the address bar to allow it, then press MIDI keyboard again.',
    )
  }
  const wire = () => {
    for (const i of midi.access.inputs.values()) i.onmidimessage = (e) => onMidi(i, e)
    drawDevice()
  }
  midi.access.onstatechange = ({ port }) => {
    if (port.type !== 'input') return
    if (port.state === 'disconnected') {
      engine.releaseDevice(port.id)
      for (const k of [...ui.keys.keys()]) if (k.startsWith(`${port.id}:`)) ui.keys.delete(k)
    }
    wire()
  }
  wire()
}
function onMidi(port, { data: [status, a, b], timeStamp }) {
  const kind = status & 0xf0,
    key = `${port.id}:${status & 15}:${a}`
  if (kind === 0x90 && b) {
    const p = a + ui.octave * 12
    if (p >= 0 && p <= 127) down(key, p, b, timeStamp)
  } else if (kind === 0x80 || kind === 0x90) up(key, timeStamp)
  else if (kind === 0xb0) {
    if (a === 64) engine.pedal(port.id, b >= 64, timeStamp)
    else if (a === 1 || a === 7 || a === 11) freeHand(b / 127)
  }
}
async function setInput(v) {
  ui.input = v
  store.set('input', v)
  drawKeys()
  if (v === 'midi') await connect()
}
onSeg('input', guard(setInput))

// One frame: read the clock and the meters, then draw
const lit = new Map()
function frame(now) {
  requestAnimationFrame(frame)
  if (document.hidden) return
  if (sing.on) return sing.frame(now, engine.ctx ? engine.ctx.currentTime - engine.latency : 0)
  const s = engine.scheduler,
    t = engine.ctx ? engine.ctx.currentTime - engine.latency : 0,
    playing = room.playing,
    p = playing ? s.position(t) : null,
    arr = playing ? s.active : room.arr,
    index = room.lessonIndex()
  const bpb = arr.bpb,
    counting = p && p.beat < (s.timeline[0]?.origin ?? 0),
    loop = p ? (counting ? 0 : p.inLoop) : 0,
    beatNo = p
      ? counting
        ? ((Math.floor(p.beat) % bpb) + bpb) % bpb
        : Math.floor((loop % bpb) + 1e-6)
      : -1
  const text = !p
    ? '1.1'
    : counting
      ? `${Math.ceil(-(p.beat - s.timeline[0].origin))}`
      : `${Math.floor(loop / bpb + 1e-6) + 1}.${beatNo + 1}`
  if ($('bar').textContent !== text) $('bar').textContent = text
  ;[...$('beats').children].forEach((b, i) => b.classList.toggle('now', i === beatNo))
  if (ui.view === 'music') {
    const sec = arr.form?.length && p && !counting ? s.section(arr, p.pass) : null,
      on = new Set(audible(arr).tracks.map((x) => x.id))
    for (const [id, b] of tiles) {
      const has = room.arr.tracks.some((x) => x.id === id),
        live = playing && !counting && on.has(id) && (!sec || sec.parts.includes(id))
      b.classList.toggle('live', live && has)
      b.classList.toggle('wait', has && !live)
      b.setAttribute('aria-pressed', has)
    }
    timeline.draw({
      arr,
      beat: p?.beat ?? 0,
      origin: p ? (s.timeline.findLast?.((e) => e.beat <= p.beat) ?? s.timeline[0]).origin : 0,
      live: playing ? room.ears.notes : [],
      now: playing ? t : null,
    })
    lit.clear()
    for (const v of engine.visual)
      if (v.on <= t && v.off > t) {
        const tr = arr.tracks.find((x) => x.id === v.track)
        if (tr && tr.role !== 'drums') lit.set(v.pitch, colorFor(tr))
      }
    for (const pitch of ui.keys.values()) lit.set(pitch, '#ffb45e')
    const l = room.lesson,
      n = l && index >= 0 ? l.notes[index] : null
    let goal = null
    if (n) {
      if (l.demo) lit.set(n.pitch, '#ffb45e')
      else {
        goal = n.pitch
        if (ui.input === 'computer') goal += ui.octave * 12
      }
    }
    if (!$('keys').classList.contains('shut')) board.draw(lit, goal, 0.5 + 0.5 * Math.sin(now / 260))
    drawWords(p && !counting ? p : null, index)
    orb.mood = ui.thinking
      ? 'think'
      : now < ui.talkUntil || speech.talking
        ? 'speak'
        : speech.on || room.jam.on || playing
          ? 'listen'
          : 'rest'
    orb.draw(now, engine.ctx ? engine.level('master') : 0)
  }
  scope.draw(engine.liveMeter)
  if (engine.tape) {
    const x = Math.floor(engine.ctx.currentTime - engine.tape.from)
    $('tape-time').textContent = `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`
  }
}

room.addEventListener('song', () => {
  drawLoops()
  drawTransport()
  paintTempo()
  paintTight()
  press('quantize', room.arr.quantize.on ? 'on' : 'off')
  $('save').disabled = !room.arr.tracks.length
})
room.addEventListener('transport', drawTransport)
room.addEventListener('jam', drawTransport)
room.addEventListener('loops', drawLoops)
room.addEventListener('settings', drawSettings)
room.addEventListener('sound', drawSound)
room.addEventListener('lesson', () => {
  stage = ''
  shapeKeys()
  drawTransport()
})
engine.addEventListener('audio', () => room.applyMods())
engine.addEventListener('panic', () => ui.keys.clear())

// Credits
$('about-btn').onclick = () => {
  const d = $('about'),
    full = $('licences')?.textContent
  d.replaceChildren(
    el('h3', { textContent: 'About Calliope' }),
    el('p', {
      textContent: `${FULL}, ${NAME} for short, is a band that plays while you sing. The Studio adds a piano and a loop machine. ${STANDALONE ? 'It runs entirely in this page. Your playing and your loops stay in it.' : 'It runs on this computer.'}${live ? ` When you talk to ${NAME}, what the microphone hears goes to a voice service at ${where}.` : ''}`,
    }),
    el('p', {
      textContent:
        'Concert grand: Salamander Grand Piano by Alexander Holm, used under Creative Commons Attribution 3.0. The other instruments and the hall: Ambient Town, MIT licence. Lettering: DM Sans, Libre Baskerville and Limelight, SIL Open Font License. Carols and tunes: public domain. The melody of O Holy Night follows the De La Salle Hymnal of 1913. Joy to the World and Hark! The Herald Angels Sing follow the Open Hymnal Project. Give My Regards to Broadway, Someone to Watch Over Me, Look for the Silver Lining and Embraceable You follow their printed scores of 1918, 1926, 1920 and 1930. Take Me Out to the Ball Game, Let Me Call You Sweetheart, Danny Boy, Auld Lang Syne and Happy Birthday to You follow scores printed in 1908, 1910, 1913, 1923 and 1924.',
    }),
    el('p', {
      textContent:
        'Keys: A to K play. Space records a loop. Enter plays and stops. Escape silences everything.',
    }),
    ...(full
      ? [
          el(
            'details',
            {},
            el('summary', { textContent: 'Full licences' }),
            el('pre', { textContent: full }),
          ),
        ]
      : []),
    el('div', { className: 'row' }, el('button', { textContent: 'Close', onclick: () => d.close() })),
  )
  d.showModal()
}

// Opening
// The first screen stays until the piano can really be heard, however slow the computer.
async function begin(pick = false) {
  const c = $('cover'),
    b = c.querySelector(pick ? '.pick' : 'button')
  if (c.dataset.busy) return
  c.dataset.busy = '1'
  b.textContent = 'Getting the band ready'
  try {
    await room.wake()
  } catch (e) {
    delete c.dataset.busy
    b.textContent = 'Try again'
    c.querySelector('.message').textContent = `The sound did not start. ${e.message}`
    return
  }
  c.classList.add('bye')
  setTimeout(() => (c.hidden = true), 1900)
  say(
    'kai',
    `Hi, I'm ${FULL}, but you can call me ${NAME}. Play something, then press Jam with ${NAME}, and I'll join in.`,
  )
  sing.show()
  if (pick) return sing.line(HELLO)
  const again = room.last
  await guard(() => sing.start(room.opener()))()
  if (room.playing)
    sing.line(`${again ? 'Welcome back.' : `Hi, I'm ${NAME}.`} ${sing.coming(room.lesson.song)}`)
}
// The curtain is down and the sign is lit. One tap flies the sign out and opens the curtain on a song that is already playing: one everybody knows, or the last one they sang. Pick a song opens it on the program.
const star = el('strong', { textContent: GIFT?.title ?? FULL })
star.style.setProperty('--letters', Math.max(4, star.textContent.length))
$('cover').replaceChildren(
  el('div', { className: 'curtain' }),
  el('div', { className: 'curtain right' }),
  el('div', { className: 'valance' }),
  el(
    'div',
    { className: 'sign' },
    el(
      'div',
      { className: 'board' },
      el('h1', {}, el('span', { textContent: GIFT?.above ?? 'Tonight, starring' }), ' ', star),
      el('p', {
        className: 'message',
        textContent: GIFT?.message ?? 'You sing, and the band plays with you.',
      }),
    ),
    el(
      'div',
      { className: 'ways' },
      el('button', { textContent: "Let's sing" }),
      el('button', {
        className: 'pick',
        textContent: 'Pick a song',
        onclick: (e) => {
          e.stopPropagation()
          begin(true)
        },
      }),
    ),
  ),
)
$('cover').hidden = false
$('app').inert = true
$('cover').onclick = () => begin()
tab('play')
press('view', 'music')
press('scope-mode', 'deep')
press('quantize', 'on')
drawSettings()
drawSound()
drawLoops()
drawTransport()
drawKeys()
drawHand()
$('save').disabled = true
$('type').classList.add('on')
room.wake().catch((e) => note(`The sound did not start: ${e.message}`))
if (ui.input === 'midi' && navigator.requestMIDIAccess) guard(connect)()
if (!STANDALONE)
  (async function health() {
    try {
      mate.status = await (await fetch('/api/health')).json()
      speech.local = mate.status.stt?.state === 'ready'
      speech.voiced = mate.status.tts?.state === 'ready'
    } catch {
      mate.status = { llm: { ok: false } }
      speech.local = speech.voiced = false
    }
    setTimeout(health, 15000)
  })()
requestAnimationFrame(frame)
globalThis.parlor = {
  room,
  engine,
  session,
  mate,
  speech,
  orb,
  ui,
  begin,
  sing,
  control: makeControl({ room, engine, mate, sing }),
}
