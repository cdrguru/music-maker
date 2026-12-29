// Calliope, called Kai: the bandmate. A small set of tools, a reader that understands plain requests with no AI, and a local model for the rest.
import { Agent, receipt } from '../../js/agent.js'
import { StaleError } from '../../js/session.js'
import { INSTRUMENTS } from '../../js/catalog.js'
import { PARTS, FEELS } from './parts.js'
import { PACKS, PRESETS, isPiano, isAnimal } from './packs.js'
import { MODS } from './fx.js'
import { ANIMALS, animalIn } from './animals.js'
import { SONGS, CAROLS, OTHERS, carolTime, program, after, find, findAll, ROWS } from './lessons.js'
import { nameIn, SONG as BIRTHDAY } from './birthday.js'
import { singer, offers, songOffers, suggest } from './singer.js'
import { STYLES, LEADS } from './make.js'
import { FEELS_ON, wantsJam, moveTo, tellJam, sayKey } from './jamon.js'
import { chordsIn, FEEL_NAMES } from './chords.js'
import { identify } from './memory.js'
import { MOODS, LIGHTS } from './memory.js'
import { percent } from './song.js'

export const NAME = 'Kai',
  FULL = 'Calliope'
// What phones really write for Kai. These count only at the start of a request.
const LIKE = 'ky|kye|kie|cai|khai|kay|chi|chai|guy|ty|tie|thai|hi|callie|cali',
  CALLED = new RegExp(`^\\W*(?:(?:hey|hi|ok|okay|so)\\W+)?(?:kai|calliope|${LIKE})\\b`, 'i')
export const called = (text) => CALLED.test(text)
const ACTIONS = ['on', 'off', 'softer', 'louder', 'simpler', 'busier', 'again', 'solo']
const en = (...v) => ({ type: 'string', enum: v }),
  obj = (properties, required = []) => ({
    type: 'object',
    properties: {
      ...properties,
      reply: { type: 'string', description: 'What you say back, one short plain sentence.' },
    },
    required,
  })
export const TOOLS = [
  {
    name: 'band',
    description:
      'Bring a band part in or out, or change how it plays. The band follows the chords the player plays.',
    parameters: obj(
      {
        part: en(...Object.keys(PARTS), 'everyone'),
        action: en(...ACTIONS),
        feel: en(...Object.keys(FEELS)),
      },
      ['part', 'action'],
    ),
  },
  {
    name: 'level',
    description:
      'Set one band part to an exact loudness, in percent of normal, 0 to 150. 0 takes it out. Or set all of the music, 0 to 100, with part music. Safe to repeat.',
    parameters: obj({ part: en(...Object.keys(PARTS), 'music'), percent: { type: 'number' } }, [
      'part',
      'percent',
    ]),
  },
  {
    name: 'scene',
    description:
      'Make a new scene and its music, from a memory or for a band, artist or song you do not have, such as Phish or Enter Sandman: what they said, in their own words, names included. To change the scene that is on, use scene_change.',
    parameters: obj({ memory: { type: 'string' } }, ['memory']),
  },
  // One choice and nothing to leave out: a model fills in every field it is shown, and a made-up mood or "original" undid the lights that were asked for.
  {
    name: 'scene_change',
    description:
      'Change one thing about the scene that is on: its mood, the color of its lights, or back to the original. Safe to repeat.',
    parameters: obj(
      { to: en(...Object.keys(MOODS), ...Object.keys(LIGHTS).map((k) => `${k} lights`), 'original') },
      ['to'],
    ),
  },
  {
    name: 'keep_scene',
    description:
      'Keep the scene that is on, with every change made to it, so they can come back to it. It stays in this browser.',
    parameters: obj({}),
  },
  {
    name: 'open_memory',
    description:
      'Go back to a scene they kept before. Give a word or two from it, such as Chicago or prom, or an empty name to show them all. For a memory they have not kept, use scene.',
    parameters: obj({ name: { type: 'string' } }, ['name']),
  },
  {
    name: 'record_voice',
    description:
      'Record the person singing the song that is open, together with the band, in one file they can keep. It asks them a question on the screen first, because only they can turn on the microphone for it. Not for loops.',
    parameters: obj({}),
  },
  {
    name: 'find_key',
    description:
      'Find the key that suits the person singing: they sing one low note and one high note, and every song then opens where it fits. It asks them on the screen first, because only they can turn on the microphone for it. With forget, every song goes back to its own key and speed. To move only this song, use key.',
    parameters: obj({ action: en('find', 'forget') }, ['action']),
  },
  {
    name: 'make_video',
    description:
      'Make a short video of the scene that is on, its picture and its music, in one file they can keep. It opens a panel on the screen, where they choose the words and start it. Only for scenes, not songs.',
    parameters: obj({}),
  },
  {
    name: 'jam',
    description:
      'Start playing along: drums now, then bass, voices and low strings as the chords become clear. Or stop adding parts.',
    parameters: obj({ action: en('start', 'stop') }, ['action']),
  },
  {
    name: 'jam_on',
    description:
      'Put the band on the chords of a song, a key or a style, for the player to jam over. Use it whenever they name what they want to jam on or play along with. Give the main chords as you know them, one bar each, with a dot between chords that share a bar, such as "Em7.G Dsus4.A7sus4". Only the chords, never the tune or words. If you do not know the song well, leave chords empty and it will say so. When they name the chords themselves, use chords instead.',
    parameters: obj(
      {
        song: { type: 'string', description: 'The title, or empty for a key or a style' },
        key: { type: 'string', description: "Such as A or F#m. Empty for the song's own key" },
        chords: { type: 'string', description: '1 to 32 bars, or empty' },
        feel: en(...Object.keys(FEELS_ON)),
        bpm: { type: 'number', description: 'The speed of the song, or 0 if unsure' },
      },
      ['song', 'key', 'chords', 'feel', 'bpm'],
    ),
  },
  {
    name: 'make',
    description:
      'Make up original music and play it, tune and all. They only listen, and it goes round until they say stop. Use it whenever they want to hear something without playing: something original, a mood, a beat, or background music. For a band, artist or song you do not have, use scene instead. With change true, keep the piece that is playing and change only what you name, such as its lead or its style. Use band to add or remove one player, and tempo for the speed.',
    parameters: obj(
      {
        style: en(...STYLES),
        lead: { ...en(...LEADS), description: 'Who plays the tune. Leave it out unless they ask.' },
        backing: {
          ...en(
            'nylon_guitar',
            'steel_guitar',
            'electric_guitar',
            'concert_grand',
            'electric_piano',
            'organ',
          ),
          description: 'Who plays the chords. Leave it out unless they ask.',
        },
        title: {
          type: 'string',
          description:
            'A name of your own for the piece, two to four words. Never the name of a real song.',
        },
        bpm: { type: 'number', description: 'Leave it out unless they ask.' },
        chords: {
          type: 'string',
          description:
            'Only if they ask for certain chords: 4, 8, 12 or 16 names with spaces between, one for each bar.',
        },
        change: { type: 'boolean' },
      },
      ['style'],
    ),
  },
  {
    name: 'chords',
    description:
      'Go round chords the person names, with drums, bass and keys and no tune on top, so that they can sing or play over it. One chord for each bar, up to 16. To change the speed, use tempo after it.',
    parameters: obj(
      {
        chords: {
          type: 'string',
          description:
            'Chord names with spaces between, like C G Am F. For a twelve bar blues, write: blues in E, or: blues in Am.',
        },
        feel: { ...en(...FEEL_NAMES), description: 'Use easy unless they ask for another.' },
      },
      ['chords', 'feel'],
    ),
  },
  {
    name: 'sing',
    description:
      'Play a song for the player to sing: every verse, with the band and the words. When they want you to choose, use any. With fade, the song that is playing fades out first.',
    parameters: obj({ song: en(...SONGS.map((s) => s.title), 'any'), fade: { type: 'boolean' } }, [
      'song',
    ]),
  },
  {
    name: 'birthday',
    description:
      'Sing Happy Birthday to You with the name of the person it is for in the words. While that song is open, it changes only the name. When nobody has said a name, use sing.',
    parameters: obj(
      {
        name: {
          type: 'string',
          description: 'The name as it is sung, such as Sam or Aunt Rose. Empty takes the name out.',
        },
      },
      ['name'],
    ),
  },
  {
    name: 'verse',
    description:
      'Go to a verse of the song that is open and play on from there: its number, last, next, or again for the one they are on or have just finished.',
    parameters: obj({ to: en('1', '2', '3', '4', 'last', 'next', 'again') }, ['to']),
  },
  {
    name: 'first_note',
    description: 'Play the singer the note they come in on, and name it.',
    parameters: obj({}),
  },
  {
    name: 'songs',
    description:
      'Play two or more songs one after another, each with its words and the band. Use it for all the carols, or when they name several. With when after_this, the song that is playing finishes first and these follow it. For one song now, use sing.',
    parameters: obj(
      {
        songs: { type: 'array', items: en(...Object.keys(ROWS), ...SONGS.map((s) => s.title)) },
        when: en('now', 'after_this'),
      },
      ['songs', 'when'],
    ),
  },
  {
    name: 'key',
    description:
      'Move the whole song higher or lower to suit the singer, in half steps. A little is 1, normal is 2, a lot is 4. Negative is lower.',
    parameters: obj({ change: { type: 'number' } }, ['change']),
  },
  {
    name: 'find_place',
    description: 'The singer is lost: go back to the start of the line they were on, a little slower.',
    parameters: obj({}),
  },
  {
    name: 'volume',
    description:
      "Turn the music up or down, or Kai's own voice. Use it when the player says the music is too loud or too quiet, or that they cannot hear you. For one part of the band, use band.",
    parameters: obj({ what: en('music', 'kai'), change: en('up', 'down') }, ['what', 'change']),
  },
  {
    name: 'sheet',
    description: 'Show the sheet music of the song, with the note being sung lit, or put it away.',
    parameters: obj({ on: { type: 'boolean' } }, ['on']),
  },
  {
    name: 'words',
    description: 'Show the words of the song large, or go back to the buttons.',
    parameters: obj({ on: { type: 'boolean' } }, ['on']),
  },
  {
    name: 'transport',
    description:
      'Play, stop, fade out over four bars, skip to the next song in a row, undo, redo, or start a new empty loop.',
    parameters: obj({ action: en('play', 'stop', 'fade', 'skip', 'undo', 'redo', 'new') }, ['action']),
  },
  {
    name: 'tempo',
    description: 'Set the speed in beats a minute, or change it by an amount.',
    parameters: obj({ bpm: { type: 'number' }, change: { type: 'number' } }),
  },
  {
    name: 'sound',
    description: 'Change what the player is playing, a piano preset, or a modulator on their sound.',
    parameters: obj({
      instrument: en(...PACKS.flatMap((p) => p.items)),
      preset: en(...Object.keys(PRESETS)),
      modulator: en(...MODS.map(([id]) => id)),
      on: { type: 'boolean' },
      amount: { type: 'number', description: '0 to 100' },
    }),
  },
  {
    name: 'animal',
    description:
      'Let one real animal call out once, over whatever is playing. Use it when they ask to hear an animal or what one says. To play an animal on their keys, use sound.',
    parameters: obj({ animal: en(...ANIMALS) }, ['animal']),
  },
  {
    name: 'loop',
    description:
      'Start or finish recording a loop, or play the loop as a whole song with an intro and an ending.',
    parameters: obj({ action: en('record', 'whole_song', 'one_loop') }, ['action']),
  },
  {
    name: 'lesson',
    description:
      'Teach a tune: the keys light up one at a time and wait. Only when they ask to learn it.',
    parameters: obj({ song: en(...SONGS.map((s) => s.title)) }, ['song']),
  },
  {
    name: 'click',
    description: 'Set the metronome click.',
    parameters: obj({ when: en('always', 'recording', 'off') }, ['when']),
  },
  {
    name: 'inspect',
    description:
      'Read the key and chords the player is playing. Use it before talking about their music.',
    parameters: obj({}),
  },
  {
    name: 'say',
    description: 'Only talk. Use it for questions, thanks and small talk.',
    parameters: obj({}, ['reply']),
  },
]
const SYSTEM = `You are ${FULL}, called ${NAME}, a kind, quick bandmate in a home music room. The player's hands are busy, so keep replies to one or two short plain sentences. No lists, no dashes, no emoji.
Rules:
- Act through tools. Change only what was asked.
- The band is drums, keys, bass, guitar, voices, strings, flute, horns and bells. "Brass" or "trumpets" in the band means horns. "Vocals" or "choir" means voices. "Symphony" or "orchestra" means strings. In a song, keys is the piano.
- Wanting to hear something original, a mood or a beat means make. They only listen. Asking for a song by name means sing. Only "teach me" means lesson.
- STATE has the key and chords worked out from the notes. Never guess notes or chords that are not there.
- Do not say something is done unless a tool did it.
- The player may be a beginner. Encourage them without gushing.`

