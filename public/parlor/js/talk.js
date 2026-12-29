// The live Kai in the Studio. The Sing screen and the Studio share one line: this is the Studio's button, chat and room for her voice.
import { NAME, called } from './mate.js'
const RECORDING = 'Paused while you record',
  SHOWN = {
    connecting: 'Connecting',
    listening: 'Listening',
    thinking: 'Thinking',
    talking: `${NAME} is talking`,
  }

const LATE = 1500,
  PAUSE = 6000

// Two pieces of one sentence, where the second may start with words the first already has.
const words = (text) => text.match(/[\p{L}\p{N}'\u2019]+[^\p{L}\p{N}'\u2019]*/gu) ?? [],
  bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
function meet(a, b) {
  for (let i = Math.max(0, a.length - 12); i < a.length; i++) {
    const n = Math.min(a.length - i, b.length)
    if (n && b.slice(0, n).every((w, k) => bare(w) === bare(a[i + k]))) return i
  }
  return a.length
}
export const overlap = (a, b) => {
  const x = words(a),
    y = words(b)
  return Math.min(x.length - meet(x, y), y.length)
}
export function join(a, b) {
  const x = words(a),
    y = words(b),
    i = meet(x, y)
  return !a
    ? b
    : y.length < x.length - i
      ? a
      : [...x.slice(0, i), ...y]
          .map((w) => (/\s$/.test(w) ? w : `${w} `))
          .join('')
          .trim()
}

export function studioTalk({ $, live, room, engine, speech, sing, say, note, ui, askLive, fallback }) {
  const { talk } = sing,
    open = () => talk.state !== 'off'
  let muted = false,
    you = null,
    kai = null,
    spokeAt = 0
  // While a loop is being recorded the band keeps its level, and she neither hears the playing nor speaks over it.
  function settle() {
    const still = !sing.on && room.loops.state !== 'idle',
      ready = open() && talk.state !== 'connecting'
    if (talk.still !== still) {
      talk.still = still
      sing.voice()
    }
    if (!open()) muted = false
    else if (ready && muted !== still) {
      muted = still
      live.mute?.(still)
    }
    engine.duck(talk.state === 'talking' && !still, 0.18)
    if (sing.on && speech.on) engine.duck(true)
    if (sing.on) return
    const b = $('mic')
    for (const s of ['connecting', 'thinking', 'talking']) b.classList.toggle(s, talk.state === s)
    b.parentElement.classList.toggle('open', open())
    b.classList.toggle('on', open() || speech.on)
    b.setAttribute('aria-pressed', open() || speech.on)
    b.title = open() ? `Stop talking to ${NAME}` : `Talk to ${NAME}`
    if (open()) $('heard').textContent = still ? RECORDING : (SHOWN[talk.state] ?? '')
    else if (!speech.on) $('heard').textContent = ''
  }
  const fresh = () => {
    you = kai = null
  }
  const put = (b, text) => {
    b.box.querySelector('p').textContent = text
    $('log').scrollTop = 1e9
  }
  live.addEventListener('state', settle)
  room.addEventListener('loops', settle)
  speech.addEventListener('state', settle)
  // Her line sends the sentence so far, then starts again after a breath. The last words can come after her answer has begun, and can repeat
  // words already shown, so for a moment they still belong to the request above. As on the Sing screen, only words meant for Kai show while the band plays.
  live.addEventListener('heard', ({ detail: { text } }) => {
    if (sing.on || !text) return
    const t = performance.now(),
      same = you && t - you.at < LATE && text.startsWith(you.now),
      again = you ? overlap(you.text, text) : 0
    // A request that says her name after an answer is a new one, unless it repeats more than the name.
    const mine =
      you &&
      (same ||
        (you.answered ? t - you.answered < LATE && (again > 1 || !called(text)) : t - you.at < PAUSE))
    if (room.playing && !called(text) && !same && !(mine && again > 1)) return
    if (!mine) {
      you = { box: say('you', text), done: '', now: text, text, at: t }
      kai = null
      return
    }
    if (!same) you.done = you.text
    you.now = text
    you.at = t
    put(you, (you.text = join(you.done, text)))
  })
  live.addEventListener('said', ({ detail: { text = '' } }) => {
    if (sing.on || !text) return
    const t = performance.now()
    if (kai && t - spokeAt > 4000) kai = null
    spokeAt = t
    if (you) you.answered ??= t
    if (!kai) {
      if (!text.trim()) return
      kai = { box: say('kai', text.trimStart()), text: text.trimStart() }
    } else put(kai, (kai.text += text))
    ui.talkUntil = Math.max(ui.talkUntil, t + 900)
  })
  live.addEventListener('problem', ({ detail }) => {
    if (!sing.on) note(detail.text)
  })
  async function connect() {
    fresh()
    try {
      await live.open()
    } catch (e) {
      if (e.name === 'NotAllowedError' || sing.on) return
      talk.missed = performance.now()
      await fallback()
    }
  }
  return {
    settle: () => {
      fresh()
      settle()
    },
    // The microphone button: the live voice when it can be had, otherwise the listening this page always had.
    async mic() {
      if (open()) return live.close()
      if (speech.on || navigator.onLine === false || performance.now() - talk.missed < 120000)
        return fallback()
      return askLive(
        connect,
        `Click the microphone to talk to ${NAME}, and click it again when you are done.`,
      )
    },
  }
}
