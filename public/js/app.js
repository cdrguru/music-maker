import { Engine } from './engine.js'
import { Session, colorOf, audible, label } from './session.js'
import { Controller } from './tools.js'
import { Agent } from './agent.js'
import { Band, ORDER, NAMES, JOBS } from './band.js'
import { vocalTurns } from './scheduler.js'
import { Voice } from './voice.js'
import { Roll } from './roll.js'
import { Keys } from './keys.js'
import { demoTake } from './demo.js'
import { INSTRUMENTS, ROLES, COLORS, STYLES } from './catalog.js'
import { rankChords, chordOf, chordAt } from './theory.js'
import { writeMidi } from './midifile.js'
import { newId } from './capture.js'

const $ = (id) => document.getElementById(id)
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props)
  n.append(...kids)
  return n
}
const engine = new Engine()
const session = new Session((a, o) => engine.accept(a, o))
const controller = new Controller(session, engine)
const agent = new Agent(controller)
const band = (agent.band = new Band(controller))
const voice = new Voice(engine, session)
const midi = { access: null, choice: '*' }
let octave = 60,
  toastTimer

const app = {
  session,
  engine,
  controller,
  agent,
  band,
  voice,
  midi,
  async wake() {
    try {
      await engine.startAudio()
    } catch (e) {
      toast(`Audio did not start: ${e.message}`)
    }
  },
  toast,
  select(id) {
    roll.sel = roll.sel === id ? roll.sel : id
    roll.picked.clear()
    drawTracks()
  },
  setFollow,
  // Buttons and the roll use the same edits as the bandmate.
  direct(ops) {
    try {
      return session.edit(ops)
    } catch (e) {
      toast(e.message)
    }
  },
  chordClicked(i) {
    askChord(session.arr.harmony.chords[i], i)
  },
}
const roll = new Roll($('roll'), app),
  keys = new Keys($('keys'), app)
window.musicmaker = app

function toast(t) {
  $('toast').textContent = t
  $('toast').classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 4200)
}
const guard =
  (f) =>
  async (...a) => {
    try {
      await f(...a)
    } catch (e) {
      toast(
        e.name === 'NotAllowedError'
          ? 'Permission was refused. Allow it in the address bar, then try again.'
          : e.message,
      )
    }
  }
function setFollow(on) {
  roll.follow = on
  $('follow').setAttribute('aria-pressed', on)
}

// Correct a chord in place, without a browser prompt that would stop the music.
function askChord(c, i) {
  document.querySelector('.chord-edit')?.remove()
  const input = el('input', {
      value: c.name === 'N.C.' ? '' : c.name,
      ariaLabel: `Chord ${i + 1}`,
      size: 7,
    }),
    box = el(
      'form',
      { className: 'chord-edit lesson' },
      el(
        'div',
        {},
        el('strong', { textContent: `Chord ${i + 1}` }),
        c.alternatives.length
          ? `It could also be ${c.alternatives.join(' or ')}.`
          : 'Type the chord you meant.',
      ),
      input,
      el('button', { textContent: 'Set chord', className: 'go' }),
      el('button', { type: 'button', textContent: 'Cancel', onclick: () => box.remove() }),
    )
  box.onsubmit = (e) => {
    e.preventDefault()
    if (app.direct([{ op: 'set_chord', chord_number: i + 1, name: input.value }])) box.remove()
  }
  input.style.color = '#18222d'
  input.style.background = '#fff'
  $('roll').parentElement.append(box)
  input.select()
}

