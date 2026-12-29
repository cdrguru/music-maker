// What does an iPhone do to the music while Kai's live voice is on? Two microphone settings, then silent mode.
// The phone cannot measure its own loudspeaker, so the person says what they heard and the page logs the rest.
import { render } from './music.js'
import { LiveVoice } from '../../public/live/live.js'

const app = document.getElementById('app'),
  code = new URLSearchParams(location.hash.slice(1)).get('k') ?? ''
const session = navigator.audioSession
const WAYS = [
  { id: 'A', type: 'auto', mic: {} },
  {
    id: 'B',
    type: 'play-and-record',
    mic: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  },
]
const DURING = ['It stayed as loud', 'It got quieter', 'It stopped', 'I could not tell'],
  AFTER = ['Yes, just as loud', 'No, it is quieter', 'There is no music', 'I could not tell']
const results = []
let audio = null,
  screenLock = 'not asked'

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props)
  n.append(...kids)
  return n
}
const show = (...kids) => {
  app.replaceChildren(...kids)
  scrollTo(0, 0)
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
function setSession(type) {
  if (!session) return 'not supported'
  try {
    session.type = type
    return session.type
  } catch (e) {
    return e.name
  }
}
async function keepAwake() {
  if (!navigator.wakeLock) return void (screenLock = 'not supported')
  try {
    await navigator.wakeLock.request('screen')
    screenLock = 'ok'
  } catch (e) {
    screenLock = e.name
  }
}

// Must be called straight from a tap, so the context is allowed to start.
function startMusic(type) {
  stopMusic()
  const got = setSession(type),
    ctx = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)()
  const log = [],
    t0 = performance.now(),
    note = (text) => log.push(`${((performance.now() - t0) / 1000).toFixed(1)}s ${text}`)
  ctx.onstatechange = () => note(`audio ${ctx.state}`)
  const loops = render(),
    start = ctx.currentTime + 0.15,
    full = { band: 0.6, flute: 1.5, bells: 1.1 },
    level = { band: 0.6, flute: 0, bells: 0 },
    gain = {}
  const master = ctx.createGain()
  master.connect(ctx.destination)
  for (const id of Object.keys(full)) {
    const b = ctx.createBuffer(1, loops[id].length, loops.rate)
    b.copyToChannel(loops[id], 0)
    const s = ctx.createBufferSource()
    s.buffer = b
    s.loop = true
    gain[id] = ctx.createGain()
    gain[id].gain.value = level[id]
    s.connect(gain[id]).connect(master)
    s.start(start)
  }
  ctx.resume().catch((e) => note(`resume ${e.name}`))
  // The audio clock falling behind the wall clock means the music really paused.
  let wall0 = performance.now(),
    audio0 = ctx.currentTime,
    lost = 0
  const timer = setInterval(() => {
    const wall = performance.now(),
      now = ctx.currentTime,
      gap = (wall - wall0) / 1000 - (now - audio0)
    if (gap > 0.15) {
      lost += gap
      note(`music clock lost ${gap.toFixed(2)}s`)
    }
    wall0 = wall
    audio0 = now
  }, 250)
  const act = (name, a) => {
    if (name === 'transport') {
      master.gain.setTargetAtTime(a.action === 'stop' ? 0 : 1, ctx.currentTime, 0.1)
      return { changes: [a.action === 'stop' ? 'Stopped' : 'Playing'] }
    }
    const ids = a.part === 'everyone' ? Object.keys(full) : [a.part]
    for (const id of ids) {
      if (!gain[id]) throw Error(`There is no ${id} here.`)
      level[id] = {
        on: full[id],
        off: 0,
        softer: level[id] * 0.55,
        louder: Math.min(1.8, (level[id] || full[id] / 2) * 1.5),
      }[a.action]
      gain[id].gain.setTargetAtTime(level[id], ctx.currentTime, 0.3)
    }
    return { changes: ids.map((id) => `${id} ${a.action}`) }
  }
  return (audio = {
    ctx,
    got,
    log,
    note,
    timer,
    act,
    lost: () => lost,
    playing: () => Object.keys(level).filter((id) => level[id] > 0),
  })
}
function stopMusic() {
  if (!audio) return
  clearInterval(audio.timer)
  audio.ctx.onstatechange = null
  audio.ctx.close().catch(() => {})
  audio = null
}

