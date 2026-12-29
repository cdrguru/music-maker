// Memories: what is read from someone's words, how honest the answer is, exact levels, and requests that once did the opposite.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../../public/js/session.js'
import '../../public/parlor/js/packs.js'
import { percent } from '../../public/parlor/js/song.js'
import {
  SCENES,
  KNOW,
  MOODS,
  LIGHTS,
  interpret,
  identify,
  facts,
  remix,
  reading,
  realOne,
  BANDS,
} from '../../public/parlor/js/memory.js'
import { read, TOOLS, Hands } from '../../public/parlor/js/mate.js'

const make = (p) => {
  const s = new Session(() => ({ beat: null, seconds: 0 }))
  s.edit([{ op: 'make', plan: p }])
  return s
}
const FESTIVAL = 'In the pit at a Chicago hip-hop festival, hazy and psychedelic',
  SHOWS = 'I loved Broadway in my college years in New York'

test('two contrasting memories give clearly different scenes, and say back only what was said', () => {
  const a = interpret(FESTIVAL),
    b = interpret(SHOWS)
  assert.equal(a.kind, 'pit')
  assert.equal(b.kind, 'stage')
  for (const k of ['style', 'bpm', 'lead', 'backing']) assert.notEqual(a.music[k], b.music[k], k)
  assert.notDeepEqual(a.look.parts, b.look.parts)
  assert.notDeepEqual(a.look.lights, b.look.lights)
  assert.deepEqual(a.said, ['the pit and hip-hop', 'Chicago', 'hazy and psychedelic'])
  assert.deepEqual(b.said, ['college and Broadway', 'New York'])
  for (const x of [a, b]) {
    const r = reading(x)
    assert.match(r.said, /^You said/)
    assert.match(r.imagined, /^I imagined/)
    assert.match(x.line, /my own/)
  }
  assert.deepEqual(interpret(FESTIVAL), a, 'the same words give the same scene')
})
test('a scene brings the players its style calls for', () => {
  for (const t of ['Christmas in the snow', 'the beach', 'a jazz lounge', FESTIVAL, SHOWS]) {
    const m = interpret(t).music,
      { arr } = make(remix(interpret(t)).music)
    for (const id of Object.keys(m.band))
      assert.ok(
        arr.tracks.some((x) => x.id === id),
        `${t}: ${id}`,
      )
    assert.ok(Object.keys(m.band).length >= 2, t)
  }
})
test('nothing is added to what they said', () => {
  assert.deepEqual(facts('my favorite song'), {})
  assert.deepEqual(interpret('').said, [])
  assert.equal(facts('I was happy').where, undefined)
  assert.equal(facts('at 10 pm').age, undefined)
})
test('every scene plays whole, in every mood, and the original is untouched', () => {
  for (const [kind, x] of Object.entries(SCENES)) {
    const base = interpret(kind === 'pit' ? 'hip hop' : x.imagined, { seed: 5 })
    base.music = { ...interpret('', { seed: 5 }).music }
    const scene = { ...base, music: make1(kind), look: x.look },
      was = JSON.stringify(scene)
    for (const mood of [null, ...Object.keys(MOODS)])
      for (const energy of [null, 0, 1]) {
        const r = remix(scene, { mood, energy, light: 'blue' }),
          { arr } = make(r.music)
        assert.ok(
          arr.tracks.length >= 3 && arr.tracks.every((t) => t.notes.length),
          `${kind} ${mood} ${energy}`,
        )
        assert.notEqual(r.music.lead, r.music.second)
        assert.deepEqual(r.look.lights, LIGHTS.blue)
      }
    assert.equal(JSON.stringify(scene), was, `${kind} keeps its original`)
  }
})
import { plan } from '../../public/parlor/js/make.js'
const make1 = (kind) => plan({ ...SCENES[kind].music, seed: 5 })
test('songs are identified with an honest level of confidence', () => {
  const id = (t) => {
    const g = identify(t)
    return (
      g &&
      [
        g.have ? 'have' : 'know',
        g.title ?? g.by,
        g.sure > 0.9 ? 'sure' : g.sure > 0.8 ? 'think' : 'ask',
      ].join(' ')
    )
  }
  for (const [t, w] of Object.entries({
    'Silent Night': 'have Silent Night sure',
    'the one that goes all is calm all is bright': 'have Silent Night sure',
    'September by Earth, Wind & Fire': 'know September sure',
    september: 'know September ask',
    "Don't Stop Believin'": "know Don't Stop Believin' think",
    'dont stop believing': "know Don't Stop Believin' ask",
    'something by OutKast': 'know OutKast sure',
    'Ms Jackson': 'know Ms. Jackson think',
    'give my regards to broadway': 'have Give My Regards to Broadway sure',
  }))
    assert.equal(id(t), w, t)
  for (const t of [
    'we met in September in the park',
    'a tune my uncle whistled',
    'I went to Boston',
    'yeah it was great',
    'the zorp song',
  ])
    assert.equal(identify(t), null, t)
  assert.match(interpret('the zorp song').line, /don't know that one/)
  assert.match(interpret('September by Earth Wind and Fire').line, /don't have that recording/)
  assert.ok(KNOW.length > 180 && KNOW.every((k) => SCENES[k.kind] && k.title && k.by))
})
// Once asked for out loud, and answered with a slow hip-hop beat.
test('Enter Sandman in a 1990s mosh pit is loud, however the microphone spells it', () => {
  for (const t of [
    'I want to play Inner Sandman from Metallica and go back to the 1990s at a mosh pit I used to go to with my best friend',
    'inner sandman',
    'Enter Sandman by Metallica',
    'Metallica',
    'metal lica',
    'a mosh pit in the 90s',
  ]) {
    const m = interpret(t)
    assert.equal(m.kind, 'metal', t)
    assert.equal(m.music.lead, 'electric_guitar', t)
    assert.match(m.line, /my own/, t)
  }
  const m = interpret('Inner Sandman from Metallica, the 1990s, a mosh pit with my best friend')
  assert.equal(m.guess.title, 'Enter Sandman')
  assert.deepEqual(m.said, ['a mosh pit', 'Metallica', 'the 1990s', 'your best friend'])
  assert.equal(interpret('a mosh pit at a rap show').kind, 'pit')
  assert.equal(interpret(FESTIVAL).kind, 'pit')
  assert.equal(interpret('Pearl Jam in the 1990s').kind, 'rock')
  for (const t of ['my kids used a tool', 'it was sublime', 'I was disturbed', 'Mr Sandman'])
    assert.equal(identify(t), null, t)
})
test('each of the twenty bands is known by name and gets its own band, and no two are alike', () => {
  const said = [
    'Phish at Lakewood',
    'Dave Matthews',
    'Widespread Panic',
    'String Cheese Incident',
    "Gov't Mule",
    'OutKast at the Tabernacle',
    'Tupac',
    'Jurassic Five',
    'Tom Petty',
    'Oasis at the Tabernacle',
    'Pearl Jam',
    'Foo Fighters',
    'Collective Soul',
    'the Goo Goo Dolls',
    'Red Hot Chili Peppers',
    'Stone Temple Pilots',
    'Third Eye Blind',
    'a Sublime show',
    'Thievery Corporation',
    'Nora En Pure on the boat',
  ]
  const seen = new Set(),
    used = new Set()
  for (const t of said) {
    const m = interpret(t),
      k = Object.keys(BANDS).find(
        (b) => m.guess && ` ${m.guess.by.toLowerCase().replace(/'/g, '')} `.includes(` ${b} `),
      )
    assert.ok(k, t)
    used.add(k)
    assert.equal(m.music.bpm, BANDS[k].bpm, t)
    assert.equal(m.music.lead, BANDS[k].lead, t)
    assert.match(m.line, /my own/, t)
    const { arr } = make(m.music)
    assert.ok(arr.tracks.length >= 4 && arr.tracks.every((x) => x.notes.length), t)
    seen.add(JSON.stringify([m.music.bpm, m.music.chords, m.music.lead]))
    assert.deepEqual(read(`play something like ${t}`, { simple: true })[0].name, 'scene', t)
  }
  assert.equal(used.size, 20)
  assert.equal(seen.size, 20)
})
test('ordinary words are not taken for a band', () => {
  for (const t of [
    'by the fire with my dad',
    'we took the train home',
    'an oasis on the beach',
    'I felt like an outcast at school',
    'string cheese in the kitchen',
    'live music by the lake',
    'it was sublime',
    'closing time at the bar',
    'the kids at the beach',
    'fish at the beach',
  ])
    assert.equal(identify(t), null, t)
  for (const t of [
    'play the drums',
    'play some jazz',
    'play it live',
    'play something by the fire',
    'play Silent Night',
  ])
    assert.notEqual(read(t, { simple: true })?.[0]?.name, 'scene', t)
})
test('the way to the real recording is a plain search link, only for a song or artist it knows and does not have', () => {
  const { url, text } = realOne(identify('enter sandman metallica'))
  assert.equal(url, 'https://open.spotify.com/search/Enter%20Sandman%20Metallica')
  assert.match(text, /Spotify/)
  assert.match(realOne(identify('Metallica')).text, /Metallica/)
  for (const t of ['Silent Night', 'the zorp song', 'Defying Gravity from Wicked'])
    assert.equal(realOne(identify(t)), null, t)
})
test('a level is exact, and asking three times is the same as once', () => {
  const s = make(interpret(FESTIVAL).music),
    look = () => s.arr.tracks.map((t) => [t.id, t.gain, !!t.mute]),
    at = (id) =>
      percent(
        s.arr,
        s.arr.tracks.find((t) => t.id === id),
      )
  s.edit([{ op: 'level', part: 'bass', percent: 40 }])
  assert.equal(at('bass'), 40)
  const once = look()
  s.edit([{ op: 'level', part: 'bass', percent: 40 }])
  s.edit([{ op: 'level', part: 'bass', percent: 40 }])
  assert.deepEqual(look(), once)
  const rest = look().filter(([id]) => id !== 'drums')
  for (let i = 0; i < 3; i++) {
    s.edit([{ op: 'level', part: 'drums', percent: 0 }])
    assert.ok(!s.arr.tracks.some((t) => t.id === 'drums'))
    assert.deepEqual(look(), rest)
  }
  s.edit([{ op: 'level', part: 'drums', percent: 100 }])
  assert.equal(at('drums'), 100)
  s.edit([{ op: 'level', part: 'made-lead', percent: 50 }])
  assert.equal(at('made-lead'), 50)
  s.edit([{ op: 'level', part: 'made-lead', percent: 0 }])
  assert.equal(at('made-lead'), 0)
  s.edit([{ op: 'level', part: 'made-lead', percent: 100 }])
  assert.equal(at('made-lead'), 100)
})
test('requests that name the state they want do that, and nothing about saving', () => {
  for (const simple of [true, false])
    for (const parts of [['drums', 'bass'], ['bass']]) {
      const r = (t, more) => read(t, { playing_parts: parts, simple, playing: true, ...more }),
        one = (t, more) => {
          const [c] = r(t, more)
          return [c.name, ...Object.values(c.args)].join(' ')
        }
      for (const t of [
        'keep the drums muted',
        'keep the drums off',
        'leave the drums out',
        'mute the drums',
        'Kai, keep the drums muted please',
      ])
        assert.equal(one(t), 'band drums off', t)
      for (const t of ['set the drums to 40 percent', 'drums at 40%', 'drums to forty percent'])
        assert.equal(one(t), 'level drums 40', t)
      assert.equal(one('drums at half volume'), 'level drums 50')
      assert.equal(one('set the tempo to 90'), 'tempo 90')
      for (const t of [
        'keep it muted',
        'keep that part off',
        'keep it going',
        'make the lights purple',
        'make it hazy and psychedelic',
        'keep the lights low',
      ]) {
        const [c] = r(t)
        assert.equal(c.name, 'say', t)
        assert.doesNotMatch(c.args.reply, /Press Save|nothing to save/, t)
      }
      assert.match(r('save it')[0].args.reply, /save/i)
      assert.equal(one('make the lights purple', { scene: 'x' }), 'scene_change purple lights')
      assert.equal(one('make it hazy and psychedelic', { scene: 'x' }), 'scene_change dreamy')
      assert.equal(one('back to the original', { scene: 'x' }), 'scene_change original')
    }
  assert.deepEqual(read('take me back to prom night in 1986', { simple: true })[0], {
    name: 'scene',
    args: { memory: 'prom night in 1986' },
  })
  assert.equal(read('take that back', {})[0].args.action, 'undo')
  assert.deepEqual(read('set the music to 30 percent', { simple: true })[0], {
    name: 'level',
    args: { part: 'music', percent: 30 },
  })
})
// Models fill in every field they are shown, so a field that may be left out gets a made-up value. These five were here before and are read with that in mind.
test('no new tool has a field that may be left out', () => {
  const loose = TOOLS.filter((t) =>
    Object.keys(t.parameters.properties).some(
      (k) => k !== 'reply' && !t.parameters.required.includes(k),
    ),
  )
    .map((t) => t.name)
    .sort()
  assert.deepEqual(loose, ['band', 'make', 'sing', 'sound', 'tempo'])
})
test('what she is told after a change shows the change', () => {
  const s = make(interpret(FESTIVAL).music)
  s.edit([{ op: 'level', part: 'bass', percent: 40 }])
  const room = {
    session: s,
    get arr() {
      return s.arr
    },
    get band() {
      return s.arr.tracks
    },
    layers: [],
    instrument: 'concert_grand',
    playing: true,
    reading: () => ({ key: null, chords: [] }),
    scene: { title: 'Porch light' },
    sceneNow: () => ({ mood: null, light: 'blue' }),
    musicLevel: () => 60,
  }
  const now = new Hands(room).context()
  assert.equal(now.levels.bass, 40)
  assert.equal(now.scene, 'Porch light')
  assert.equal(now.scene_lights, 'blue')
  assert.equal(now.scene_mood, 'as first made')
  assert.equal(now.music, 60)
})

test('smaller electronic artists and the last few party songs are known, and their everyday titles are not taken for songs', () => {
  const songs = [
    ['Skyline', 'Giulio Cercato', 'drift'],
    ['Moments', 'Nu Aspect', 'drift'],
    ['Rise Again', 'Nora Van Elken', 'drift'],
    ['Into the Blue', 'Luwaks', 'drift'],
    ['Extremely Far', 'Tiikk', 'drift'],
    ['Forwards', 'Tom Day', 'drift'],
    ['Your Eyes on Mine', 'Q2mix', 'drift'],
    ['Lifeline', 'Rafau Etamski', 'drift'],
    ['Golden Record', 'TEEMID', 'drift'],
    ['Sirius', 'Hjafri', 'floor'],
    ['Atom Bomb', 'Fluke', 'floor'],
    ['Thank You Not So Bad', 'Dido', 'floor'],
    ['Shallow', 'Trisha Yearwood', 'porch'],
    ['Drive', 'Incubus', 'rock'],
  ]
  for (const [title, by, kind] of songs) {
    const g = identify(`${title} by ${by}`)
    assert.equal(g?.title, title)
    assert.ok(g.by.includes(by), g.by)
    assert.equal(g.kind, kind)
    assert.equal(interpret(`${title} by ${by}`).kind, kind)
  }
  for (const said of [
    'the skyline at night with my dad',
    'moments with my grandmother',
    'we used to drive to the beach',
    'the shallow end of the pool',
    'we looked forwards to it all year',
    'that day was a lifeline',
    'it was a fluke that we met',
    'watching the sun rise again',
    'staring into the blue water',
  ])
    assert.equal(identify(said), null, said)
  assert.equal(interpret('we used to drive to the beach').kind, interpret('we drove to the beach').kind)
})