// Tracks
const meters = new Map()
function drawTracks() {
  const { arr } = session,
    on = audible(arr),
    box = $('tracks')
  box.replaceChildren()
  meters.clear()
  const appendTrack = (id, name, kind, color, t, heard) => {
    const isTake = id === 'take',
      mute = isTake ? arr.takeMute : t.mute,
      solo = isTake ? arr.takeSolo : t.solo,
      gain = isTake ? arr.takeGain : t.gain
    const meter = el('i')
    meters.set(id, meter)
    const trackButton = (caption, tooltip, on, f) => {
      const b = el('button', {
        className: 'sq',
        textContent: caption,
        title: tooltip,
        ariaLabel: `${tooltip} ${name}`,
        onclick: f,
      })
      if (on !== null) b.setAttribute('aria-pressed', on)
      return b
    }
    const head = el(
      'div',
      { className: 't-head' },
      el('button', {
        className: 't-name',
        textContent: name,
        title: isTake ? 'Your take' : 'Choose this part to edit its notes',
        onclick: () => {
          roll.sel = roll.sel === id || isTake ? null : id
          roll.picked.clear()
          if (roll.sel) setFollow(false)
          drawTracks()
        },
      }),
      trackButton('M', 'Mute', mute, () => app.direct([{ op: 'mix', track: id, mute: !mute }])),
      trackButton('S', 'Solo', solo, () => app.direct([{ op: 'mix', track: id, solo: !solo }])),
    )
    if (!isTake)
      head.append(trackButton('✕', 'Remove', null, () => app.direct([{ op: 'remove_part', track: id }])))
    const level = el('input', {
      type: 'range',
      min: -30,
      max: 9,
      step: 1,
      value: gain,
      ariaLabel: `Level of ${name}`,
      title: 'Level',
      onchange: (e) => app.direct([{ op: 'mix', track: id, gain_db: +e.target.value }]),
    })
    const c = el(
      'div',
      { className: `track${roll.sel === id ? ' sel' : ''}${heard ? '' : ' quiet'}` },
      head,
      el('div', { className: 't-kind', textContent: kind }),
    )
    c.style.setProperty('--c', color)
    c.dataset.track = id
    if (t && t.kind !== 'audio') {
      const pick = el('select', {
        ariaLabel: `Instrument for ${name}`,
        onchange: (e) => app.direct([{ op: 'update_part', track: id, instrument: e.target.value }]),
      })
      for (const [k, v] of Object.entries(INSTRUMENTS))
        if ((v.role === 'drums') === (t.role === 'drums'))
          pick.append(el('option', { value: k, textContent: v.name, selected: k === t.instrument }))
      const style = el('select', {
        ariaLabel: `Style for ${name}`,
        onchange: (e) => app.direct([{ op: 'update_part', track: id, style: e.target.value }]),
      })
      if (!t.params.style)
        style.append(el('option', { value: '', textContent: 'Auto', selected: true, disabled: true }))
      for (const s of STYLES[t.role])
        style.append(
          el('option', { value: s, textContent: s.replace('_', ' '), selected: s === t.params.style }),
        )
      c.append(
        el('div', { className: 't-row' }, pick),
        el(
          'div',
          { className: 't-row' },
          style,
          trackButton('New version', 'Write a new version of', null, () =>
            app.direct([{ op: 'update_part', track: id, regenerate: true }]),
          ),
        ),
      )
      const pan = el('input', {
        type: 'range',
        min: -1,
        max: 1,
        step: 0.1,
        value: t.pan,
        title: 'Left or right',
        ariaLabel: `Pan of ${name}`,
        onchange: (e) => app.direct([{ op: 'mix', track: id, pan: +e.target.value }]),
      })
      pan.style.maxWidth = '64px'
      c.append(el('div', { className: 't-row' }, level, pan))
    } else c.append(el('div', { className: 't-row' }, level))
    c.append(el('div', { className: 'vu' }, meter))
    box.append(c)
  }
  if (!arr.take?.chart)
    appendTrack(
      'take',
      arr.take ? (arr.take.source === 'demo' ? 'Demo take' : 'Your take') : 'You',
      arr.take
        ? `${arr.take.notes.length} notes, ${arr.take.bars} bars, original timing kept`
        : 'Press Record, or play along',
      COLORS.take,
      null,
      on.take || !arr.take,
    )
  for (const t of arr.tracks) {
    const i = INSTRUMENTS[t.instrument]
    appendTrack(
      t.id,
      i.name,
      `${t.by ? `${t.by}. ` : ''}${i.kind[0].toUpperCase() + i.kind.slice(1)}, ${t.notes.length} notes`,
      colorOf(t),
      t,
      on.tracks.includes(t),
    )
  }
  for (const l of arr.loops)
    appendTrack(
      l.id,
      l.name,
      l.bpm !== arr.bpm
        ? `Silent: made at ${l.bpm} BPM`
        : l.silent
          ? 'Words for you to perform'
          : l.vocal
            ? `Synthetic voice, words by ${l.by ?? 'the bandmate'}`
            : 'Mic recording',
      colorOf(l),
      l,
      on.loops.includes(l),
    )
  const add = $('add-part')
  add.replaceChildren(el('option', { value: '', textContent: 'Add a part' }))
  for (const r of Object.keys(ROLES))
    add.append(
      el('option', {
        value: r,
        textContent: INSTRUMENTS[ROLES[r]].name,
        disabled: arr.tracks.some((t) => t.role === r),
      }),
    )
  add.disabled = !arr.take
  $('roll-hint').textContent =
    roll.sel && roll.sel !== 'take'
      ? 'Drag notes to move them, double-click to add, Delete to remove'
      : ''
}
function sync() {
  const { arr } = session
  if (roll.sel && !arr.tracks.some((t) => t.id === roll.sel)) roll.sel = null
  drawTracks()
  if (document.activeElement !== $('bpm')) $('bpm').value = arr.bpm
  $('bpb').value = arr.bpb
  if (arr.take) {
    controller.bars = arr.bars
    $('bars').value = arr.bars
  }
  $('tighten').setAttribute('aria-pressed', arr.quantize.on)
  $('tighten').disabled = !arr.take
  $('undo').disabled = !session.past.length
  $('redo').disabled = !session.future.length
  $('undo').title = session.past.length ? `Undo: ${session.past.at(-1).label}` : ''
  $('play').disabled = !arr.take && !arr.loops.length
  $('save').disabled = $('export').disabled = !arr.take && !arr.tracks.length
  $('now-take').textContent = arr.take
    ? `${arr.take.chart ? 'Chord chart' : arr.take.source === 'demo' ? 'Demo' : 'Yours'}, ${arr.take.bars} bars`
    : 'None yet'
  const k = arr.harmony.key
  $('now-key').textContent = k
    ? k.confidence < 0.55 && k.alternatives[0]
      ? `${k.name}, or ${k.alternatives[0]}`
      : k.name
    : 'Listening for it'
  if (arr.take || band.running) $('welcome').hidden = true
  const has = (r) => arr.tracks.some((t) => t.role === r)
  const ideas = !arr.take
    ? []
    : controller.lesson
      ? ['Restore the groove']
      : !arr.tracks.length
        ? ['Give me a warm upright bass and a light jazz drummer. Leave space for my right hand.']
        : !has('strings')
          ? [
              'Keep the bass, make the drums half as busy, and bring in soft strings on the last two bars.',
              'What did you play over the second chord? Show me slowly.',
            ]
          : arr.dropout
            ? ['Bring everyone back in']
            : [
                'Undo that',
                'A little softer',
                'Drop everyone out except me',
                'What did you play over the second chord? Show me slowly.',
              ]
  $('suggest').replaceChildren(
    ...ideas.map((t) => el('button', { textContent: t, onclick: () => agent.send(t) })),
  )
}
session.addEventListener('change', sync)
engine.addEventListener('lesson', () => {
  drawLesson()
  sync()
})
engine.addEventListener('transport', () => {
  $('metro').setAttribute('aria-pressed', engine.scheduler.metronome)
})