function welcome() {
  const problem =
    !isSecureContext || !navigator.mediaDevices
      ? 'This page needs its https address to use the microphone. Open it in Safari.'
      : !code
        ? 'This link is missing its last part. Open the full link again.'
        : ''
  show(
    el('h1', { textContent: 'Talk to Kai while the music plays' }),
    el('p', {
      textContent: 'Turn the volume up to where you would enjoy it, and take off any headphones.',
    }),
    el('p', {
      textContent: 'You will hear a carol and ask Kai for a flute, twice. It takes about two minutes.',
    }),
    el('p', {
      className: 'soft',
      textContent:
        'When the phone asks for the microphone, tap Allow. While Kai is listening, what you say goes to Microsoft Azure so she can answer.',
    }),
    problem
      ? el('p', { className: 'say', textContent: problem })
      : el('button', {
          className: 'main',
          textContent: 'Start',
          onclick: () => {
            keepAwake()
            way(0)
          },
        }),
  )
}

function way(i) {
  const w = WAYS[i],
    step = el('p', { className: 'step', textContent: `Try ${i + 1} of ${WAYS.length}` })
  show(
    step,
    el('h1', { textContent: 'First, start the music' }),
    el('button', {
      className: 'main',
      textContent: 'Play the music',
      onclick: () => talk(i, w, startMusic(w.type), step),
    }),
  )
}

function talk(i, w, a, step) {
  const words = el('p', { id: 'words' }),
    orb = el('button', { id: 'orb', textContent: 'Tap for Kai' }),
    title = el('h1', { textContent: 'Notice how loud the music is' }),
    lead = el('p', { textContent: 'Then tap the circle. Does the music change when it turns gold?' }),
    say = el('p', { className: 'say' })
  const done = el('button', { className: 'main', textContent: 'I am done talking', hidden: true }),
    r = { way: w.id, asked: w.type, got: a.got, heard: '', said: '', tools: [], problem: '' }
  const live = new LiveVoice({
    code,
    profile: 'test',
    mic: w.mic,
    act: async (n, args) => a.act(n, args),
    state: () => ({ playing: a.playing() }),
  })
  let tapped = 0,
    lastHeard = 0,
    ended = false
  const label = {
    off: 'Tap for Kai',
    connecting: 'Waking up',
    listening: 'Listening',
    thinking: 'One moment',
    talking: 'Kai',
  }
  live.addEventListener('state', ({ detail }) => {
    orb.className = ['off', 'connecting'].includes(detail.state) ? '' : 'live'
    orb.textContent = label[detail.state]
    if (detail.state === 'listening' && !r.connect) {
      r.connect = ((performance.now() - tapped) / 1000).toFixed(1)
      a.note(`connected, sound setting ${session?.type ?? 'none'}`)
      title.textContent = 'Now say'
      lead.textContent = ''
      say.textContent = 'Kai, bring in the flute'
      done.hidden = false
    }
  })
  live.addEventListener('heard', ({ detail }) => {
    lastHeard = performance.now()
    r.heard = `${r.heard}`
    r.turn = detail.text
    words.textContent = detail.text
  })
  live.addEventListener('said', ({ detail }) => {
    if (r.turn) {
      r.heard += `${r.heard ? ' / ' : ''}${r.turn}`
      r.turn = ''
    }
    r.said += detail.text
  })
  live.addEventListener('tool', ({ detail }) => {
    const s = ((performance.now() - lastHeard) / 1000).toFixed(1)
    r.tools.push(`${detail.name} ${Object.values(detail.args).join(' ')} (${s}s)`)
    a.note(`did ${detail.name} ${Object.values(detail.args).join(' ')}`)
    title.textContent = `Done: ${(detail.result.changes ?? ['it did not work']).join(', ')}`
    lead.textContent = 'Can you hear the difference?'
    say.textContent = 'Try: add some bells. Make it softer. Take the flute out.'
  })
  live.addEventListener('trouble', ({ detail }) => {
    r.problem = detail.code ?? detail.text
  })
  live.addEventListener('problem', ({ detail }) => {
    r.problem = `${detail.text} ${detail.error ?? ''}`
    words.textContent = detail.text
    done.hidden = false
  })
  orb.onclick = () => {
    if (live.state !== 'off' || ended) return
    tapped = performance.now()
    live.open().catch(() => {})
  }
  done.onclick = async () => {
    if (ended) return
    ended = true
    if (r.turn) r.heard += `${r.heard ? ' / ' : ''}${r.turn}`
    live.close()
    a.note('microphone off')
    a.note(`set to ${setSession('playback')}`)
    show(
      step,
      el('h1', { textContent: 'Listen for a moment' }),
      el('p', { textContent: 'Kai has stopped listening. Next: is the music as loud as at the start?' }),
    )
    await wait(3000)
    ask(step, 'When the circle turned gold, what did the music do?', DURING, (x) => {
      r.during = x
      ask(step, 'Is it as loud now as at the start?', AFTER, (y) => {
        r.after = y
        Object.assign(r, { lost: a.lost().toFixed(1), audio: a.ctx.state, log: a.log.slice(0, 16) })
        results.push(r)
        stopMusic()
        i + 1 < WAYS.length ? way(i + 1) : silent()
      })
    })
  }
  show(step, title, lead, say, orb, words, done)
}
const ask = (step, title, list, then) =>
  show(
    step,
    el('h1', { textContent: title }),
    el(
      'div',
      { className: 'stack' },
      ...list.map((x) => el('button', { textContent: x, onclick: () => then(x) })),
    ),
  )

