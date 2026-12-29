// How another agent works Calliope: read the real state, name the state you want, and get back what is true afterwards. See docs/CONTROL.md.
// Every action names an end state, so sending it twice is the same as sending it once. What cannot be done is said plainly.
import { PARTS } from './parts.js'
import { percent, titleOf } from './song.js'
import { MOODS, LIGHTS } from './memory.js'
import { SONGS, ROWS, find } from './lessons.js'

export function makeControl({ room, engine, mate, sing }) {
  const need = (v, what) => {
      if (v === undefined || v === null || v === '') throw Error(`Missing ${what}.`)
      return v
    },
    num = (v, what, lo, hi) => {
      const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v)
      if (!Number.isFinite(n) || n < lo || n > hi)
        throw Error(`${what} must be a number from ${lo} to ${hi}.`)
      return n
    },
    yes = (v, what) => {
      if (typeof v !== 'boolean') throw Error(`${what} must be true or false.`)
      return v
    }
  const part = (id) => {
    if (!PARTS[id] && !room.arr.tracks.some((t) => t.id === id))
      throw Error(
        `There is no part called ${id}. The parts are ${[...new Set([...Object.keys(PARTS), ...room.arr.tracks.map((t) => t.id)])].join(', ')}.`,
      )
    return id
  }
  const scenes = async (a) => {
    if (!sing.on) sing.show()
    return room.scenes(a)
  }
  const ACTIONS = {
    play: [
      'Start what is ready.',
      {},
      async () => {
        if (!room.playing) {
          if (!room.arr.tracks.length && !room.lesson)
            throw Error('Nothing is ready to play. Choose a song or a memory first.')
          await room.toggle()
        }
      },
    ],
    stop: [
      'Stop all sound now.',
      {},
      () => {
        if (room.playing) room.stop()
        engine.panic()
      },
    ],
    part: [
      'Have one part in or out.',
      { id: 'a part', on: 'true or false' },
      (a) => {
        room.setPart(part(need(a.id, 'id')), yes(a.on, 'on'))
      },
    ],
    level: [
      'Set one part to an exact loudness.',
      { id: 'a part', percent: '0 to 150, where 100 is normal and 0 is off' },
      (a) => {
        room.setLevel(part(need(a.id, 'id')), num(a.percent, 'percent', 0, 150))
      },
    ],
    music: [
      'Set how loud all the music is.',
      { percent: '0 to 100' },
      (a) => {
        sing.level('music', num(a.percent, 'percent', 0, 100))
      },
    ],
    tempo: [
      'Set the speed.',
      { bpm: '50 to 200' },
      (a) => {
        room.setTempo(num(a.bpm, 'bpm', 50, 200))
      },
    ],
    song: [
      'Play a song from the program, with its words.',
      { title: SONGS.map((x) => x.title).join(' | ') },
      async (a) => {
        const x = SONGS.find((q) => q.title === a.title) ?? find(String(need(a.title, 'title')))
        if (!x) throw Error(`I do not have ${a.title}. I have ${SONGS.map((q) => q.title).join(', ')}.`)
        if (!sing.on) sing.show()
        await sing.start(x)
      },
    ],
    songs: [
      'Play songs from the program one after another.',
      { titles: 'a list of titles, or one of ' + Object.keys(ROWS).join(' | ') },
      async (a) => {
        const l = [].concat(need(a.titles, 'titles'))
        if (!sing.on) sing.show()
        await sing.startRow(l)
      },
    ],
    skip: [
      'Go on to the next song in the row.',
      {},
      async () => {
        await room.skip()
      },
    ],
    memory: [
      'Make a scene from a memory, in the person\u2019s own words.',
      { text: 'their words' },
      async (a) => {
        await scenes({ memory: String(need(a.text, 'text')) })
      },
    ],
    scene: [
      'Change the scene that is on.',
      { mood: Object.keys(MOODS).join(' | '), light: Object.keys(LIGHTS).join(' | ') },
      async (a) => {
        if (a.mood !== undefined && !MOODS[a.mood])
          throw Error(`mood must be one of ${Object.keys(MOODS).join(', ')}.`)
        if (a.light !== undefined && !LIGHTS[a.light])
          throw Error(`light must be one of ${Object.keys(LIGHTS).join(', ')}.`)
        await scenes({ mood: a.mood, light: a.light })
      },
    ],
    keep: [
      'Keep the scene that is on, in this browser.',
      {},
      () => {
        if (!room.keepScene) throw Error('There is no scene on.')
        room.keepScene()
      },
    ],
    open: [
      'Open a memory that was kept.',
      { name: 'a word or two from it' },
      async (a) => {
        if (!sing.on) sing.show()
        await room.openMemory(String(need(a.name, 'name')))
      },
    ],
    original: ['Put the scene back the way it first was.', {}, () => scenes({ original: true })],
    home: [
      'Go back to the songs.',
      {},
      () => {
        if (!sing.on) sing.show()
        sing.home()
      },
    ],
    ask: [
      'Say something to Kai in plain words.',
      { text: 'the request' },
      async (a) => {
        await mate.send(String(need(a.text, 'text')))
      },
    ],
  }
  // Read from the arrangement and the clock, never from what was asked for. A change lands on the next bar line, and "pending" is true until it has.
  function state() {
    const a = room.arr,
      sch = engine.scheduler,
      p = room.playing && engine.ctx ? sch.position(engine.ctx.currentTime - engine.latency) : null,
      heard = room.playing ? sch.active : null,
      all = {}
    for (const id of Object.keys(PARTS)) all[id] = { name: PARTS[id].name, on: false, percent: 0 }
    for (const t of a.tracks) all[t.id] = { name: titleOf(t), on: !t.mute, percent: percent(a, t) }
    return {
      screen: sing.on ? sing.view : 'studio',
      playing: room.playing,
      title: a.title ?? null,
      next: room.queue.map((x) => x.title),
      bpm: a.bpm,
      key: a.harmony?.key?.name ?? null,
      parts: all,
      music: sing.levels.music,
      scene: room.scene
        ? { title: room.scene.title, said: room.scene.said, imagined: room.scene.imagined }
        : null,
      position: p
        ? { bar: Math.floor(p.inLoop / a.bpb) + 1, beat: Math.floor(p.inLoop % a.bpb) + 1 }
        : null,
      pending: !!heard && heard !== a,
      saying: document.getElementById('s-say').textContent,
    }
  }
  return {
    version: 1,
    state,
    actions: () =>
      Object.fromEntries(Object.entries(ACTIONS).map(([k, [about, args]]) => [k, { about, args }])),
    async do(name, args = {}) {
      const act = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null,
        look = () => {
          const { position, pending, saying, ...x } = state()
          return JSON.stringify(x)
        },
        was = look()
      if (!act)
        return {
          ok: false,
          changed: false,
          error: `Calliope cannot do "${name}". She can do: ${Object.keys(ACTIONS).join(', ')}.`,
          state: state(),
        }
      const extra = Object.keys(args).filter((k) => !(k in act[1]))
      if (extra.length)
        return {
          ok: false,
          changed: false,
          error: `"${name}" does not take ${extra.join(', ')}.`,
          state: state(),
        }
      try {
        await act[2](args)
        return { ok: true, changed: look() !== was, state: state() }
      } catch (e) {
        return { ok: false, changed: look() !== was, error: e.message, state: state() }
      }
    },
  }
}