// Lessons
engine.addEventListener('phase', ({ detail: p }) => {
  const l = controller.lesson
  if (!l) return
  setTimeout(
    () => {
      if (controller.lesson !== l) return
      l.phase = p.type
      drawLesson()
    },
    Math.max(0, (p.startTime - engine.ctx.currentTime) * 1000),
  )
  if (p.type === 'turn') engine.listenForTurn(p)
})
engine.addEventListener('turn', ({ detail }) => {
  const r = controller.scoreTurn(detail.take)
  if (r) {
    say({ from: 'notes', text: r.text })
    voice.speak(r.text)
  }
})
function drawLesson() {
  const l = controller.lesson,
    box = $('lesson')
  box.hidden = !l
  if (!l) return
  box.classList.toggle('turn', l.phase === 'turn' || l.phase === 'count')
  $('lesson-phase').textContent = l.audition
    ? `Just the ${label(l.track).toLowerCase()}`
    : { listen: 'Listen', count: 'Get ready', turn: 'Your turn' }[l.phase]
  const where =
    l.chord?.name && l.chord_number ? `over ${l.chord.name}` : `bar ${l.from / session.arr.bpb + 1}`
  $('lesson-text').textContent = l.audition
    ? 'Nothing has been changed.'
    : l.result && l.phase === 'listen'
      ? l.result.text
      : `${label(l.track)} ${where}, ${l.speed * 100}% speed, same pitch. ${l.fingers.size ? `Numbers are ${l.hand}-hand fingers.` : ''}`
}