// "Sing", "singing" and "my voice" are about the person. They mean the choir only when it is named, or when singing is being added, taken away or changed.
const CHOIR =
  /\b(choirs?|voices|vocals?|singers|backing|(a|another|one more|extra|some) (voice|singer)|(add|bring|more|some|extra|no|without|stop|less|softer|quieter|louder|mute|drop) ((in|the|a|bit|of|any|all) )*sing(ing)?|(your|the) singing (down|up|is|a)|(?<!\b(i|me|we|us|can|want to|like to|not to) )sing (with|along|softer|quieter|more quietly|louder)|help me sing)\b/
const PART = [
  ['guitar', /\b(guitars?|guitarist|strumm?ing)\b/],
  ['flute', /\b(flutes?|flautist|piccolo)\b/],
  ['horns', /\b(horns?|brass|trumpets?|trumpeter|trombones?|cornets?|bugles?)\b/],
  ['bells', /\b(bells?|jingling?|jingles)\b/],
  ['drums', /\b(drum(s|mer|ming)?|beat|percussion)\b/],
  ['bass', /\bbass(ist|line)?\b/],
  ['voices', CHOIR],
  ['strings', /\b((low )?strings?|cellos?|violins?|symphony|symphonic|orchestra)\b/],
  ['keys', /\b(keys|keyboards?|band piano)\b/],
  ['everyone', /\b(everyone|everybody|everything|the (whole )?band|all of (you|them))\b/],
]
const INS = [
  ['concert_grand', /\b(concert|grand|real) ?(grand|piano)?\b/],
  ['piano', /\b(upright piano|soft piano|felt upright)\b/],
  ['electric_piano', /\b(electric piano|rhodes|e piano)\b/],
  ['nylon_guitar', /\b(nylon|classical|spanish)( guitar)?\b/],
  ['electric_guitar', /\b(electric|distorted|heavy|metal|lead) guitars?\b/],
  ['steel_guitar', /\b(steel|acoustic)?\s?guitar\b/],
  ['upright_bass', /\b(upright|double) bass\b/],
  ['choir', /\b(choir|voices)\b/],
  ['organ', /\borgan\b/],
  ['flute', /\bflute\b/],
  ['clarinet', /\bclarinet\b/],
  ['trumpet', /\b(trumpets?|cornet|bugle)\b/],
  ['horns', /\b(horns?|brass|trombones?)\b/],
  ['strings', /\b(violins?|string section|strings)\b/],
  ['sub_bass', /\bsub bass\b/],
  ['unison_synth', /\b(synth(esizer)?|unison)\b/],
  ['studio_drums', /\bdrum ?(kit|set)\b/],
  ['concert_grand', /\bpiano\b/],
]
// Sounds people ask for that are not here yet, and the nearest one that is.
const MISSING = [
  ['saxophone', /\b(sax|saxophones?)\b/, 'clarinet', 'horns'],
  ['tuba', /\btubas?\b/, 'horns', 'horns'],
  ['oboe', /\b(oboe|bassoon)\b/, 'clarinet'],
  ['harp', /\bharps?\b/, 'nylon_guitar'],
  ['banjo', /\b(banjo|mandolin|ukulele)\b/, 'steel_guitar'],
  ['accordion', /\b(accordion|harmonica)\b/, 'organ'],
  ['music box', /\b(music box|chimes|glockenspiel|celesta)\b/, 'electric_piano'],
]
const MOD = [
  ['punch', /\bpunch(y|ier)?\b/],
  ['delay', /\b(delay|echo(es)?)\b/],
  ['stutter', /\b(stutter|chop(s|ped|py)?)\b/],
  ['answer', /\banswer( me| back)?\b/],
  ['side', /\b(side to side|pan(ning)?|ear to ear)\b/],
  ['pile', /\b(pile( up)?|octaves)\b/],
  ['cathedral', /\b(cathedral|reverb|church|(big|large|huge) (room|hall))\b/],
  ['shimmer', /\b(shimmer|sparkle)\b/],
  ['breathe', /\b(breathe|pump(ing)?|swell)\b/],
  ['ghost', /\bghost(ly)?\b/],
]
const FEEL = [
  ['jazzy', /\b(jazz(y)?|swing|brushes)\b/],
  ['mellow', /\b(mellow|gentle|calm|peaceful|relaxing|sad|slow and soft|soft and slow|ballad)\b/],
  ['driving', /\b(driving|hip ?hop|heav(y|ier)|hard(er)?)\b/],
  ['rolling', /\b(rolling|bouncy|rock)\b/],
  ['steady', /\b(steady|straight|simple beat)\b/],
  ['waltz', /\bwaltz\b/],
]
// Someone who wants to listen, and the kind of piece they have in mind.
const KIND = [
  ['metal', /\b(metal|thrash|hard rock|headbang\w*|heavy (riffs?|music|song|guitars?|one))\b/],
  ['jazzy', /\b(jazz(y)?|swing(ing)?|lounge)\b/],
  ['lullaby', /\b(lullaby|sleep(y)?|bedtime|music box)\b/],
  ['waltz', /\bwaltz\b/],
  ['bossa', /\b(bossa( nova)?|latin|beach|tropical|summer)\b/],
  ['beat', /\b(beats?|hip ?hop|rap|groov(e|y)|funky|modern|cool|dr ,? ?dre|driving)\b/],
  ['upbeat', /\b(upbeat|happy|cheerful|pop|fun|dance|lively|fast|rock)\b/],
  ['christmas', /\b(christmas(sy|y)?|festive|holiday|wintry|winter|snow(y)?)\b/],
  ['folk', /\b(folk(sy)?|country|campfire|guitar)\b/],
  ['grand', /\b(grand|epic|cinematic|movie|dramatic|big|sad|sweeping)\b/],
  [
    'cozy',
    /\b(cozy|cosy|fire(side)?|calm|mellow|relax(ing|ed)?|gentle|peaceful|soft|quiet|slow|warm|pretty|nice|romantic|background)\b/,
  ],
]
const MAKE =
  /\b(original|compose|surprise me|music box|background music|(make|made) (me )?(up )?(a|an|some|something|your own)\b.*\b(up|songs?|music|tunes?|pieces?|beat|original)|make up|(write|create) (me )?(a|an|some|something)|(your|you) own (songs?|music|tunes?|pieces?)|(i|we) (just )?(want|like) to (just )?listen|for me to listen|(do not|don't) (want|have) to play|something (you|new|different)\b.*\b(made|make)|play for me)\b/
// Anything but Christmas. What is left of the sentence says what they do want.
const PLAIN =
  /(,? ?\b(that|which|and|but))?( ?('s|is|are|was)\b)? ?\b(not|no|non|isn't|aren't|wasn't|other than|except( for)?|but|besides|without|instead of|less|(don't|do not) (want|like)|(tired|sick) of)[ ,]+((more|any|a|an|the|so|very|about)\b ?)*(christmas(sy|y)?|carols?|holiday|festive)( (?<what>songs?|music|tunes?|carols?|ones?|pieces?|stuff))?\b/
const ACT = [
  [
    'softer',
    /\b(soft(er|ly)?|quiet(er)?|less loud|gentler|lower|turn(ed)?\b.*\bdown|(too|so) loud|down a (bit|little))\b/,
  ],
  ['louder', /\b(loud(er)?|turn(ed)?\b.*\bup|up a (bit|little)|can'?t hear|more)\b/],
  ['simpler', /\b(simpler|less busy|sparser|calmer|easier|fewer)\b/],
  ['busier', /\b(busier|fuller)\b/],
  ['again', /\b(different|another|something else|change (it|that|the)|rewrite|new)\b/],
  ['solo', /\b(just|only|solo)\b/],
  [
    'off',
    /\b(get rid of|(don'?t|do not) (like|want|need)|leave out|ditch|away|stop|mute|drop|kill|remove|take out|take away|lose|cut|no more|no|without|turn off|off|out|hush)\b/,
  ],
  [
    'on',
    /\b(add|bring|start|give|get|play|with|unmute|turn on|want|need|let'?s have|come in|join|put|back|on|in)\b/,
  ],
]
const pick = (table, t) => table.find(([, re]) => re.test(t))?.[0] ?? null
const WORDS = {
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  'a hundred': 100,
  'one hundred': 100,
}

// Plain requests to tool calls. Returns null when it is not sure.
// The volume of everything, on the Sing screen. One player's volume, and keys that go up and down, are for the rest of the reader.
function loudness(text) {
  const t = String(text)
      .toLowerCase()
      .replace(/\u2019/g, "'"),
    down = /\b(down|softer|quieter|quiet|lower|less loud|(too|so) loud)\b/.test(t),
    up = /\b(up|louder|higher|(too|so) (quiet|soft))\b/.test(t)
  if (
    /\b(can'?t|cannot|can not|couldn'?t|could not|hard to|barely|hardly) (even )?hear (you|kai|calliope)\b|\b(speak|talk) (up|louder)\b|\b(turn )?(yourself|your voice) (up|louder)\b/.test(
      t,
    )
  )
    return { what: 'kai', change: 'up' }
  if (
    /\b(can'?t|cannot|can not|couldn'?t|could not|hard to|barely|hardly) (even )?hear (myself|ourselves|(my|our) (own )?(voice|singing))\b|\bdrown(s|ing|ed)? (me|us) out\b|\bdrown(s|ing|ed)? out (my|me)\b/.test(
      t,
    )
  )
    return { what: 'music', change: 'down' }
  if (
    /\b(talk|speak) (softer|quieter|more quietly)\b|\b(yourself|your voice) (down|softer|quieter)\b/.test(
      t,
    )
  )
    return { what: 'kai', change: 'down' }
  if (
    /\b(key|pitch|steps?|octave|tempo|speed|slower|faster)\b/.test(t) ||
    (pick(PART, t) && pick(PART, t) !== 'everyone')
  )
    return null
  const all =
    /\b(music|volume|sound|band)\b/.test(t) ||
    /^(?:.*\b(?:kai|calliope)\b[ ,]*)?(?:please )?(?:it'?s |that'?s |make it |a (?:bit|little) |turn it |turn that |just |much |way |too |so )*(louder|softer|quieter|loud|quiet|down|up)(?: (?:a (?:bit|little)|please))*[.!]?$/.test(
      t,
    )
  if (all && /(?:too|so) (quiet|soft)\b/.test(t)) return { what: 'music', change: 'up' }
  return all && down !== up
    ? { what: 'music', change: down ? 'down' : 'up' }
    : all && down
      ? { what: 'music', change: 'down' }
      : null
}
// "Drums at 40 percent" and "keep the drums off" name the state they want, so they are read before anything that sounds like a change.
const TENS = {
  ten: 10,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  'a hundred': 100,
  'one hundred': 100,
}
function share(text) {
  const t = String(text).toLowerCase(),
    n = /\b(\d{1,3}) ?(?:%|per ?cent\b)/.exec(t)
  if (n) return { percent: +n[1] }
  const w =
    /\b(ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|a hundred|one hundred) per ?cent\b/.exec(
      t,
    )
  if (w) return { percent: TENS[w[1]] }
  return /\bhalf (?:the )?volume\b|\bhalf as loud\b/.test(t)
    ? { percent: 50 }
    : /\b(?:full|normal) volume\b/.test(t)
      ? { percent: 100 }
      : null
}
function precise(text, ctx) {
  const t = String(text)
      .toLowerCase()
      .replace(/[\u2018\u2019]/g, "'"),
    part = pick(PART, ctx.singing || ctx.made ? t.replace(/\b(the )?piano\b/g, 'band piano') : t),
    n = share(t),
    say = (reply) => [{ name: 'say', args: { reply } }]
  if (n && !pick(MOD, t)) {
    if (part && part !== 'everyone')
      return n.percent > 150
        ? say('150 percent is as loud as one player goes.')
        : [{ name: 'level', args: { part, percent: n.percent } }]
    if (/\b(music|volume|everything|everyone|sound|band)\b/.test(t))
      return ctx.simple
        ? [{ name: 'level', args: { part: 'music', percent: Math.min(100, n.percent) } }]
        : say('Name one player, like drums at 40 percent. The up and down arrow keys change everything.')
  }
  if (/\b(keep|leave)\b.*\b(off|out|muted?|silent)\b/.test(t) && !/\b(record|loop|click)\b/.test(t))
    return part && part !== 'everyone'
      ? [{ name: 'band', args: { part, action: 'off' } }]
      : say('Tell me which player, like keep the drums off. I have not changed anything.')
  if (/^\W*(?:kai\W+)?(keep|leave) (it|that|this) (going|playing|like (this|that)|as it is)\b/.test(t))
    return say(
      ctx.playing
        ? 'I will carry on just like this.'
        : 'Nothing is playing yet. Say play when you are ready.',
    )
  return null
}
// A memory, or a change to the scene that is on.
function scenic(text, ctx) {
  const t = String(text)
      .toLowerCase()
      .replace(/[\u2018\u2019]/g, "'"),
    say = (reply) => [{ name: 'say', args: { reply } }],
    where = () =>
      say(
        ctx.simple
          ? 'That changes a scene. Tap Take me back and tell me a memory first.'
          : 'Scenes are on the Sing screen, under Take me back.',
      )
  if (
    /\b(videos?|movie|film|clip)\b/.test(t) &&
    /\b(make|save|export|turn|create|record|want|get|give)\b/.test(t) &&
    !/\b(games?|cards?|gifts?)\b/.test(t)
  )
    return /\bhow\b/.test(t)
      ? say('Open a scene, under Take me back, then tap Video at the top.')
      : ctx.scene && ctx.simple
        ? [{ name: 'make_video', args: {} }]
        : say(
            ctx.simple
              ? 'I make videos from scenes. Tell me a memory, under Take me back, and then ask again.'
              : 'I make videos from scenes. They are on the Sing screen, under Take me back.',
          )
  // The ones they kept. "Memory" by itself is a song she does not have.
  if (!/\b(songs?|cats)\b/.test(t) && !/\b(video|movie|clip)\b/.test(t)) {
    if (
      /\b(open|show|play|see|find|go back to|bring back|what|which|list)\b.*\bmemories\b|\b(open|show|play|find|go back to|bring back)\b.*\b(my|our|the|that)\b.*\bmemory\b/.test(
        t,
      )
    )
      return [
        {
          name: 'open_memory',
          args: {
            name: (
              /\bmemor(?:y|ies) (?:of|from|about)\b (.+)$/.exec(t)?.[1] ??
              /\b(?:my|our|the|that)\b (.*?) ?\bmemor(?:y|ies)\b/.exec(t)?.[1] ??
              ''
            )
              .replace(/^(the|my|our)\b ?/, '')
              .replace(/[^a-z0-9' ]/g, '')
              .trim(),
          },
        },
      ]
    if (
      /^\W*(?:(?:hey |ok )?(?:kai|calliope)\W+)?(?:please )?(?:keep|save|remember)\b (?:this|that|it|the|my)\b ?(?:scene|memory|moment|one|version|picture)?(?: for (?:me|later))?(?: please)?\W*$/.test(
        t,
      )
    ) {
      if (ctx.scene) return [{ name: 'keep_scene', args: {} }]
      if (/\b(scene|memory|moment)\b/.test(t))
        return say(
          ctx.simple
            ? 'Tell me a memory first, under Take me back. Then I can keep it.'
            : 'Scenes are on the Sing screen, under Take me back.',
        )
    }
  }
  const told =
    /\b(?:take me back to|i remember|remember when|reminds me of|make (?:me )?a scene (?:of|from|about)|a memory of)\b\s*(.{4,})/.exec(
      t,
    )
  if (told)
    return ctx.simple
      ? [
          {
            name: 'scene',
            args: {
              memory: String(text)
                .slice(told.index)
                .replace(
                  /^(take me back to|make (?:me )?a scene (?:of|from|about)|a memory of)\s*/i,
                  '',
                ),
            },
          },
        ]
      : where()
  // A band or a song she knows by name but does not have: her own music in that spirit, never a list of what else there is. Show tunes, and anything to sing, still get the plain answer below.
  if (
    /^\W*(?:kai\W+)?(?:(?:can|could|would) you\W+)?(?:please\W+)?(?:play|put on|do|give me|make|something (?:like|by)|let'?s (?:hear|play)|i(?:'d| would)? (?:want|like|wanna)(?: to)? (?:hear|play|listen to))\b/.test(
      t,
    )
  ) {
    const g = identify(text)
    if (g && !g.have && g.kind !== 'stage' && g.sure > 0.85)
      return ctx.simple ? [{ name: 'scene', args: { memory: String(text).trim() } }] : where()
  }
  if (/^\W*(?:kai\W+)?take me back\W*$/.test(t)) return say('Tell me a song from a time you loved.')
  const light = /\b(lights?|colou?rs?|stage)\b/.test(t) && Object.keys(LIGHTS).find((k) => t.includes(k))
  if (light) return ctx.scene ? [{ name: 'scene_change', args: { to: `${light} lights` } }] : where()
  if (/\b(lights?|lighting)\b/.test(t) && /\b(make|turn|set|change|keep|dim)\b/.test(t) && !find(t))
    return ctx.scene ? say(`I can make the lights ${Object.keys(LIGHTS).join(', ')}.`) : where()
  if (/\b(hazy|hazier|psychedelic|dream(y|ier)|trippy)\b/.test(t))
    return ctx.scene ? [{ name: 'scene_change', args: { to: 'dreamy' } }] : where()
  if (
    ctx.scene &&
    /\b(back to|bring back|the) (the )?(original|first (one|version)|how it was)\b/.test(t)
  )
    return [{ name: 'scene_change', args: { to: 'original' } }]
  const mood =
    ctx.scene &&
    /\b(make|a (bit|little)|much)\b/.test(t) &&
    !pick(PART, t) &&
    [
      ['bigger', /\b(bigger|epic|huge)\b/],
      ['bright', /\b(brighter|happier|sunnier)\b/],
      ['quiet', /\b(calmer|gentler|more intimate)\b/],
    ].find(([, re]) => re.test(t))
  return mood ? [{ name: 'scene_change', args: { to: mood[0] } }] : null
}
// Songs one after another: all of a kind, or the ones they named. While one plays, others can wait their turn.
const PLAYS = /\b(play|sing|do|hear|start|put on|give me|go through|run through)\b/,
  SEVERAL =
    /\b(carols|songs|tunes|hymns|music|program(me)?|them|everything|(the )?(list|set|lot))\b|\bevery (single )?([a-z]+ )?(carol|song|tune|hymn|one)\b/,
  LINED = /\b(in a row|back to back|one after (another|the other)|non ?stop|straight through)\b/
const following = (ctx) => after(ctx.lesson, ctx.plain ? OTHERS : program(ctx.today)).title
function inRow(t, ctx) {
  const one = (name, args) => [{ name, args }],
    say = (reply) => one('say', { reply }),
    next = ctx.next ?? []
  if (/^(what|which)\b.*\bnext( song| one| carol)?$/.test(t) && ctx.singing)
    return say(
      next.length
        ? `Next is ${names(next.slice(0, 3).map((x) => x.split(' (')[0]))}${next.length > 3 ? `, and ${next.length - 3} more` : ''}.`
        : 'This is the last one. Which song would you like after it?',
    )
  if (
    ctx.singing &&
    /^(skip( (it|this|that|ahead|to the next))?( (song|one|carol))?|(play )?(the )?next( (song|one|carol))?)$/.test(
      t,
    )
  )
    return next.length
      ? one('transport', { action: 'skip' })
      : one('sing', { song: following(ctx), fade: true })
  if (/\b(teach|learn|lesson|what|which|how|do you|fade|segue|slide|switch|change|move)\b/.test(t))
    return null
  const named = findAll(t).map((s) => s.title)
  if (named.length > 1)
    return one('songs', {
      songs: named,
      when: ctx.singing && ctx.playing && /^(and )?(then|next|after)\b/.test(t) ? 'after_this' : 'now',
    })
  if (named.length)
    return ctx.singing &&
      ctx.playing &&
      /^(and )?(then|next)\b|\bnext$|\bafter (this|that|it)\b|\bafterwards?$/.test(t)
      ? one('songs', { songs: named, when: 'after_this' })
      : null
  if (
    /\b(louder|softer|quieter|faster|slower|lower|higher|again|down|up|away|out|off|stop|no|original|own|something)\b/.test(
      t,
    )
  )
    return null
  const kind = /\b(broadway|show ?tunes?|musicals?)\b/.test(t)
    ? 1
    : /\b(carols?|christmas|holiday)\b/.test(t)
      ? 0
      : 2
  if (!PLAYS.test(t) || !SEVERAL.test(t)) return null
  return /\b(all|every|everything|(whole|full|entire|complete) (program(me)?|list|set|lot))\b/.test(t) ||
    LINED.test(t) ||
    (kind < 2 && /\b(carols|songs|tunes|music)\b/.test(t))
    ? one('songs', {
        songs: ctx.plain && kind === 2 ? OTHERS.map((s) => s.title) : [Object.keys(ROWS)[kind]],
        when: 'now',
      })
    : null
}
// On the Sing screen there is no loop recorder and no click, so she says where those are.
// Something named to jam on. "open" marks a song that is not in the book, which a model may know.
function jamming(text, ctx) {
  const by = moveTo(text, ctx.jam?.key ?? ctx.key)
  if (by) return [{ name: 'key', args: { change: by } }]
  if (by === 0) return [{ name: 'say', args: { reply: 'We are in that key already.' } }]
  if (find(text.toLowerCase()) && !/\bchords?\b/i.test(text)) return null
  const w = wantsJam(text, { simple: !!ctx.simple }),
    g =
      !w &&
      !ctx.simple &&
      /^\W*(?:kai\W+)?(?:(?:can|could|would) you\W+)?(?:please\W+)?(?:play|do|let'?s play)\b/i.test(
        text,
      ) &&
      !/\b(like|something|some)\b/i.test(text)
        ? identify(text)
        : null
  if (g?.title && !g.have && g.sure > 0.85)
    return Object.assign(
      [{ name: 'jam_on', args: { song: g.title, key: '', chords: '', feel: '', bpm: 0 } }],
      { open: true },
    )
  if (!w) return null
  if (w.missing)
    return Object.assign(
      [{ name: 'jam_on', args: { song: w.missing, key: '', chords: '', feel: '', bpm: 0 } }],
      { open: true },
    )
  if (w.only)
    return [
      { name: 'tempo', args: { bpm: w.bpm } },
      { name: 'jam', args: { action: 'start' } },
    ]
  return [{ name: 'jam_on', args: w }]
}
// Animals: what one says, one on the keys, or one to play the tune. Only when it is plainly about the sound, because plenty of songs have a bird or a wolf in the title.
const CRY =
    /\b(sounds?|noises?|calls?|call out|howls?|growls?|roars?|hoots?|meows?|croaks?|ribbits?|squawks?|chirps?|bellows?|rumbles?|cry|voices?)\b/,
  NOT_HERE =
    /\b(cows?|dogs?|pupp(?:y|ies)|lions?|tigers?|ducks?|pigs?|horses?|sheep|goats?|roosters?|chickens?|monkeys?|fox(?:es)?|dolphins?|seals?|snakes?|turkeys?|donkeys?|geese|goose|gorillas?|crickets?|bees?|dinosaurs?|reindeer)\b/
function wild(text, ctx) {
  const t = String(text)
      .toLowerCase()
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[^a-z0-9' ]+/g, ' ')
      .replace(/\b(kai|calliope|please|can you|could you|would you|will you)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
    one = (name, args) => [{ name, args }]
  const list = () =>
    one('say', {
      reply: `I have a ${ANIMALS.slice(0, -1)
        .join(', a ')
        .replace(/\ba (?=[aeiou])/g, 'an ')} and a ${ANIMALS.at(-1)}. Which one?`,
      offers: [
        ['Owl', 'what does the owl say'],
        ['Bear', 'what does the bear say'],
        ['Cat on my keys', 'make me sound like a cat'],
      ],
    })
  if (find(t) || /\b(stop|no|without|teach|learn)\b/.test(t)) return null
  const a = animalIn(t),
    asks = /^what (does|do|sound|noise|is the sound)\b.*\b(say|sounds?|noise|make|go|like)\b/.test(t),
    mine =
      /\b(make me|sound like|(put|get|have|give|make|play|turn|change|switch|set)\b.*\bmy (keys|sound|keyboard|piano)|(i want|let me|can i|i'd like) (to )?(play|be|sound)|(turn|switch|change) me)\b/.test(
        t,
      ),
    wants = /^(play|make|do|be|give|let|hear|i|sound|can|now|and|another|more|how|show|bring)\b/.test(t)
  if (!a) {
    if (
      /\banimals?\b/.test(t) &&
      !/\bparty animals?\b/.test(t) &&
      (CRY.test(t) || /^(what|which|do you|are there|show|play|any|animals?)\b/.test(t))
    )
      return list()
    const gap = NOT_HERE.exec(t)
    return gap && (asks || (CRY.test(t) && wants))
      ? one('say', {
          reply: `I do not have a ${gap[1]} yet. I do have an owl, a bear, a wolf and a cat, and eight more.`,
          offers: [
            ['Wolf', 'what does the wolf say'],
            ['Walrus', 'what does the walrus say'],
            ['Elephant', 'what does the elephant say'],
          ],
        })
      : null
  }
  if (asks) return one('animal', { animal: a })
  if (
    ctx.made &&
    LEADS.includes(a) &&
    /\b(on|with|by|to|as) (a |an |the |some )?[a-z ]*$/.test(t) &&
    /\b(play|do|put|try|switch|change|make|tune|lead|melody)\b/.test(t) &&
    !mine
  )
    return one('make', { style: ctx.made.style, lead: a, change: true })
  if (mine) return one('sound', { instrument: a })
  return (CRY.test(t) && (wants || t.split(' ').length <= 4)) ||
    /^(play|do|be|hear|let me hear|let's hear|i want to hear) (me )?(a|an|the) [a-z]+( ?hog| ?bird)?$/.test(
      t,
    )
    ? one('animal', { animal: a })
    : null
}
export function read(text, ctx = {}) {
  const beast = wild(text, ctx)
  if (beast) return beast
  const v = ctx.simple && !share(text) && loudness(text)
  if (v) return [{ name: 'volume', args: v }]
  // Chords they name, and a twelve bar blues. A chart longer than that band can hold goes to the jam band, which takes 32 bars.
  const named = chordsIn(text)
  if (named && !(named.chords?.length > 16))
    return [
      {
        name: 'chords',
        args: {
          chords: named.chords?.join(' ') ?? `blues in ${named.blues}`,
          feel: named.feel ?? 'easy',
        },
      },
      ...(named.bpm ? [{ name: 'tempo', args: { bpm: named.bpm } }] : []),
    ]
  const dear = nameIn(text, ctx)
  if (dear || (dear === '' && ctx.lesson === BIRTHDAY))
    return [{ name: 'birthday', args: { name: dear } }]
  if (dear === '') return [{ name: 'sing', args: { song: BIRTHDAY } }]
  const exact = precise(text, ctx) ?? jamming(text, ctx) ?? scenic(text, ctx)
  if (exact) return exact
  // Asked to sing herself, she brings in the choir. It is the only voice in the band.
  const calls = /\b(can|could|will|would) you (please )?sing( along)?( with (me|us))?( too)?\W*$/i.test(
    text,
  )
    ? [{ name: 'band', args: { part: 'voices', action: 'on' } }]
    : parse(text, ctx)
  // Before there is a song or a chord, only the drums have anything to play.
  if (
    ctx.simple &&
    !ctx.singing &&
    !ctx.playing &&
    !ctx.lesson &&
    !ctx.made &&
    !ctx.chords?.length &&
    calls?.length &&
    calls.every((c) => c.name === 'band' && c.args.action === 'on' && c.args.part !== 'drums')
  )
    return [
      {
        name: 'say',
        args: {
          reply: `Pick a song first, and then I will bring in the ${PARTS[calls[0].args.part]?.name.toLowerCase() ?? 'band'}.`,
          offers: songOffers(ctx),
        },
      },
    ]
  if (
    !ctx.simple ||
    !calls?.some((c) => c.name === 'loop' || c.name === 'click' || c.args.action === 'new')
  )
    return calls
  return [
    {
      name: 'say',
      args: {
        reply:
          'That is in the Studio, one tap from the list of songs. Here, we sing. Which song would you like?',
      },
    },
  ]
}
function parse(text, ctx) {
  let t = ` ${text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' , ')
    .replace(/\s+/g, ' ')} `
  // She answers to both names, wherever they come. A real iPhone wrote Kai as Ty and Hi.
  t = t
    .replace(
      new RegExp(`^\\s*(?:(?:hey|hi|ok|okay|so)\\s*,?\\s*)?(?:${LIKE})\\b(?=\\s*,|\\s+\\w)\\s*,?`),
      ' ',
    )
    .replace(
      /\b(?:(?:hey|hi|ok|okay)\s*,?\s*)?(?:calliope|calliopee|caliope|kaliope|cali ope|kai)\b\s*,?/g,
      ' ',
    )
    .replace(/\bi am\b/g, "i'm")
    .replace(/\bwhat can you\b/g, 'what can i')
    .replace(
      /\b(sing|play|take|move|put|make) (it|this|that)(?= (a |one |much |way |up|down|lower|higher|in a))/g,
      ' ',
    )
    .replace(
      /\b(please|could you|can you|would you|will you|i'd like( you)? to|let's|go ahead and|for me|now|for a (second|minute|moment))\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(, )+|( ,)+$/g, '')
    .trim()
  const plain = PLAIN.exec(t)
  if (plain) {
    t = t
      .replace(PLAIN, ' ')
      .replace(/\b(some|any|an?) *$/, `$1 ${plain.groups.what ?? 'song'}`)
      .replace(/\s+/g, ' ')
      .trim()
    ctx = { ...ctx, plain: true }
  }
  const one = (name, args) => [{ name, args }],
    say = (reply, offers) => one('say', { reply, ...(offers ? { offers } : {}) }),
    three = (more) => songOffers(ctx, more),
    which = (lead, o) => say(`${lead} ${suggest(o)}? Which one?`, o)
  if (plain && /^(i|i'm|we|we're)?$/.test(t))
    return ctx.made ? one('make', { style: 'cozy' }) : which('No carols, then. How about', three())
  if (!t) return say('I am here. Play me something.')
  // Thanks and praise come first in a sentence, and often have the real request behind them.
  const THANKS = '(?:thanks?(?: you)?|cheers)(?: (?:so much|very much|a lot))?',
    PRAISE =
      "(?:(?:that|it|this)(?:'s| was| sounds?| is)? |sounds )?(?:so |really |very |just )?(?:good|great|nice|lovely|beautiful|amazing|wonderful|perfect|well done|bravo|i (?:love|like) (?:it|that))(?: job| one)?"
  const thanked = new RegExp(`^${THANKS}\\b|\\b${THANKS}$`).test(t)
  t = t.replace(new RegExp(`^${THANKS}\\b[ ,]*|[ ,]*\\b${THANKS}$`, 'g'), '')
  if (/^good ?(night|bye)\b|^(night night|bye( bye)?|see you)\b/.test(t))
    return say(
      ctx.simple
        ? 'Good night. That was fun.'
        : 'Good night. Press Save first if you want to keep this one.',
    )
  const praised = new RegExp(`^${PRAISE}(?= ?,|$)[ ,]*`)
  if (praised.test(t)) {
    t = t.replace(praised, '')
    if (!t) return say('That was a good one. Keep going.')
  }
  if (!t) return say(thanked ? 'Any time.' : 'I am here. Play me something.')
  if (/^i love you\b/.test(t)) return say('That is kind of you. Play me another one.')
  const lost =
    /\bi'm lost\b|\blost my place\b|\bwhere (are|were) we\b|\b(that|this|the) line again\b|\bgo back a (line|bit|little)\b/.test(
      t,
    )
  if (lost && ctx.singing) return one('find_place', {})
  if (/^(who|what) are you\b|^what(('s| is) this|( does| do) (this|you) do)$|\byour name\b/.test(t))
    return say(
      `I'm ${FULL}, but you can call me ${NAME}. Pick a song and I bring the band, or play something and I follow you.`,
    )
  if (
    /^(a )?(very )?(merry|happy) (christmas|holidays|new year)( to (you|all|everyone))?( (everyone|everybody|all|dear))?( too)?$/.test(
      t,
    )
  ) {
    if (/new year/.test(t)) {
      const auld = SONGS.filter((s) => /^Auld/.test(s.title)),
        o = [...songOffers({}, { list: auld }), ...three().slice(0, 2)]
      return say(`Happy New Year. Shall we sing ${suggest(o)}?`, o)
    }
    const o = three({ list: CAROLS })
    return say(`Merry Christmas. Shall we sing a carol? How about ${suggest(o)}?`, o)
  }
  if (/^(hello|hi|hey|good (morning|evening|afternoon))$/.test(t))
    return say('Hello. Play something, and I will find my way in.')
  if (
    /\b(what can (you|i) (do|say)|help|how does this work|(what|how) (do|should) i (do|start|begin|play)|i'?m (lost|stuck|confused))\b/.test(
      t,
    )
  )
    return say(
      ctx.simple
        ? 'Tap a song, or tap me and say things like: play Silent Night, add sleigh bells, more choir, a little lower, slower, show me the words, or stop.'
        : 'Play any lit letter keys, A to K. Then say things like: play Silent Night, play C G A minor F, jam with me, bring in the bass, softer drums, no strings, a bit slower, what key am I in, teach me Silent Night, fade out, or stop.',
    )
  const asked = singer(t, ctx)
  if (asked) return asked
  // Their own voice with the band.
  if (
    ctx.simple &&
    !/\bloops?\b/.test(t) &&
    (/\b(record|recording)\b.*\b(me|us|my|myself|ourselves|our|this|the|it|singing|voices?)\b/.test(t) ||
      /\bsing (it |this |along )?and (keep|save) (it|this)\b/.test(t))
  )
    return /\bhow\b/.test(t)
      ? say(
          'Pick a song and tap Record, at the top. I play it from the start and record you with the band.',
        )
      : [{ name: 'record_voice', args: {} }]
  // A loop, a beat or a song made for them, not recorded by them.
  if (
    /\b(create|make|design|build|write|compose)\b (me |up )*(a|an|another|some|your own) ([a-z]+ )?(loops?|songs?|beats?|tunes?|music|pieces?)\b/.test(
      t,
    ) &&
    !/\b(how|record|my|this|that|it)\b/.test(t)
  )
    return one('make', { style: pick(KIND, t) ?? (/\b(loop|beat)/.test(t) ? 'beat' : 'cozy') })
  if (/\bhow\b.*\b(record|loop)\b/.test(t))
    return say(
      ctx.simple
        ? 'Loops are in the Studio, one tap from the list of songs. Here, we sing.'
        : 'Press Space, play for a few bars, then press Space again. What you played goes round.',
    )
  const kept = /^(keep|leave) (the |all the )?(.+?)( (in|on|there|going|playing))?$/.exec(t),
    stay = kept && pick(PART, kept[3])
  if (stay) return one('band', { part: stay, action: 'on' })
  if (
    /\bsave (it|this|that|my|the)\b|^save\b|^keep (it|this|that|this one|that one)$|\bkeep (this|that|my) (loop|song|one|tune)\b/.test(
      t,
    )
  )
    return say(
      ctx.simple
        ? 'Songs are always here, so there is nothing to save. Your own loops are saved in the Studio, under Loops.'
        : 'Press Save, just above the picture, and give it a name. Open brings it back.',
    )
  if (/\b(i )?made a mistake\b|\bwrong (note|key)\b|^oops\b/.test(t))
    return say('No harm done. Keep playing, or say undo that to take back the last change.')
  if (/\bundo\b|\btake that back\b/.test(t)) return one('transport', { action: 'undo' })
  if (/\bredo\b/.test(t)) return one('transport', { action: 'redo' })
  if (
    /^(can|could|do|will) you (play|do|know|use|loop) (some |any |my |the )?chords?\b|^(play|name|say|use|loop|give me|pick) (some |my |the |a few )?chords?( for me)?$|\bhow (do|can|would) (i|you|we) .*\bchords?\b/.test(
      t,
    )
  )
    return say(
      'Yes. Say them in order, one for each bar, like play C G A minor F. Or ask for a twelve bar blues in E. The band goes round, and the tune is yours.',
      [
        ['C G A minor F', 'play C G A minor F'],
        ['Twelve bar blues in E', 'play a twelve bar blues in E'],
        ['D minor seven, G seven, C', 'play D minor seven, G seven, C major seven with a swing beat'],
      ],
    )
  if (/\b(what|which) (key|chords?|notes?)\b|\bwhat am i playing\b|\bwhat are the chords\b/.test(t))
    return one('inspect', {})
  if (
    /\b(sheets?( music)?|musical notes|(show|see|read|hide)( me)? the (notes|music|score|staff))\b/.test(
      t,
    )
  )
    return one('sheet', { on: !/\b(hide|close|off|no|without|away)\b/.test(t) })
  if (/\b(words|lyrics)\b/.test(t))
    return one('words', { on: !/\b(hide|close|off|no|without)\b/.test(t) })
  if (
    /^(stop|end|turn off|that's enough|enough)( of| with)? (the |this |these |all the )?(christmas )?(music|songs?|carols?)$/.test(
      t,
    )
  )
    return one('transport', { action: 'stop' })
  const lined = inRow(t, ctx)
  if (lined) return lined
  // Listening: a piece of Kai's own. While one plays, "another one" is a new piece and "on guitar" is the same piece in other hands.
  const kind = pick(KIND, t),
    leader = ctx.made && /\b(on|with|by|to) (a |an |the |some )?[a-z ]*$/.test(t) ? pick(INS, t) : null,
    listen =
      !find(t) &&
      !/\b(teach|learn|record|stop|loop|louder|softer|carols?|songs? (do|can)|what|which|how)\b|^(is|was|are|did|do) /.test(
        t,
      )
  if (
    listen &&
    ctx.made &&
    /\b(another|next|different|new|something else) ?(one|song|piece|tune|music)?\b/.test(t) &&
    !pick(PART, t)
  )
    return one('make', kind ? { style: kind } : { style: ctx.made.style })
  if (
    listen &&
    leader &&
    LEADS.includes(leader) &&
    /\b(play|do|put|try|switch|change|make|tune|lead|melody)\b/.test(t) &&
    !/\b(add|bring)\b/.test(t)
  )
    return one('make', { style: ctx.made.style, lead: leader, change: true })
  if (
    listen &&
    (MAKE.test(t) ||
      (plain
        ? /^(play |hear )?(me )?(something|anything|some music|music)( for me)?$/
        : /^play (me )?(something|anything|some music|music)( for me)?$/
      ).test(t))
  )
    return one('make', {
      style: kind ?? (ctx.simple && !ctx.plain && carolTime(ctx.today) ? 'christmas' : 'cozy'),
    })
  if (
    listen &&
    kind === 'folk' &&
    !ctx.playing &&
    !ctx.chords?.length &&
    /\bguitar\b/.test(t) &&
    /\b(play|hear|some)\b/.test(t) &&
    !/\b(i|me|my|let me)\b.*\bplay\b/.test(t)
  )
    return one('make', { style: 'folk', lead: 'steel_guitar' })
  // Christmas music means the carols, unless they ask for something of Kai's own.
  if (
    listen &&
    kind &&
    !/\bchristmas (songs?|music|tunes?)\b/.test(t) &&
    !(ctx.playing && !ctx.made) &&
    (!pick(PART, t) || kind === 'beat') &&
    /\b(play|give me|want|hear|like|put on|how about|try|something|some|a) \b/.test(t) &&
    /\b(something|some|music|a (nice |good |cool |slow |soft )?[a-z]+( (tune|piece|song|beat|nova))?$)\b/.test(
      t,
    ) &&
    !/\b(it|this|that)\b/.test(t)
  )
    return one('make', { style: kind })
  const song =
      (/\b(fade|go|move|switch|segue)\b/.test(t) && find(/\b(?:into|to)\b(.+)$/.exec(t)?.[1] ?? '')) ||
      find(t),
    teach = /\b(teach|learn|lesson|show me how|practi[cs]e)\b/.test(t),
    other =
      /\b(slower|faster|lower|higher|softer|louder|quieter)\b/.test(t) ||
      (/\bbells?\b/.test(t) &&
        (!/\bjingle\b/.test(t) || (/\b(add|more|some|extra)\b/.test(t) && !/\b(play|sing)\b/.test(t))))
  if (song && !other && !/\bsong\b.*\bwhole\b/.test(t)) {
    if (/^(stop|end|turn off|no more)\b/.test(t)) return one('transport', { action: 'stop' })
    return teach
      ? one('lesson', { song: song.title })
      : one('sing', {
          song: song.title,
          ...(/\b(fade|segue|slide|move|switch|change|go|then|next)\b/.test(t) ? { fade: true } : {}),
        })
  }
  if (/\bmemory\b|\brainbow\b/.test(t))
    return say(
      'I do not have that one yet. Play it on the keys and I will follow you. Or try Someone to Watch Over Me, which is close in mood.',
      [
        ['Someone to Watch Over Me', 'play Someone to Watch Over Me'],
        ...three({ list: SONGS.filter((s) => s.show && !/Watch Over/.test(s.title)) }).slice(0, 2),
      ],
    )
  if (/\bbroadway\b|\bshow ?tunes?\b|\bmusicals?\b/.test(t))
    return say(
      `From Broadway I know ${SONGS.filter((s) => s.show)
        .map((s) => s.title)
        .join(', ')}. Which one?`,
      SONGS.filter((s) => s.show).map((s) => [s.title, `play ${s.title}`]),
    )
  if (ctx.singing && /\b(another|next|different|new) (one|song|carol|tune)\b/.test(t))
    return one('sing', { song: following(ctx), fade: true })
  if (/\bfade\b/.test(t)) return one('transport', { action: 'fade' })
  if (
    ctx.singing &&
    /\b(start (over|again)|from the (top|start|beginning)|again|one more time|once more)\b/.test(t)
  )
    return one('transport', { action: 'play' })
  if (/\b(teach|learn|lesson)\b/.test(t))
    return which('I can teach you any song I know. How about', three({ ask: 'teach me' }))
  if (/\bstop (jamming|adding|following)\b/.test(t)) return one('jam', { action: 'stop' })
  if (
    /\b(jam|jamming|play with me|play along|join (me|in)|accompany|back me up|follow me|come in with me)\b/.test(
      t,
    ) &&
    !pick(PART, t)
  )
    return one('jam', { action: 'start' })
  if (/\b(whole|full|entire) song\b|\bmake (it|this|that) (into )?a song\b/.test(t))
    return one('loop', { action: 'whole_song' })
  if (
    /\b(carols?|christmas (songs?|music|tunes?)|(what|which|any) (songs?|tunes?)|(a|another|some) (songs?|tunes?))\b/.test(
      t,
    )
  )
    return which(
      `I know ${SONGS.length} songs. How about`,
      three(/\b(carols?|christmas)\b/.test(t) ? { list: CAROLS } : {}),
    )
  if (
    /^(just|only) (me|(the |my )?piano)$|\b(by myself|on my own|take (it|them|that) all away|all of it (off|away)|no band)\b/.test(
      t,
    )
  )
    return one('band', { part: 'everyone', action: 'off' })
  if (/\b(just|only) the loop\b|\bback to the loop\b/.test(t)) return one('loop', { action: 'one_loop' })
  if (/\b(record|loop (this|that|it))\b/.test(t)) return one('loop', { action: 'record' })
  if (/\b(start over|new( empty)? loop|clear (it|everything|the loops?)|clean slate|new song)\b/.test(t))
    return one('transport', { action: 'new' })
  if (/\b(click|metronome)\b/.test(t))
    return one('click', {
      when: /\b(off|no|stop|without)\b/.test(t) ? 'off' : /\brecord/.test(t) ? 'recording' : 'always',
    })
  // Higher and lower move the song to suit the voice, unless they are about one player or the volume.
  const pitch =
    /\b(lower|higher|too (low|high)|(down|up) (a |one |half a? ?)?(key|step|tone|notch|note)s?)\b/.exec(
      t,
    )
  if (pitch && !pick(PART, t) && !/\b(volume|loud|sound|octave|tempo|speed)\b/.test(t)) {
    const up = /\b(higher|too low|up)\b/.test(pitch[0])
    return one('key', {
      change:
        (up ? 1 : -1) *
        (/\b(little|bit|touch|half|slightly|notch|tad)\b/.test(t)
          ? 1
          : /\b(lot|much|way|far)\b/.test(t)
            ? 4
            : 2),
    })
  }
  const num = /\b(\d{2,3})\b/.exec(t),
    said = num ? +num[1] : Object.entries(WORDS).find(([w]) => t.includes(w))?.[1]
  if (said && /\b(tempo|bpm|beats|speed|take it|at|to)\b/.test(t) && !pick(MOD, t))
    return one('tempo', { bpm: said })
  if (/\b(faster|speed (it )?up|quicker|pick it up|too slow|(tempo|speed) up)\b/.test(t))
    return one('tempo', { change: /\b(lot|much|way)\b/.test(t) ? 20 : 8 })
  if (/\b(slower|slow (it |this )?down|too fast|(tempo|speed) down)\b/.test(t))
    return one('tempo', { change: /\b(lot|much|way)\b/.test(t) ? -20 : -8 })
  if (
    /^(stop|stop (it|that|playing|the music)|(that's )?enough|quiet|silence|halt|pause|quit|hold on)$/.test(
      t,
    )
  )
    return one('transport', { action: 'stop' })
  if (
    /^(play|start|start again|once more|one more time|go|again|continue|resume|play (it|that|again|(it|that) (back|again))|from the top)$/.test(
      t,
    )
  )
    return one('transport', { action: 'play' })
  const preset = [
    ['Honky-tonk', /\bhonky ?,? ?tonk\b|\bsaloon\b|\bpiano\b.*\b(old|out of tune)\b|\bold\b.*\bpiano\b/],
    ['Felt', /\bfelt\b/],
    ['Bright pop', /\b(bright|pop) (pop|piano)\b/],
    ['Studio', /\bstudio piano\b/],
    ['Concert', /\bconcert piano\b/],
  ].find(([, re]) => re.test(t))
  if (preset && !/\bupright\b/.test(t)) return one('sound', { preset: preset[0] })
  const mine =
      /\b(make me|sound like|my (keys|sound|keyboard|piano)|i want to (play|be|sound)|switch me|let me (play|be|try|have)|can i (play|be|try|have))\b/.test(
        t,
      ),
    gap = MISSING.find(([, re]) => re.test(t))
  if (gap && !/\b(no|stop|without)\b/.test(t))
    return mine
      ? [
          { name: 'sound', args: { instrument: gap[2] } },
          {
            name: 'say',
            args: {
              reply: `I do not have a ${gap[0]} yet. The ${INSTRUMENTS[gap[2]].name.toLowerCase()} is the closest, so your keys sound like that now.`,
            },
          },
        ]
      : [
          { name: 'band', args: { part: gap[3] ?? 'flute', action: 'on' } },
          {
            name: 'say',
            args: {
              reply: `There is no ${gap[0]} in the band yet, so the ${gap[3] ? `${gap[3]} are` : 'flute is'} taking that part.`,
            },
          },
        ]
  if (mine) {
    const ins = pick(INS, t)
    if (ins && /\b(make me|sound like|my (keys|sound|keyboard|piano)|switch me)\b/.test(t))
      return one('sound', { instrument: ins })
  }
  const mod = pick(MOD, t)
  if (mod && !pick(PART, t))
    return one('sound', { modulator: mod, on: !/\b(off|no|stop|remove|without|lose|less)\b/.test(t) })
  if (
    /\b(switch|change|swap)\b.*\bto\b|\b(i|let me|give me) (want to |wanna )?(play|have|try|be)\b|\bi want (a|an|the)\b|\bmy sound\b/.test(
      t,
    )
  ) {
    const ins = pick(INS, t)
    if (ins && !/\b(band|drummer|bring|add)\b/.test(t)) return one('sound', { instrument: ins })
  }
  // A mood with no part named is a request for a beat in that mood.
  const mood = pick(FEEL, t)
  if (
    mood &&
    !pick(PART, t) &&
    /\b(something|make it|play|give me|want|try|bit|more|waltz)\b/.test(t) &&
    (mood !== 'driving' || /\b(driving|hip ?hop)\b/.test(t))
  )
    return [
      { name: 'band', args: { part: 'drums', action: 'on', feel: mood } },
      ...(/\b(slow|sad)\b/.test(t) ? [{ name: 'tempo', args: { change: -12 } }] : []),
    ]
  // Band requests, one clause at a time. "Bring in the bass and the voices" carries its verb along.
  const calls = []
  let last = null,
    solo = []
  // A title nobody here knows gets an honest answer.
  const miss =
    /^(play|sing|do) (?!with\b|along\b)[a-z' ]{3,60}$/.test(t) &&
    !/\b(it|that|this|something|anything|loud(er)?|quiet(er)?|fast(er)?|slow(er)?|more|less)\b/.test(t)
      ? say(
          `I do not have that one yet. How about ${suggest(three())}? Or play it on the keys and I will follow you.`,
          three(),
        )
      : null
  if (ctx.singing) t = t.replace(/\b(the )?piano\b/g, 'band piano')
  for (const c of t
    .split(/\s*(?:,|\band then\b|\bthen\b|\band\b|\bbut\b|\bwith\b(?= (some|a|the)))\s*/)
    .filter(Boolean)) {
    const part = pick(PART, c),
      feel = pick(FEEL, c)
    let act = /\bno more\b/.test(c)
      ? 'off'
      : part && /\b(more|extra|bigger)\b/.test(c) && part !== 'everyone'
        ? ctx.playing_parts?.includes(part)
          ? 'louder'
          : 'on'
        : /\bbring\b.*\bback\b|\bbring\b|\badd another\b/.test(c)
          ? 'on'
          : /\b(a )?bit more\b.*\b(drum|bass|voice|string|key)|\bmore\b/.test(c)
            ? 'louder'
            : pick(ACT, c)
    if (feel && part === 'drums' && (!act || act === 'on' || act === 'again')) {
      calls.push({ name: 'band', args: { part, action: 'on', feel } })
      last = 'on'
      continue
    }
    if (!part) {
      if (act && calls.length && !['on', 'off'].includes(act)) {
        calls.push({ name: 'band', args: { part: calls.at(-1).args.part, action: act } })
        continue
      }
      if (act && ['softer', 'louder', 'simpler', 'busier'].includes(act) && ctx.playing_parts?.length) {
        calls.push({ name: 'band', args: { part: 'everyone', action: act } })
        last = act
        continue
      }
      if (
        ['softer', 'louder'].includes(act) &&
        !calls.length &&
        /^(it's |that's |make it |turn (it|this|that|everything) |(a )?(bit|little) )?(too |so )?(loud(er)?|soft(er)?|quiet(er)?|up|down)\b/.test(
          c,
        )
      )
        return say(
          ctx.simple
            ? 'It is only you playing. Use the volume buttons to change how loud I am.'
            : 'It is only you playing. The up and down arrow keys change how loud everything is.',
        )
      if (!calls.length) return miss
      continue
    }
    act ??= last ?? 'on'
    if (act === 'solo') {
      solo.push(part)
      last = 'solo'
      continue
    }
    calls.push({ name: 'band', args: { part, action: act } })
    last = act
  }
  if (solo.length) {
    const keep = solo
    for (const p of ctx.playing_parts ?? [])
      if (!keep.includes(p)) calls.push({ name: 'band', args: { part: p, action: 'off' } })
    for (const p of keep)
      if (!(ctx.playing_parts ?? []).includes(p))
        calls.push({ name: 'band', args: { part: p, action: 'on' } })
  }
  return calls.length ? calls : miss
}

const names = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`)
export class Hands {
  constructor(room) {
    this.room = room
    this.tools = TOOLS
    this.system = SYSTEM
    this.parse = read
    this.trail = []
    this.simple = false
  }
  static offers(ctx) {
    return offers(ctx)
  }
  get help() {
    return this.simple
      ? "I can't do that one. Try one of these."
      : "I can't do that one. Try: play Silent Night, jam with me, bring in the bass, softer drums, a bit slower, what key am I in, or stop."
  }
  get session() {
    return this.room.session
  }
  context() {
    const r = this.room,
      k = r.reading()
    return {
      playing: r.playing,
      bpm: r.arr.bpm,
      bars: r.arr.bars,
      beats_per_bar: r.arr.bpb,
      key: k.key,
      chords: k.chords,
      playing_parts: r.band.map((t) => t.id),
      loops: r.layers.length,
      player_instrument: INSTRUMENTS[r.instrument].name,
      lesson: r.lesson?.song.title ?? null,
      ...(r.lesson
        ? {
            verses: r.lesson.song.verses.length,
            verse: ((r.place()?.pass ?? 0) % r.lesson.song.verses.length) + 1,
          }
        : {}),
      sung: r.sung ?? [],
      can_record: !!r.canRecord,
      singing: !!(r.lesson && r.arr.chart),
      jam: r.arr.jam ? { song: r.arr.jam.title || null, key: r.arr.jam.key } : null,
      simple: this.simple,
      made: r.arr.made ? { title: r.arr.title, style: r.arr.made.style, lead: r.arr.made.lead } : null,
      whole_song: !!r.arr.song,
      levels: Object.fromEntries(r.band.filter((t) => !t.mute).map((t) => [t.id, percent(r.arr, t)])),
      music: r.musicLevel?.() ?? null,
      ...(r.queue?.length ? { next: r.queue.map((s) => s.title) } : {}),
      scene: r.scene?.title ?? null,
      ...(r.scene
        ? {
            scene_mood: r.sceneNow?.().mood ?? 'as first made',
            scene_lights: r.sceneNow?.().light ?? 'as first made',
          }
        : {}),
    }
  }
  async run(calls, { epoch, group }) {
    const out = []
    // A transport action can advance the clock generation before the next action.
    for (const call of calls) {
      const startedAt = performance.now()
      let result
      try {
        this.session.check(epoch)
        result = { ok: true, ...(await this.act(call.name, call.args ?? {}, group)) }
        epoch = this.session.epoch
      } catch (e) {
        if (e instanceof StaleError) throw e
        result = { ok: false, error: e.message }
      }
      this.trail.push({
        name: call.name,
        ok: result.ok,
        text: result.ok ? result.changes?.join('. ') || result.note || 'Done' : result.error,
        ms: performance.now() - startedAt,
      })
      out.push(result)
    }
    return out
  }
  async act(name, a, group) {
    const r = this.room,
      did = (x, say) => ({ changes: [x], say })
    switch (name) {
      case 'say':
        return { say: a.reply, note: 'Answered', offers: a.offers }
      case 'band': {
        // Asking for someone to be out who is already out is done, not an error.
        if (a.action === 'off' && PARTS[a.part] && !r.band.some((t) => t.id === a.part))
          return did(`${PARTS[a.part].name} already off`)
        const fresh = !r.playing && a.action === 'on'
        const x = r.session && r.part(a.part, a.action, a.feel)
        void group
        if (fresh) await r.play()
        return { changes: x.changes, when: x.when }
      }
      case 'level': {
        if (a.part === 'music') {
          const y = r.level?.('music', null, a.percent)
          if (!y) throw Error('The volume is on the Sing screen.')
          return did(y, `${y}.`)
        }
        const x = r.setLevel(a.part, a.percent)
        if (!r.playing && a.percent > 0) await r.play()
        return did(x)
      }
      case 'scene': {
        if (!r.scenes) throw Error('Scenes are on the Sing screen, under Take me back.')
        const x = await r.scenes({ memory: a.memory })
        return did(x.did, x.say)
      }
      case 'scene_change': {
        if (!r.scenes) throw Error('Scenes are on the Sing screen, under Take me back.')
        const to = String(a.to ?? ''),
          x = await r.scenes(
            to === 'original'
              ? { original: true }
              : to.endsWith(' lights')
                ? { light: to.slice(0, -7) }
                : { mood: to },
          )
        return did(x.did, x.say)
      }
      case 'keep_scene':
        if (!r.keepScene) throw Error('Scenes are on the Sing screen, under Take me back.')
        return did('Memory kept', r.keepScene())
      case 'open_memory': {
        if (!r.openMemory) throw Error('Scenes are on the Sing screen, under Take me back.')
        const x = await r.openMemory(a.name)
        return did(x.did, x.say)
      }
      case 'make_video':
        if (!r.makeVideo || !this.simple) throw Error('Videos are made from scenes, on the Sing screen.')
        return did('Ready to make a video', r.makeVideo())
      case 'find_key':
        if (a.action === 'forget') {
          r.voice(null)
          return did('Your key forgotten', 'Every song is back in its own key.')
        }
        if (!r.findKey || !this.simple)
          throw Error('Finding your key is on the Sing screen, in the list of songs.')
        return did('Ready to find your key', r.findKey())
      case 'record_voice':
        if (!r.recordVoice || !this.simple)
          throw Error('Recording your voice is on the Sing screen. Pick a song there and tap Record.')
        return did('Ready to record', r.recordVoice())
      case 'jam':
        if (a.action === 'stop') {
          r.jam.stop()
          return did('No new parts', 'I will hold what we have.')
        }
        return did(await r.startJam(), `Drums are in at ${r.arr.bpm}. Play. I am listening for you.`)
      case 'jam_on': {
        // A model fills every blank, so an empty song with no chords is a key or a style. A song it is unsure of is not guessed at.
        const p = await r.jamOn(a)
        if (p) return did(`Jamming on ${p.title || (p.key ? sayKey(p.key) : p.feel)}`, tellJam(p))
        const drums = await r.startJam()
        return did(
          drums,
          `I do not know the chords to ${a.song} yet. Tell me them, like G, D, E minor, C, or play four bars and I will follow you. ${drums}.`,
        )
      }
      case 'chords': {
        const b = await r.chords(a)
        return did(
          b.title,
          `${b.blues ? b.title.replace(/^T/, 'A t') : b.title}. It goes round until you say stop. The tune is yours.`,
        )
      }
      case 'make': {
        const was = r.arr.made,
          x = await r.make({ ...a, change: !!a.change }),
          who = INSTRUMENTS[x.lead].name.toLowerCase()
        return did(
          `${x.title}, ${x.style}`,
          a.change && was
            ? `Same tune, now ${x.style === was.style ? `on ${who}` : x.style}.`
            : `Here is one of my own. I call it ${x.title}.`,
        )
      }
      case 'sing': {
        if (a.song === 'any') {
          const x = r.choose()
          await r.sing(x)
          return did(
            x.title,
            `How about ${x.title.split(' (')[0]}?${r.arr.shift ? ' It is in your key.' : ''} I will play you in.`,
          )
        }
        const t = await r.sing(a.song, { fade: !!a.fade }),
          title = (find(a.song)?.title ?? a.song).split(' (')[0]
        return did(
          t,
          a.fade && r.next
            ? `Fading into ${title}.`
            : `Here comes ${title}${r.dear && title === BIRTHDAY ? `, for ${r.dear}` : ''}${r.arr.shift ? ', in your key' : ''}. ${title === BIRTHDAY && !r.dear ? 'Tell me who it is for.' : 'I will play you in.'}`,
        )
      }
      case 'birthday': {
        const open = r.playing && r.lesson?.song.title === BIRTHDAY,
          who = await r.birthday(a.name)
        return did(
          `${BIRTHDAY}${who ? `, for ${who}` : ''}`,
          open
            ? who
              ? `Now it is for ${who}.`
              : 'The name is out.'
            : who
              ? `Happy birthday, ${who}. I will play you in.`
              : `Here comes ${BIRTHDAY}. I will play you in.`,
        )
      }
      case 'verse': {
        const x = await r.verse(a.to)
        return did(x, `${x}. I will play you in.`)
      }
      case 'first_note': {
        const x = await r.firstNote()
        return did(
          `The note ${x.name}`,
          `${r.playing ? 'Your next note' : 'Your first note'} is ${x.name}, on "${x.words}".`,
        )
      }
      case 'songs': {
        const after = a.when === 'after_this' && r.playing && !!r.lesson,
          list = (await r.row([].concat(a.songs ?? []), { after })).map((s) => s.title.split(' (')[0])
        return did(
          list.join(', '),
          after
            ? `${names(list)} will follow this one.`
            : list.length < 4
              ? `${names(list)}. I will play you in.`
              : `${list.length} songs in a row, starting with ${list[0]}. Say next to skip one.`,
        )
      }
      case 'volume': {
        const x = r.level?.(a.what, a.change === 'up', a.percent)
        if (!x) throw Error('The volume is on the Sing screen.')
        return did(x, `${x}.`)
      }
      case 'key': {
        const x = r.transpose(a.change)
        return did(x, `${x.replace(/([A-G])b\b/, '$1 flat').replace(/([A-G])#/, '$1 sharp')}.`)
      }
      case 'find_place':
        return did(r.again(), 'No trouble. Back to the start of that line, a little slower.')
      case 'sheet':
        if (a.on && !r.lesson) throw Error('Pick a song first, and I will put the sheet music up.')
        r.emit('sheet', !!a.on)
        return did(
          a.on ? 'Sheet music up' : 'Sheet music away',
          a.on ? 'Here is the sheet music.' : 'The words are back.',
        )
      case 'words':
        if (a.on && !r.lesson) throw Error('Pick a song first, and I will put the words up.')
        r.emit('words', !!a.on)
        return did(
          a.on ? 'Words up' : 'Words away',
          a.on ? 'Here are the words.' : 'Back to the buttons.',
        )
      case 'transport':
        if (a.action === 'play') {
          if (r.lesson && r.arr.chart) await r.lessonBand()
          else await r.play()
          return did('Playing', 'Here we go.')
        }
        if (a.action === 'stop') {
          const kept = this.simple ? [] : r.band.map((t) => PARTS[t.id].name.toLowerCase())
          r.stop()
          return did(
            'Stopped',
            kept.length ? `Stopped. I kept the ${names(kept)} for when you want them back.` : 'Stopped.',
          )
        }
        if (a.action === 'skip') {
          const x = r.queue[0]
          return did(await r.skip(), `${x.title.split(' (')[0]} is next.`)
        }
        if (a.action === 'fade') return did(r.fade(), 'Fading out over four bars.')
        if (a.action === 'undo') return did(r.undo(), 'Undone.')
        if (a.action === 'redo') return did(r.redo(), 'Back again.')
        r.empty()
        return did('New empty loop', 'A clean page.')
      case 'tempo':
        return did(r.setTempo(Number.isFinite(a.bpm) ? a.bpm : r.arr.bpm + (a.change ?? 0)))
      case 'sound': {
        const said = []
        if (a.instrument) {
          const name = (await r.setInstrument(a.instrument)).toLowerCase()
          said.push(
            isAnimal(a.instrument)
              ? `Your keys are ${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name} now`
              : `You are on ${name}`,
          )
        }
        // Models like to fill in every blank. A piano preset must not undo the guitar that was asked for.
        if (a.preset && (!a.instrument || isPiano(a.instrument))) said.push(r.preset(a.preset))
        if (a.modulator) said.push(r.setMod(a.modulator, a.on ?? true, a.amount))
        if (!said.length) throw Error('Tell me which sound.')
        return { changes: said }
      }
      case 'animal': {
        if (!ANIMALS.includes(a.animal)) throw Error('I do not have that animal.')
        if (!(await r.engine.callOut(a.animal)))
          throw Error('Tap the screen once, so that I can make a sound.')
        return did(`The ${a.animal} called`, `That was the ${a.animal}.`)
      }
      case 'loop':
        if (a.action === 'record') {
          await r.record()
          return did(
            r.loops.job ? 'Loop recorder ready' : 'Loop closed',
            r.loops.job ? 'Ready. Play when the count ends, then press Space.' : '',
          )
        }
        return did(await r.wholeSong(a.action === 'whole_song'))
      case 'lesson': {
        const s = SONGS.find((x) => x.title === a.song) ?? find(a.song ?? '')
        if (!s) throw Error('I do not know that one yet.')
        await r.openLesson(s)
        return did(s.title, `${s.title.split(' (')[0]}. Follow the lit key, and take your time.`)
      }
      case 'click':
        r.setClick(a.when)
        return did(
          a.when === 'off' ? 'Click off' : a.when === 'always' ? 'Click on' : 'Click while recording',
        )
      case 'inspect': {
        const k = r.reading()
        return {
          ...k,
          note: 'Read your notes',
          say: !k.key
            ? 'I have not heard enough yet. Play me a few bars with something running.'
            : `${k.sure ? 'You are in' : 'It sounds like'} ${k.key}${k.chords.length ? `, going ${k.chords.slice(0, 8).join(', ')}` : ''}.`,
        }
      }
    }
    throw Error(`I do not have a tool called ${name}.`)
  }
}

export class Mate extends Agent {
  constructor(room) {
    super(new Hands(room))
    this.addEventListener('user', () => {
      this.c.trail = []
    })
  }
  async send(text, o = {}) {
    // An open mic hears singing and the television too. Only act on something meant for the band.
    // Once they have tapped to talk, everything they say is meant for her, so it always gets an answer.
    if (
      o.source === 'voice' &&
      !o.tapped &&
      !read(text, this.c.context()) &&
      !/\b(kai|calliope)\b/i.test(text)
    )
      return this.emit('overheard', { text })
    this.tapped = o.source === 'voice' && !!o.tapped
    return super.send(text, o)
  }
  async local(text, { epoch, group }) {
    const ctx = this.c.context(),
      calls = read(text, ctx)
    if (!calls)
      return {
        from: 'commands',
        text: this.tapped
          ? `I heard "${text.length > 60 ? `${text.slice(0, 57)}...` : text}", and I can't do that one.${ctx.simple ? ' Try one of these.' : ''}`
          : this.c.help,
        ...(ctx.simple ? { offers: offers(ctx) } : {}),
      }
    const res = await this.c.run(calls, { epoch, group }),
      good = res.filter((r) => r.ok),
      bad = res.find((r) => !r.ok)
    const said = good.map((r) => r.say).filter(Boolean),
      text2 = said.length ? said.join(' ') : receipt(good) ? `${receipt(good)}.` : ''
    return {
      from: 'commands',
      text: [text2, bad?.error].filter(Boolean).join(' '),
      error: !good.length,
      offers:
        good.find((r) => r.offers)?.offers ??
        (bad && !good.length && ctx.simple && !ctx.lesson && !ctx.playing ? songOffers(ctx) : undefined),
    }
  }
  // Clear requests are done at once. The model is for everything else.
  async model(text, o) {
    const calls = read(text, this.c.context())
    return calls && !calls.open ? this.local(text, o) : super.model(text, o)
  }
}