function silent() {
  const step = el('p', { className: 'step', textContent: 'Last check' })
  show(
    step,
    el('h1', { textContent: 'Put the phone in silent mode' }),
    el('p', { textContent: 'Use the switch or button on the side, then tap below.' }),
    el('button', {
      className: 'main',
      textContent: 'Play the music',
      onclick: () => {
        startMusic('playback')
        ask(step, 'Can you hear it in silent mode?', ['Yes', 'No'], (x) => {
          stopMusic()
          finish(x)
        })
      },
    }),
  )
}

function report(silentMode) {
  const os =
      navigator.userAgent.match(/(?:iPhone OS|CPU OS) ([\d_]+)/)?.[1]?.replaceAll('_', '.') ??
      'not an iPhone',
    safari = navigator.userAgent.match(/Version\/([\d.]+)/)?.[1] ?? 'unknown'
  return [
    `iOS ${os}, Safari ${safari}, screen ${screen.width} by ${screen.height}`,
    `Plays in silent mode: ${silentMode}`,
    `Keeps the screen on: ${screenLock}`,
    ...results.map(
      (r) =>
        `\n${r.way} (${r.asked}, got ${r.got})\nWhile listening: ${r.during}\nAfterwards: ${r.after}\nConnected in: ${r.connect ?? 'never'}s\nHeard: ${r.heard || '(nothing)'}\nKai said: ${r.said || '(nothing)'}\nDid: ${r.tools.join(', ') || '(nothing)'}${r.problem ? `\nProblem: ${r.problem}` : ''}\nMusic clock lost: ${r.lost}s, audio ${r.audio}\n${r.log.join('\n')}`,
    ),
  ].join('\n')
}

function finish(silentMode) {
  const text = report(silentMode),
    good = results.filter((r) => r.during === DURING[0] && r.tools.length).map((r) => r.way)
  const send = el('button', {
    className: 'main',
    textContent: navigator.share ? 'Send the results' : 'Copy the results',
    onclick: async () => {
      try {
        if (navigator.share) await navigator.share({ text })
        else {
          await navigator.clipboard.writeText(text)
          send.textContent = 'Copied'
        }
      } catch (e) {
        if (e.name !== 'AbortError') send.textContent = 'Take a screenshot instead'
      }
    },
  })
  show(
    el('p', { className: 'step', textContent: 'Finished' }),
    el('h1', {
      textContent: good.length ? `It works: ${good.join(' and ')}` : 'Neither way was perfect',
    }),
    el('p', { textContent: 'You can turn silent mode off now.' }),
    send,
    el('pre', { textContent: text }),
    el('button', {
      textContent: 'Run it again',
      onclick: () => {
        results.length = 0
        welcome()
      },
    }),
  )
}

welcome()
setTimeout(render, 50) // ready before the first tap, so the music starts at once