// Conversation
const FROM = {
  ...Object.fromEntries(ORDER.map((id) => [id, () => `${NAMES[id]}, on your subscription`])),
  model: () => agent.status.llm.label ?? 'AI',
  commands: () => 'Built-in command, no AI',
  notes: () => 'Read from the notes',
}
function say({ text, receipt, from, error, me, source, cancelled, stale }) {
  if (!text && !receipt) return
  const m = el('div', { className: `msg${me ? ' me' : ''}${error ? ' bad' : ''}` })
  if (text) m.append(text)
  if (receipt) m.append(el('span', { className: 'got', textContent: receipt }))
  const tag = me
    ? source === 'voice'
      ? 'You said'
      : ''
    : cancelled || stale || !from
      ? ''
      : FROM[from]()
  if (tag) m.append(el('small', { textContent: tag }))
  $('log').append(m)
  $('log').scrollTop = 1e9
  while ($('log').children.length > 80) $('log').firstChild.remove()
}
let thinking = 0
agent.addEventListener('user', ({ detail }) => {
  voice.interrupt()
  say({ me: true, text: detail.text, source: detail.source })
})
agent.addEventListener('thinking', ({ detail }) => {
  thinking = Math.max(0, thinking + (detail.on ? 1 : -1))
  drawListen()
})
agent.addEventListener('reply', ({ detail }) => {
  say(detail)
  if (detail.text && !detail.silent && !detail.cancelled) voice.speak(detail.text)
})
voice.addEventListener('heard', ({ detail }) =>
  agent.send(detail.text, { epoch: detail.epoch, source: 'voice' }),
)
voice.addEventListener('problem', ({ detail }) => toast(detail))
voice.addEventListener('dropped', ({ detail }) => toast(detail))
voice.addEventListener('state', drawListen)
function drawListen() {
  const s = voice.state,
    t = {
      off: 'Mic off',
      listening: 'Listening',
      hearing: 'Hearing you',
      transcribing: 'Working out the words',
      speaking: 'Speaking, mic paused',
    }[s],
    d = $('now-listen')
  d.textContent = thinking && s !== 'speaking' ? `Thinking${voice.handsFree ? ', mic on' : ''}` : t
  d.className = thinking || s === 'transcribing' || s === 'speaking' ? 'busy' : s === 'off' ? '' : 'on'
  $('hands').setAttribute('aria-pressed', voice.handsFree)
  $('hands').classList.toggle('live', voice.handsFree)
  $('hands').textContent = voice.handsFree ? 'Hands-free is on' : 'Hands-free'
  $('ptt').classList.toggle('live', voice.ptt)
}
// The band: who is in, who does what, and the rounds
const bandSave = () => localStorage.setItem('band', JSON.stringify({ on: band.on, jobs: band.jobs }))
try {
  const b = JSON.parse(localStorage.getItem('band'))
  if (b) {
    band.on = !!b.on
    for (const id of ORDER) if (b.jobs?.[id] in JOBS) band.jobs[id] = b.jobs[id]
  }
} catch {}
let rounds = []
async function loadRounds() {
  try {
    rounds = (await (await fetch('/api/sessions')).json())
      .filter((s) => s.round)
      .sort((a, b) => a.round.number - b.round.number || a.savedAt.localeCompare(b.savedAt))
  } catch {
    rounds = []
  }
  drawBand()
}
function drawBand() {
  $('band-on').checked = band.on
  $('band-btn').setAttribute('aria-pressed', band.on)
  $('band-list').replaceChildren(
    ...ORDER.map((id) => {
      const st = band.status[id],
        ok = st?.state === 'ready'
      const pick = el(
        'select',
        {
          ariaLabel: `Job for ${NAMES[id]}`,
          onchange: (e) => {
            band.jobs[id] = e.target.value
            bandSave()
            drawBand()
          },
        },
        ...Object.entries(JOBS).map(([k, v]) =>
          el('option', { value: k, textContent: v, selected: band.jobs[id] === k }),
        ),
      )
      return el(
        'div',
        { className: 'member' },
        el('strong', { textContent: NAMES[id] }),
        pick,
        el('span', {
          className: ok ? 'ok' : 'need',
          textContent: ok ? 'Ready' : (st?.note ?? (band.on ? 'Checking' : 'Not checked')),
        }),
      )
    }),
  )
  const done = new Set(rounds.filter((r) => r.round.counts).map((r) => r.round.lead)),
    lead = band.members().find((id) => !done.has(id)) ?? band.members()[0] ?? 'claude',
    out = band.missing(),
    go = $('round-go'),
    short = $('round-short')
  go.textContent = band.running ? 'Stop this round' : `Start ${NAMES[lead]}'s round`
  go.dataset.lead = lead
  go.disabled = !band.on || (!band.running && out.length > 0)
  short.hidden = !band.on || !out.length || out.includes(lead) || !!band.running
  short.textContent = `Rehearse without ${out.map((x) => NAMES[x]).join(' and ')} (does not count)`
  const win = localStorage.getItem('winner')
  $('rounds').replaceChildren(
    ...rounds.map((r) =>
      el(
        'div',
        { className: `round${win === r.id ? ' won' : ''}` },
        el(
          'div',
          {},
          el('strong', { textContent: r.round.title }),
          el('span', {
            textContent: `Led by ${NAMES[r.round.lead]}. ${Object.entries(r.round.credits)
              .map(([n, p]) => `${n}: ${p.join(', ')}`)
              .join('. ')}.${r.round.counts ? '' : ` Rehearsal: ${r.round.why}`}`,
          }),
        ),
        el('button', {
          textContent: 'Play',
          onclick: guard(async () => {
            await openSession(r.id)
            $('band').close()
            await controller.play()
          }),
        }),
        el('button', {
          textContent: win === r.id ? 'Winner' : 'Pick as winner',
          disabled: !r.round.counts,
          onclick: () => {
            localStorage.setItem('winner', win === r.id ? '' : r.id)
            drawBand()
          },
        }),
      ),
    ),
  )
}
const startRound = guard(async (lead, short) => {
  $('band').close()
  voice.interrupt()
  try {
    await band.round(lead, { number: ORDER.indexOf(lead) + 1, theme: $('theme').value.trim(), short })
  } catch (e) {
    say({ error: true, text: e.name === 'AbortError' ? 'The round was stopped.' : e.message })
  }
})
$('band-btn').onclick = () => {
  if (band.on) band.refresh()
  loadRounds()
  $('band').showModal()
}
$('band-on').onchange = (e) => {
  agent.cancel()
  band.on = e.target.checked
  if (band.on) agent.forceLocal = $('force-local').checked = false
  if (band.on) band.refresh()
  bandSave()
  drawBand()
  drawAi()
}
$('band-check').onclick = () => band.refresh(true)
$('round-go').onclick = () =>
  band.running ? agent.cancel() : startRound($('round-go').dataset.lead, false)
$('round-short').onclick = () => startRound($('round-go').dataset.lead, true)
band.addEventListener('status', drawBand)
band.addEventListener('round', ({ detail: d }) => {
  if (d.done) return drawBand()
  say(
    d.busy
      ? { text: d.text }
      : { from: d.who, text: d.title ? `${d.title}. ${d.text}` : d.text, error: d.error },
  )
})
band.addEventListener(
  'finished',
  guard(async ({ detail }) => {
    await saveSession()
    await loadRounds()
    say({
      text: detail.counts
        ? `Round ${detail.number} is finished and saved.`
        : `Saved as a rehearsal. ${detail.why}`,
    })
  }),
)
const quiet = () => {
  voice.interrupt()
  agent.cancel()
}
$('ask').onsubmit = (e) => {
  e.preventDefault()
  const t = $('say').value
  $('say').value = ''
  $('say').blur()
  agent.send(t)
}
$('hands').onclick = guard(async () => {
  await voice.setHandsFree(!voice.handsFree)
  listDevices()
})
const pttDown = guard(async () => {
    if (!voice.ptt) await voice.pushStart()
  }),
  pttUp = () => voice.pushEnd()
$('ptt').onpointerdown = (e) => {
  $('ptt').setPointerCapture(e.pointerId)
  pttDown()
}
$('ptt').onpointerup = $('ptt').onpointercancel = pttUp
$('hush').onclick = quiet
$('mute-voice').onclick = () => {
  voice.muted = !voice.muted
  if (voice.muted) voice.interrupt()
  $('mute-voice').setAttribute('aria-pressed', voice.muted)
}
$('fold').onclick = () => {
  const f = document.body.classList.toggle('folded')
  $('fold').textContent = f ? 'Show' : 'Hide'
  $('fold').setAttribute('aria-expanded', !f)
}

// Transport
const doRecord = guard(async () => {
    $('welcome').hidden = true
    connectMidi()
    await controller.record()
    setFollow(true)
  }),
  doPlay = guard(() => controller.play()),
  doStop = () => {
    down.clear()
    controller.panic()
    voice.interrupt()
    agent.cancel()
  }
controller.onRecorded = (t) => {
  if (!t) return toast('I did not hear any notes, so nothing was recorded.')
  if (t.bars === 4 && !session.arr.tracks.length) {
    const band = app.direct(['bass', 'drums'].map((role) => ({ op: 'add_part', role })))
    if (band) toast('Bass and drums join next bar. Type "drop the drums" to mute the kit.')
  } else toast('Got it. Your take is looping.')
}
$('record').onclick = doRecord
$('play').onclick = doPlay
$('stop').onclick = doStop
$('panic').onclick = () => {
  voice.interrupt()
  agent.cancel()
  controller.panic()
}
$('demo').onclick = guard(async () => {
  connectMidi()
  await controller.loadTake(demoTake())
  setFollow(true)
  say({ text: 'This is the demo take, looping at 90. Ask for a band, or play along.' })
})
$('own').onclick = guard(async () => {
  $('welcome').hidden = true
  await engine.startAudio()
  await connectMidi()
  toast('Play to warm up. Press Record when you are ready for the count-in.')
})
$('restore').onclick = guard(() => controller.restore())
$('undo').onclick = () => session.undo()
$('redo').onclick = () => session.redo()
$('bpm').onchange = (e) => {
  if (!app.direct([{ op: 'set_tempo', bpm: e.target.value }])) e.target.value = session.arr.bpm
}
$('bpb').onchange = (e) => {
  if (session.arr.take) {
    toast('The meter is set for your next take. This one stays as you played it.')
    nextMeter = +e.target.value
  } else {
    session.arr = { ...session.arr, bpb: +e.target.value }
    engine.arr = session.arr
  }
}
let nextMeter = null
const plainRecord = controller.record.bind(controller)
controller.record = async () => {
  if (nextMeter && !engine.scheduler.rec) {
    const a = session.arr
    const kept = { ...a, bpb: nextMeter, take: null, tracks: a.tracks.map((t) => ({ ...t })) }
    nextMeter = null
    engine.stop()
    session.commit(kept, { label: 'New meter' })
  }
  return plainRecord()
}
$('bars').onchange = (e) => {
  controller.bars = +e.target.value
}
$('metro').onclick = () => {
  engine.scheduler.metronome = !engine.scheduler.metronome
  engine.emit('transport', {})
}
$('tighten').onclick = () =>
  app.direct([{ op: 'set_quantize', on: !session.arr.quantize.on, grid: session.arr.quantize.grid }])
$('follow').onclick = () => setFollow(!roll.follow)
$('add-part').onchange = (e) => {
  if (e.target.value) app.direct([{ op: 'add_part', role: e.target.value }])
}
$('add-loop').onclick = guard(async () => {
  if (!engine.input) {
    $('devices').showModal()
    throw Error('Choose a mic or audio interface under Musical input first.')
  }
  engine.recordLoop((l) => {
    const a = structuredClone(session.arr)
    a.loops.push(l)
    a.form?.forEach((s) => s.parts.push(l.id))
    session.commit(a, { label: 'Mic loop recorded' })
    toast('Mic loop added.')
  })
  toast('The loop records on the next pass from the top.')
})

// Computer keys
const MAP = {
    a: 0,
    w: 1,
    s: 2,
    e: 3,
    d: 4,
    f: 5,
    t: 6,
    g: 7,
    y: 8,
    h: 9,
    u: 10,
    j: 11,
    k: 12,
    o: 13,
    l: 14,
    p: 15,
  },
  down = new Map()
const typing = (e) =>
  (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) &&
    e.target.type !== 'range' &&
    e.target.type !== 'checkbox') ||
  document.querySelector('dialog[open]')
addEventListener('keydown', async (e) => {
  if (e.key === 'Escape') {
    quiet()
    return
  }
  if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'Shift') return engine.pedal('computer', true, e.timeStamp)
  if (e.repeat) {
    if (e.key === ' ') e.preventDefault()
    return
  }
  const k = e.key.toLowerCase()
  if (k === ' ') {
    e.preventDefault()
    engine.scheduler.playing ? doStop() : session.arr.take && doPlay()
  } else if (k === 'z') octave = Math.max(24, octave - 12)
  else if (k === 'x') octave = Math.min(84, octave + 12)
  else if (k === 'v') pttDown()
  else if (k === 'r') doRecord()
  else if (k in MAP) {
    const p = octave + MAP[k]
    down.set(e.code, p)
    await app.wake()
    if (down.get(e.code) === p) engine.liveOn(`computer:${e.code}`, p, 84, e.timeStamp)
  }
})
addEventListener('keyup', (e) => {
  if (e.key === 'Shift') engine.pedal('computer', false, e.timeStamp)
  if (e.key.toLowerCase() === 'v') pttUp()
  if (down.delete(e.code)) engine.liveOff(`computer:${e.code}`, e.timeStamp)
})
addEventListener('blur', () => {
  engine.releaseDevice('computer')
  down.clear()
  pttUp()
})

// MIDI
async function connectMidi() {
  if (midi.access) return
  if (!navigator.requestMIDIAccess) {
    chip('st-midi', 'warn', 'MIDI needs Chrome')
    return
  }
  try {
    midi.access = await navigator.requestMIDIAccess({ sysex: false })
  } catch {
    chip('st-midi', 'warn', 'MIDI not allowed')
    $('midi-note').textContent =
      'MIDI permission was refused. Allow it from the icon in the address bar, then press Connect MIDI.'
    return
  }
  midi.access.onstatechange = (e) => {
    if (e.port.type !== 'input') return
    if (e.port.state === 'disconnected') {
      engine.releaseDevice(e.port.id)
      toast(`${e.port.name} was unplugged. Its notes were released.`)
    }
    listMidi()
  }
  listMidi()
}
function listMidi() {
  const ins = [...midi.access.inputs.values()].filter((i) => i.state === 'connected'),
    s = $('midi-in')
  s.replaceChildren(
    el('option', { value: '*', textContent: 'All connected keyboards' }),
    ...ins.map((i) => el('option', { value: i.id, textContent: i.name })),
  )
  s.value = midi.choice
  if (!s.value) s.value = '*'
  for (const i of midi.access.inputs.values()) i.onmidimessage = (e) => onMidi(i, e)
  chip(
    'st-midi',
    ins.length ? 'ok' : '',
    ins.length ? (ins.length === 1 ? ins[0].name : `${ins.length} keyboards`) : 'No keyboard',
  )
  $('midi-note').textContent = ins.length
    ? 'Play a key to see it light up.'
    : 'Plug in your keyboard and it appears here by itself.'
}
function onMidi(port, e) {
  if (midi.choice !== '*' && midi.choice !== port.id) return
  const [st, a, b] = e.data,
    type = st & 0xf0,
    key = `${port.id}:${st & 15}:${a}`
  if (type === 0x90 && b > 0) {
    if (!engine.ctx) return void app.wake()
    engine.liveOn(key, a, b, e.timeStamp)
  } else if (type === 0x80 || type === 0x90) engine.liveOff(key, e.timeStamp)
  else if (type === 0xb0 && a === 64) engine.pedal(port.id, b >= 64, e.timeStamp)
  else if (type === 0xb0 && (a === 123 || a === 120)) engine.releaseDevice(port.id)
}
function chip(id, cls, text) {
  const c = $(id)
  c.className = `chip ${cls}`
  c.lastElementChild.textContent = text
  c.title = text
}

// Devices
async function listDevices() {
  const all = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? []
  const fill = (id, kind, first) => {
    const s = $(id),
      v = s.value
    s.replaceChildren(
      el('option', { value: first[0], textContent: first[1] }),
      ...all
        .filter((d) => d.kind === kind && d.deviceId && d.deviceId !== 'default')
        .map((d, i) =>
          el('option', {
            value: d.deviceId,
            textContent: d.label || `Input ${i + 1} (name appears after you allow the mic)`,
          }),
        ),
    )
    s.value = v
    if (s.selectedIndex < 0) s.selectedIndex = 0
  }
  fill('cmd-mic', 'audioinput', ['', 'Mac default input'])
  fill('loop-in', 'audioinput', ['', 'Off'])
  if (!('setSinkId' in AudioContext.prototype)) {
    $('audio-out').disabled = true
    $('out-note').textContent =
      'This browser cannot choose an output. Pick your headphones in macOS Sound settings.'
  } else fill('audio-out', 'audiooutput', ['default', 'Mac sound output'])
}
navigator.mediaDevices?.addEventListener('devicechange', () => {
  listDevices()
  if (engine.input && engine.input.stream.getAudioTracks()[0].readyState === 'ended') {
    engine.closeInput()
    $('loop-in').value = ''
    toast('The loop input was unplugged.')
  }
})
for (const b of document.querySelectorAll('[data-open]'))
  b.onclick = () => {
    listDevices()
    refresh()
    $('devices').showModal()
  }
$('midi-connect').onclick = guard(connectMidi)
$('midi-in').onchange = (e) => {
  for (const i of midi.access?.inputs.values() ?? []) engine.releaseDevice(i.id)
  midi.choice = e.target.value
}
$('live-ins').append(
  ...Object.entries(INSTRUMENTS)
    .filter(([, v]) => v.role !== 'drums')
    .map(([k, v]) => el('option', { value: k, textContent: v.name })),
)
$('live-ins').onchange = (e) => engine.setLiveInstrument(e.target.value)
$('audio-out').onchange = guard(async (e) => {
  await engine.startAudio()
  await engine.setOutput(e.target.value)
})
$('cmd-mic').onchange = guard(async (e) => {
  voice.deviceId = e.target.value || null
  if (voice.stream) {
    const h = voice.handsFree
    voice.close()
    if (h) await voice.setHandsFree(true)
  }
})
$('loop-in').onchange = guard(async (e) => {
  $('monitor').checked = false
  if (!e.target.value) return engine.closeInput()
  await engine.startAudio()
  await engine.openInput(e.target.value)
  listDevices()
})
$('monitor').onchange = (e) => engine.monitor(e.target.checked)
$('force-local').onchange = (e) => {
  agent.forceLocal = e.target.checked
  if (agent.forceLocal) {
    agent.cancel()
    band.on = false
    bandSave()
    drawBand()
    agent.cloudOk = $('cloud-ok').checked = false
  }
  drawAi()
}
$('cloud-ok').onchange = (e) => {
  agent.cloudOk = e.target.checked
  if (!agent.cloudOk) agent.cancel()
  drawAi()
}
$('recheck').onclick = () => refresh()
async function refresh() {
  try {
    agent.status = await (await fetch('/api/health')).json()
  } catch {
    agent.status = {
      llm: { ok: false, why: 'The local server stopped. Open MusicMaker again.' },
      stt: { state: 'failed' },
      tts: { state: 'failed' },
    }
  }
  drawAi()
}
function drawAi() {
  const { llm, stt, tts } = agent.status,
    on = agent.mode === 'model'
  $('talk-title').textContent = band.on ? 'The band' : 'Bandmate'
  chip(
    'st-ai',
    on || band.on ? 'ok' : 'warn',
    band.on ? 'Band partners' : on ? llm.label : 'Built-in commands',
  )
  $('mode').textContent = band.on
    ? band
        .members()
        .map((id) => NAMES[id])
        .join(', ')
    : on
      ? `${llm.label} is connected`
      : 'Built-in commands, no AI'
  $('ai-note').textContent = band.on
    ? 'Band partners are enabled. Requests can go to external providers.'
    : on
      ? `${llm.label} (${llm.model}) is answering.${llm.cloud ? '' : ' It runs on this Mac and nothing is sent out.'}`
      : `No AI is connected${agent.forceLocal ? ' because you turned it off' : llm.why ? `: ${llm.why}` : ''}. A small set of built-in commands still works, and is labelled as such.`
  $('cloud-row').hidden = !llm.cloud || agent.forceLocal || band.on
  $('cloud-text').textContent =
    `Allow ${llm.host}. Your messages, chord names, part settings and recent requests would leave this Mac. Audio never does. The provider may charge you.`
  const w = { ready: 'ready', loading: 'still loading', off: 'not installed', failed: 'not working' }
  $('speech-note').textContent =
    `Listening is ${w[stt?.state]}. Spoken replies are ${w[tts?.state]}. Both run on this Mac.${stt?.detail ? ` ${stt.detail}` : ''}`
}

// Save, open, export
$('save').onclick = guard(() => saveSession())
async function saveSession() {
  if (session.name === 'Untitled jam')
    session.name = `${
      session.arr.harmony.chords
        .slice(0, 2)
        .map((c) => c.name)
        .join(' ') || 'Jam'
    }, ${new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
  for (const l of session.arr.loops) {
    const b = engine.buffers.get(l.id)
    if (b && !saved.has(`${session.id}/${l.id}`)) {
      await put(`/api/sessions/${session.id}/audio/${l.id}`, b.getChannelData(0).slice().buffer)
      saved.add(`${session.id}/${l.id}`)
    }
  }
  await put(`/api/sessions/${session.id}`, JSON.stringify(session.serialize()))
  toast(`Saved on this Mac as "${session.name}".`)
}
const saved = new Set()
async function put(url, body) {
  const r = await fetch(url, { method: 'PUT', body })
  if (!r.ok) throw Error((await r.json()).error)
}
$('open').onclick = guard(async () => {
  const list = await (await fetch('/api/sessions')).json()
  $('session-list').replaceChildren(
    ...(list.length
      ? list.map((s) =>
          el(
            'button',
            {
              onclick: guard(async () => {
                await openSession(s.id)
                $('sessions').close()
              }),
            },
            s.name,
            el('small', {
              textContent: `${s.bpm} BPM, ${s.parts} parts, saved ${new Date(s.savedAt).toLocaleString()}`,
            }),
          ),
        )
      : [el('p', { textContent: 'Nothing saved yet. Press Save during a jam.' })]),
  )
  $('sessions').showModal()
})
async function openSession(id) {
  const r = await fetch(`/api/sessions/${id}`),
    d = await r.json()
  if (!r.ok) throw Error(d.error)
  await engine.startAudio()
  const bufs = await Promise.all(
    (d.arr.loops ?? []).map(async (l) => {
      const a = await fetch(`/api/sessions/${id}/audio/${l.id}`)
      if (!a.ok) throw Error(`The mic loop "${l.name}" is missing from this session.`)
      return [l, new Float32Array(await a.arrayBuffer())]
    }),
  )
  controller.setLesson(null)
  engine.stop()
  for (const [l, pcm] of bufs) {
    engine.addBuffer(l.id, pcm, l.rate)
    saved.add(`${id}/${l.id}`)
  }
  session.load(d)
  toast(`Opened "${d.name}". Press Play.`)
}
app.openSession = openSession
export function exportParts() {
  const { arr } = session,
    parts = []
  if (arr.take?.notes.length)
    parts.push({
      file: 'your-take',
      name: 'Your take',
      instrument: 'piano',
      notes: arr.take.notes,
      pedal: arr.take.pedal,
    })
  for (const t of arr.tracks)
    parts.push({
      file: t.id,
      name: INSTRUMENTS[t.instrument].name,
      instrument: t.instrument,
      drums: t.role === 'drums',
      notes: t.notes,
    })
  return [
    ...parts.map((p) => ({ name: `${p.file}.mid`, bytes: writeMidi([p], arr) })),
    ...(parts.length > 1 ? [{ name: 'all-parts.mid', bytes: writeMidi(parts, arr) }] : []),
  ]
}
$('export').onclick = async () => {
  const f = exportParts()
  for (const x of f) {
    const a = el('a', {
      href: URL.createObjectURL(new Blob([x.bytes], { type: 'audio/midi' })),
      download: x.name,
    })
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    await new Promise((r) => setTimeout(r, 150))
  }
  toast(`${f.length} MIDI files are in your Downloads folder: ${f.map((x) => x.name).join(', ')}.`)
}

// Drawing
let slow = 0
function frame() {
  const now = engine.ctx?.currentTime ?? 0,
    heard = now - engine.latency,
    s = engine.scheduler,
    pos = s.position(heard),
    { arr } = session
  const live = engine.visual.filter((v) => v.on <= heard && v.off > heard),
    lit = new Map(),
    targets = new Map(),
    l = controller.lesson
  for (const v of live) {
    const t = arr.tracks.find((q) => q.id === v.track)
    if (t?.role !== 'drums') lit.set(v.pitch, v.track === 'take' ? '#d9a94f' : t ? colorOf(t) : '#888')
  }
  for (const a of engine.active.values()) lit.set(a.pitch, COLORS.take)
  if (l && l.track.role !== 'drums')
    for (const n of l.notes)
      if (!targets.has(n.pitch))
        targets.set(n.pitch, { color: colorOf(l.track), finger: l.fingers.get(n.id) })
  roll.draw(pos, live)
  keys.draw(lit, targets, octave, arr.harmony.key?.flats ?? true)
  $('position').textContent = !pos
    ? '1.1'
    : pos.countIn
      ? `-${pos.countIn}`
      : `${Math.floor(pos.inLoop / arr.bpb) + 1}.${Math.floor(pos.inLoop % arr.bpb) + 1}`
  $('record').classList.toggle('on', !!pos?.recording)
  $('record').lastElementChild.textContent = pos?.recording ? 'Finish at bar' : 'Record'
  const held = [...engine.active.values()].map((a) => ({ pitch: a.pitch, start: 0, dur: 1, vel: 80 })),
    cur = pos && !pos.recording ? chordAt(arr.harmony.chords, pos.inLoop) : null
  let name = cur?.name ?? (arr.take ? arr.harmony.chords[0]?.name : 'Play'),
    note = cur
      ? cur.corrected
        ? 'Set by you'
        : cur.confidence >= 0.7
          ? 'Clear'
          : cur.alternatives[0]
            ? `Could be ${cur.alternatives[0]}`
            : 'A guess'
      : arr.take
        ? 'First chord'
        : 'Chords appear as you play'
  if (held.length >= 3 && new Set(held.map((h) => h.pitch % 12)).size >= 3) {
    const r = rankChords(held, 0, 1)[0]
    name = chordOf(r.root, r.quality, arr.harmony.key?.flats ?? true).name
    note = 'In your hands'
  }
  if ($('chord').textContent !== name) $('chord').textContent = name
  if ($('chord-note').textContent !== note) $('chord-note').textContent = note
  const voc =
      pos && !pos.recording && !l
        ? vocalTurns(audible(arr).loops, Math.max(0, pos.pass ?? 0), arr.form)[0]
        : null,
    line =
      voc?.loop.lines[
        Math.floor((voc.into * arr.bars * arr.bpb + pos.inLoop) / (arr.bpb * voc.loop.barsPerLine))
      ] ?? '',
    box = $('lyric')
  if (box.dataset.line !== line) {
    box.dataset.line = line
    box.hidden = !line
    box.replaceChildren(
      line,
      el('small', { textContent: voc ? `${voc.loop.name}${voc.loop.silent ? ', your turn' : ''}` : '' }),
    )
  }
  if (arr.form && pos?.pass >= 0) {
    const i = pos.pass % arr.form.length,
      t = `${arr.form[i].name}, ${i + 1} of ${arr.form.length}`
    if ($('now-take').textContent !== t) $('now-take').textContent = t
  }
  const q = s.queued.at(-1),
    nx = $('now-next'),
    txt = pos?.recording
      ? pos.countIn
        ? 'Recording starts after the count'
        : `Loops after bar ${s.rec.endBeat / arr.bpb}`
      : q
        ? `${session.log.at(-1)?.label ?? 'Change'}, in ${Math.max(1, Math.ceil(q.beat - pos.beat))}`
        : engine.loopJob && !engine.loopJob.cancelled
          ? 'Mic loop records from the top'
          : 'Nothing queued'
  if (nx.textContent !== txt) {
    nx.textContent = txt
    nx.title = txt
  }
  nx.parentElement.classList.toggle('on', txt !== 'Nothing queued')
  for (const [id, i] of meters)
    i.style.transform = `scaleX(${Math.min(1, (engine.level(id) + (id === 'take' ? engine.level('live') : 0)) * 6)})`
  if (slow++ % 6 === 0) {
    $('mic-level').value = voice.stream ? (voice.level ?? 0) : 0
    $('loop-level').value = engine.inputLevel()
    if (slow % 60 === 1) {
      chip('st-audio', engine.running ? 'ok' : '', engine.running ? 'Audio on' : 'Audio off')
      $('latency').textContent = engine.running
        ? `Output delay is about ${Math.round((engine.latency + engine.ctx.baseLatency) * 1000)} ms.`
        : ''
    }
  }
  requestAnimationFrame(frame)
}
app.exportParts = exportParts
void newId
sync()
refresh()
if (band.on) band.refresh()
loadRounds()
setInterval(() => {
  if (
    agent.status.stt?.state === 'loading' ||
    agent.status.tts?.state === 'loading' ||
    !agent.status.llm.ok
  )
    refresh()
}, 5000)
listDevices()
frame()
