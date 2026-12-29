// Jamming on something named: a song, a key, a style, or chords the player says. Pure logic: words in, a plan for the band out.
// The book holds only what a player would call out across the room: the key, the speed, the feel and the main chords. No tunes, no words, no recordings.
import { parseChord, mod } from '../../js/theory.js'

// Who plays, and how: drum pattern, how busy, how strong. The guitar strums when it is busy.
const band = (drums, bass, more = {}) => ({ drums, bass, ...more }),
  strum = { guitar: [null, 0.75, 0.6] },
  picked = { guitar: [null, 0.5, 0.45] }
export const FEELS_ON = {
  rock: {
    bpm: 112,
    major: 'A D E D',
    minor: 'Am G F G',
    band: band(['pop', 0.7, 0.8], ['pulse', 0.8, 0.75], strum),
  },
  blues: {
    bpm: 84,
    triplet: true,
    major: 'A7 D7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7',
    minor: 'Am7 Am7 Am7 Am7 Dm7 Dm7 Am7 Am7 F7 E7 Am7 E7',
    band: band(['pop', 0.6, 0.65], ['walking', 0.6, 0.65], { guitar: [null, 0.7, 0.55] }),
  },
  funk: {
    bpm: 102,
    major: 'A7 A7 D7 A7',
    minor: 'Am7 Am7 D7 Am7',
    band: band(['boom_bap', 0.9, 0.8], ['pulse', 1, 0.85], strum),
  },
  soul: {
    bpm: 96,
    major: 'A F#m7 Bm7 E7',
    minor: 'Am7 Dm7 Em7 Am7',
    band: band(['pop', 0.5, 0.55], ['pulse', 0.65, 0.65], { ...picked, voices: [null, 0.4, 0.4] }),
  },
  reggae: {
    bpm: 76,
    major: 'A D A E',
    minor: 'Am Dm Am Em',
    band: band(['reggae', 0.6, 0.65], ['pulse', 0.55, 0.8], { guitar: [null, 0.8, 0.45] }),
  },
  country: {
    bpm: 108,
    major: 'A D A E',
    minor: 'Am G F E',
    band: band(['brushes', 0.6, 0.55], ['two_feel', 0.6, 0.6], strum),
  },
  folk: {
    bpm: 96,
    major: 'A E F#m D',
    minor: 'Am C G Am',
    band: band(['brushes', 0.4, 0.45], ['roots', 0.5, 0.5], picked),
  },
  jazz: {
    bpm: 124,
    major: 'Bm7 E7 Amaj7 F#7',
    minor: 'Bm7b5 E7 Am7 Am7',
    band: band(['jazz', 0.5, 0.5], ['walking', 0.6, 0.6]),
  },
  bossa: {
    bpm: 126,
    major: 'Amaj7 B7 Bm7 E7',
    minor: 'Am7 Am7 Bm7b5 E7',
    band: band(['bossa', 0.5, 0.45], ['bossa', 0.5, 0.5], picked),
  },
  disco: {
    bpm: 118,
    major: 'A F#m7 D E',
    minor: 'Am7 Fmaj7 Dm7 G',
    band: band(['pop', 0.9, 0.8], ['pulse', 0.95, 0.75], strum),
  },
  hiphop: {
    bpm: 90,
    major: 'Amaj7 F#m7 Dmaj7 E',
    minor: 'Am7 Fmaj7 Dm7 Em7',
    band: band(['boom_bap', 0.7, 0.8], ['pulse', 0.6, 0.8]),
  },
  ballad: {
    bpm: 72,
    major: 'A F#m D E',
    minor: 'Am F C G',
    band: band(['ballad', 0.45, 0.5], ['roots', 0.5, 0.55], { ...picked, strings: [null, 0.4, 0.4] }),
  },
  metal: {
    bpm: 138,
    major: 'A G D A',
    minor: 'Am Am F G',
    band: band(['metal', 0.85, 0.95], ['pulse', 0.95, 0.9], { guitar: [null, 0.9, 0.9] }),
  },
  jam: {
    bpm: 104,
    major: 'A G D A',
    minor: 'Am7 D7 Am7 D7',
    band: band(['pop', 0.8, 0.7], ['pulse', 0.9, 0.75], strum),
  },
  waltz: {
    bpm: 120,
    bpb: 3,
    major: 'A D A E',
    minor: 'Am Dm E7 Am',
    band: band(['ballad', 0.4, 0.45], ['roots', 0.4, 0.5], picked),
  },
}
// Title | key | speed | feel | chords, one bar each. A dot joins chords that share a bar. A note in brackets says which part it is, when it is not the whole song.
const BOOK = `Wonderwall|F#m|87|rock|F#m7.A Esus4.Bsus4
Hotel California|Bm|74|rock|Bm F#7 A E G D Em F#7
Superstition|Ebm|100|funk|Ebm7 Ebm7 Ebm7 Ebm7 Ebm7 Ebm7 Ebm7 Ebm7 Bb7 B7.Bb7 A7.Ab7 Ebm7
Billie Jean|F#m|117|disco|F#m.G#m A.G#m F#m.G#m A.G#m Bm Bm F#m.G#m A.G#m
Free Bird|G|60|ballad|G D Em Em F C D D (the slow part)
Sweet Home Alabama|G|98|rock|D.C G D.C G
Stand by Me|A|118|soul|A A F#m F#m D E A A
Let It Be|C|72|ballad|C.G Am.F C.G F.C
Hey Jude|F|74|ballad|F C C F Bb F C F
Come Together|Dm|82|funk|Dm7 Dm7 Dm7 Dm7 A7 A7 G7 G7
Here Comes the Sun|A|129|folk|A A D E
Twist and Shout|D|124|rock|D.G A
Imagine|C|76|ballad|C.Cmaj7 F
No Woman No Cry|C|78|reggae|C.G Am.F C.F C.G
Three Little Birds|A|74|reggae|A A D A A A D A A E A D A E D A
Bohemian Rhapsody|Bb|72|ballad|Bb Gm Cm F (the ballad part)
Don't Stop Believin'|E|119|rock|E B C#m A E B G#m A
With or Without You|D|110|rock|D A Bm G
Someone Like You|A|67|ballad|A E F#m D
Knockin' on Heaven's Door|G|70|ballad|G.D Am G.D C
Brown Eyed Girl|G|148|rock|G C G D
Sweet Child o' Mine|Db|125|rock|Db Db B B Gb Gb Db Db
Smells Like Teen Spirit|Fm|117|rock|Fm.Bb Ab.Db
Stairway to Heaven|Am|82|rock|Am.G F (the solo)
Another Brick in the Wall|Dm|104|disco|Dm Dm Dm Dm Dm Dm Dm Dm G G Dm Dm F C Dm Dm
Comfortably Numb|Bm|64|rock|Bm A G Em (the solo)
Wish You Were Here|G|60|folk|C D Am G D C Am G
A Horse with No Name|Em|123|folk|Em D
Landslide|Eb|80|folk|Eb.Bb Cm.Bb
Dreams|F|120|soul|F G
Free Fallin'|F|84|rock|F.Bb F.C
Learning to Fly|C|116|rock|F.C Am.G
Mary Jane's Last Dance|Am|85|rock|Am.G D.Am
Take Me Home Country Roads|A|82|country|A A F#m F#m E D A A A E F#m D A E D A
Jolene|C#m|111|country|C#m E B C#m C#m B C#m C#m
Tennessee Whiskey|A|50|blues|A Bm Bm A
Hallelujah|C|56|waltz12|C Am C Am F G C G C F.G Am F G E7 Am Am F F Am Am F F C.G C
Lean on Me|C|75|soul|C F C G C F C.G C
My Girl|C|105|soul|C F
Stayin' Alive|Fm|104|disco|Fm Fm Eb Fm
I Will Survive|Am|117|disco|Am Dm G Cmaj7 Fmaj7 Bm7b5 Esus4 E7
Get Lucky|Bm|116|disco|Bm7 D F#m7 E
Uptown Funk|Dm|115|funk|Dm7 G7
Blinding Lights|Fm|171|disco|Fm Fm Cm Cm Eb Eb Bb Bb
Shake It Off|G|160|disco|Am Am C C G G G G
Love Story|D|119|country|D D A A Bm Bm G G
I'm Yours|B|76|reggae|B F# G#m E
Hey Soul Sister|E|97|folk|E B C#m A
Perfect|Ab|63|waltz12|Ab Fm Db Eb
Thinking Out Loud|D|79|soul|D G.A
Zombie|Em|84|rock|Em C G D
Linger|D|94|folk|D D A A C C G G
Creep|G|92|rock|G B C Cm
Mr. Jones|Am|123|rock|Am F Dm G
Santeria|E|90|reggae|E G#7 C#m B
What I Got|D|96|reggae|D G
Yellow|B|87|rock|B B F# F# E E B B
Clocks|Eb|131|rock|Eb Bbm Bbm Fm
All Along the Watchtower|C#m|113|rock|C#m.B A.B
Hey Joe|E|82|rock|C.G D.A E E
House of the Rising Sun|Am|77|waltz12|Am.C D.F Am.C E Am.C D.F Am.E Am.E
Black Magic Woman|Dm|118|bossa|Dm Dm Am Am Dm Dm Gm Gm Dm Am Dm Dm
Oye Como Va|Am|126|bossa|Am7 D7
Smooth|Am|116|bossa|Am.F E7
The Thrill Is Gone|Bm|90|soul|Bm7 Bm7 Bm7 Bm7 Em7 Em7 Bm7 Bm7 Gmaj7 F#7 Bm7 Bm7
Autumn Leaves|Gm|120|jazz|Cm7 F7 Bbmaj7 Ebmaj7 Am7b5 D7 Gm7 Gm7
Fly Me to the Moon|C|119|jazz|Am7 Dm7 G7 Cmaj7 Fmaj7 Bm7b5 E7 Am7 Dm7 G7 Em7 A7 Dm7 G7 Cmaj7 E7
Blue Bossa|Cm|140|bossa|Cm7 Cm7 Fm7 Fm7 Dm7b5 G7 Cm7 Cm7 Ebm7 Ab7 Dbmaj7 Dbmaj7 Dm7b5 G7 Cm7 G7
The Girl from Ipanema|F|128|bossa|Fmaj7 Fmaj7 G7 G7 Gm7 Gb7 Fmaj7 Gb7
Fire on the Mountain|B|88|jam|B A
Franklin's Tower|A|120|jam|A.G D
Not Fade Away|E|110|jam|E E.A
Black|E|76|rock|E A
Glycerine|F|114|rock|F C Dm Bb
Self Esteem|Am|104|rock|Am F C G
What's Up|A|134|rock|A A Bm Bm D D A A
Good Riddance|G|95|folk|G G C D
Boulevard of Broken Dreams|Fm|84|rock|Fm.Ab Eb.Bb
Rolling in the Deep|Cm|105|soul|Cm Gm Bb Gm.Bb
Riptide|Db|102|folk|Bbm Ab Db Db
Johnny B. Goode|Bb|168|rock|Bb Bb Bb Bb Eb Eb Bb Bb F F Bb Bb
Sittin' on the Dock of the Bay|G|104|soul|G B7 C A
Bad Moon Rising|D|179|rock|D A.G D D
Have You Ever Seen the Rain|C|116|rock|C C C C G G C C F G C Am F G C C
Piano Man|C|178|waltz|C G F C F C D7 G C G F C F G C C
Happy Birthday|F|100|waltz|F C C F F Bb F.C F
Seven Nation Army|Em|124|rock|Em C.B
Valerie|Eb|106|soul|Eb Eb Fm Fm
Chameleon|Bbm|95|funk|Bbm7 Eb7
Wagon Wheel|A|148|country|A E F#m D A E D D
Purple Rain|Bb|58|ballad|Bb Gm7 F Eb
Hit the Road Jack|G#m|86|blues|G#m.F# E.D#7
Say It Ain't So|Cm|76|rock|Cm.G Ab.Eb
La Bamba|C|156|rock|C.F G
Where Is My Mind|E|82|rock|E.C#m G#.A`
const flat = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/^ ?(the|a) (?=\S)/, '')
    .trim()
export const SONGBOOK = BOOK.split('\n').map((row) => {
  const [title, key, bpm, feel, rest] = row.split('|'),
    part = /\((.+)\)$/.exec(rest)?.[1] ?? ''
  return {
    title,
    key,
    bpm: +bpm,
    feel: feel === 'waltz12' ? 'ballad' : feel,
    triplet: feel === 'waltz12' || feel === 'blues',
    chords: rest.replace(/ ?\(.+\)$/, ''),
    part,
    t: flat(title),
  }
})
export const inBook = (name) => {
  const t = flat(name),
    bare = t.replace(/ by .+$/, '')
  return t ? (SONGBOOK.find((s) => s.t === t || s.t === bare) ?? null) : null
}

const fail = (m) => {
  throw Error(m)
}
// "G D Em C" is a bar each. "G.D Em" puts two in the first bar. Bars and commas are only spacing.
export function readChart(text, bpb = 4) {
  const bars = String(text)
    .split(/[\s,|]+/)
    .filter(Boolean)
  if (!bars.length || bars.length > 32) fail('Give me from 1 to 32 bars of chords.')
  return bars.flatMap((bar) => {
    const c = bar.split('.').filter(Boolean)
    if (c.length > 4 || !c.length) fail('Four chords in a bar is the most.')
    return c.map((name, i) => {
      const p = parseChord(name)
      if (!p) fail(`I cannot read "${name}" as a chord.`)
      const each = c.length === 1 ? bpb : bpb % c.length ? (i ? 1 : bpb - c.length + 1) : bpb / c.length
      return { name: p.name, beats: each }
    })
  })
}
const NOTE = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
  keyOf = (k) => {
    const m = /^\s*([A-Ga-g])\s*(#|b|sharp|flat)?\s*(minor|min|m|major|maj)?\s*$/.exec(String(k ?? ''))
    if (!m) return null
    const root = mod(
      { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1].toLowerCase()] +
        (/#|sharp/.test(m[2] ?? '') ? 1 : m[2] ? -1 : 0),
      12,
    )
    return { root, minor: /^(minor|min|m)$/.test(m[3] ?? '') }
  }
export const sayKey = (k) => {
  const x = keyOf(k)
  return x
    ? `${NOTE[x.root].replace(/b$/, ' flat').replace('#', ' sharp')}${x.minor ? ' minor' : ''}`
    : ''
}
// Sharp keys are written with sharps, so F sharp minor does not turn up as G flat minor.
const SHARP = new Set([7, 2, 9, 4, 11]),
  spell = (chart, key) => {
    const k = keyOf(key)
    return k && SHARP.has(k.minor ? mod(k.root + 3, 12) : k.root)
      ? chart.map((c) => ({
          ...c,
          name: c.name.replace(
            /^(Gb|Db|Ab|Eb|Bb)/,
            (x) => ({ Gb: 'F#', Db: 'C#', Ab: 'G#', Eb: 'D#', Bb: 'A#' })[x],
          ),
        }))
      : chart
  }
const shift = (chart, by) =>
  by
    ? chart.map((c) => {
        const p = parseChord(c.name)
        return { ...c, name: NOTE[mod(p.root + by, 12)] + p.quality }
      })
    : chart

// The plan for the band. The book wins over chords a model remembers, because the book can be checked. What the player says wins over both.
export function planJam({ song = '', key = '', chords = '', feel = '', bpm = 0, said = false } = {}) {
  const known = said && chords ? null : inBook(song),
    want = keyOf(key),
    f = FEELS_ON[feel] ? feel : (known?.feel ?? 'rock'),
    m = FEELS_ON[f],
    bpb = known ? (FEELS_ON[known.feel].bpb ?? 4) : (m.bpb ?? 4)
  let chart, from
  if (known) {
    const home = keyOf(known.key)
    chart = shift(readChart(known.chords, bpb), want ? mod(want.root - home.root + 5, 12) - 5 : 0)
    from = want ? `${NOTE[want.root]}${home.minor ? 'm' : ''}` : known.key
  } else if (chords) {
    chart = readChart(chords, bpb)
    from = want ? key : ''
  } else if (song && !want && !feel) return null
  else {
    const k = want ?? keyOf(['funk', 'hiphop', 'metal'].includes(f) ? 'Am' : 'A')
    chart = shift(readChart(k.minor ? m.minor : m.major, bpb), k.root - 9)
    from = `${NOTE[k.root]}${k.minor ? 'm' : ''}`
  }
  chart = spell(chart, from)
  // A short loop goes round to at least four bars, so the drummer has room for a phrase.
  let bars = chart.reduce((a, c) => a + c.beats, 0) / bpb
  while (bars < 4) {
    chart = [...chart, ...chart.map((c) => ({ ...c }))]
    bars *= 2
  }
  return {
    title: known?.title ?? (song ? String(song).slice(0, 60) : ''),
    part: known?.part ?? '',
    known: !!known,
    guess: !known && !!song && !!chords && !said,
    feel: f,
    key: from,
    chart,
    bpb,
    bars,
    bpm: Math.round(Math.max(50, Math.min(200, +bpm || known?.bpm || m.bpm))),
    triplet: known ? known.triplet : !!m.triplet,
    band: m.band,
  }
}
const list = (chart) => {
  const out = []
  for (const c of chart) if (out.at(-1) !== c.name) out.push(c.name)
  const half = out.length / 2
  const once =
    Number.isInteger(half) && out.slice(0, half).join() === out.slice(half).join()
      ? out.slice(0, half)
      : out
  return once
}
export function tellJam(p) {
  const c = list(p.chart),
    shown = c.length <= 8 ? `${c.join(', ')}.` : `It starts ${c.slice(0, 4).join(', ')}.`,
    where = p.key ? ` in ${sayKey(p.key)}` : ''
  return `${p.title ? `${p.title}${p.part ? `, ${p.part},` : ''}${where}` : `A ${p.feel === 'hiphop' ? 'hip hop' : p.feel} jam${where}`}, at ${p.bpm}. ${shown}${p.guess ? ' That is from memory, so tell me if a chord is wrong.' : ''} Come in when you like.`
}

const STYLE = [
  ['blues', /\bblues\b/],
  ['reggae', /\b(reggae|ska|dub)\b/],
  ['funk', /\b(funk|funky)\b/],
  ['soul', /\b(soul|motown|r and b|r&b)\b/],
  ['country', /\b(country|bluegrass|honky ?tonk)\b/],
  ['bossa', /\b(bossa( nova)?|latin|samba)\b/],
  ['jazz', /\b(jazz|jazzy|swing)\b/],
  ['disco', /\b(disco|dance)\b/],
  ['hiphop', /\bhip ?hop\b/],
  ['metal', /\bmetal\b/],
  ['folk', /\bfolk\b/],
  ['ballad', /\bballad\b/],
  ['waltz', /\bwaltz\b/],
  ['jam', /\bjam ?band\b/],
  ['rock', /\b(rock|grunge|punk)\b/],
]
const C =
  '[A-G](?:#|b)?(?:maj7|m7b5|min7|m7|maj9|m9|sus2|sus4|7sus4|add9|dim7?|aug|m|6|7|9)?(?![a-z0-9#])'
// Speech writes "E minor" and "B flat". A chart wants Em and Bb.
const written = (s, loud) =>
  s
    .replace(
      /\b([A-Ga-g])[ -]?(sharp|flat)\b/g,
      (_, n, a) => n.toUpperCase() + (a === 'sharp' ? '#' : 'b'),
    )
    .replace(
      /\b([A-Ga-g](?:#|b)?) (minor|major) (seven|7)(th)?\b/g,
      (_, n, q) => n[0].toUpperCase() + n.slice(1) + (q === 'minor' ? 'm7' : 'maj7'),
    )
    .replace(
      /\b([A-Ga-g](?:#|b)?) (minor|major)\b/g,
      (_, n, q) => n[0].toUpperCase() + n.slice(1) + (q === 'minor' ? 'm' : ''),
    )
    .replace(/\b([A-G](?:#|b)?) (seven|7)(th)?\b/g, '$17')
    .replace(
      loud ? /(?<![A-Za-z'])([a-g])(?=(?:#|b)?(?:maj7|m7|m|7|sus4)?(?![A-Za-z0-9']))/g : /$^/g,
      (x) => x.toUpperCase(),
    )
export function chordsIn(text) {
  const loud = /\bchords?\b/i.test(text),
    s = written(loud ? text.slice(text.search(/\bchords?\b/i) + 5) : text, loud),
    run = new RegExp(`${C}(?:\\s*(?:,|\\||-|\\bto\\b|\\bthen\\b|\\band\\b)?\\s*${C})+`).exec(s)
  if (!run) return ''
  const got = run[0].match(new RegExp(C, 'g')) ?? []
  return got.length >= (loud ? 2 : 3) ? got.join(' ') : ''
}
export function keyIn(text) {
  const m =
    /\b(?:in|key of|key to|into|to) (?:the key of )?([A-Ga-g])(?:[ -]?(sharp|flat)|(#|b)(?![a-z]))?(?: ?(minor|major|min|maj|m)\b)?(?=\s*(?:$|[,.!?]|at\b|with\b|and\b|for\b|please\b|instead\b|\d))/.exec(
      text,
    )
  return m
    ? m[1].toUpperCase() +
        (m[2] === 'sharp' || m[3] === '#' ? '#' : m[2] || m[3] ? 'b' : '') +
        (/^(minor|min|m)$/.test(m[4] ?? '') ? 'm' : '')
    : ''
}
const VERB = /\b(jam|jamming|play along|play with me)\b/i
// What the player wants to jam on, or null when it is not that. "missing" is a song they named that is not in the book.
export function wantsJam(text, { simple = false } = {}) {
  const raw = String(text)
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/^\W*(?:(?:hey|ok|okay)\W+)?(?:kai|calliope)\W+/i, '')
      .trim(),
    t = raw.toLowerCase()
  if (
    /\b(stop|teach|learn|lesson|record|how|what|which|don't|do not|key am i)\b/.test(t) ||
    (/\b(like|similar to|in the style of)\b/.test(t) && !VERB.test(t))
  )
    return null
  const jam = VERB.test(t),
    asks = jam || /\b(play|give me|do|let's|try|use|want|start|follow|loop)\b/.test(t),
    chords = chordsIn(raw),
    key = keyIn(raw),
    feel = STYLE.find(([, re]) => re.test(t))?.[0] ?? '',
    n = /\b(?:at|bpm|tempo(?: of)?)\s*(\d{2,3})\b|\b(\d{2,3})\s*(?:bpm|beats)\b/.exec(t),
    bpm = n ? +(n[1] ?? n[2]) : 0
  if (
    chords &&
    (asks ||
      /\bchords?\b/.test(t) ||
      (chords.split(' ').length >= 3 &&
        raw.replace(new RegExp(C, 'g'), '').replace(/[\s,|-]/g, '') === ''))
  )
    return { song: '', key: '', chords, feel, bpm, said: true }
  // The name comes after the verb, and stops before the key, the speed or the style.
  const named =
    /\b(?:jam(?:ming)?(?: (?:along|out|with me))?(?: (?:on|to|over|with))|play along (?:to|with)|play with me on|(?:play|do|try|start|let's do|let's play))\s+(.+)$/i
      .exec(raw)?.[1]
      ?.replace(
        /\s+(?:in|in the key of) [A-Ga-g](?:[ -]?(?:sharp|flat)|#|b)?(?: ?(?:minor|major|min|maj|m))?(?=\s*(?:$|[,.!?]|at\b|with\b|\d)).*$/,
        '',
      )
      .replace(/\s+at \d.*$/i, '')
      .replace(/\s*(?:with me|together|for me|please)?\s*[.!?]*$/i, '')
      .trim() ?? ''
  const known = inBook(named)
  if (known && (jam || !simple))
    return { song: known.title, key, chords: '', feel: '', bpm, said: false }
  if (
    jam &&
    named &&
    !key &&
    !feel &&
    !/^(me|this|that|it|us|you|something|anything|what|my|some (music|chords|tunes?|songs?)$|the (band|chords|loop|drums|bass))\b/i.test(
      named,
    )
  )
    return { missing: named }
  if (key && (jam || (feel && asks))) return { song: '', key, chords: '', feel, bpm, said: false }
  if (
    (feel &&
      (jam ||
        /^\W*(?:(?:can|could|would) you |please |let's )*(?:play|give me|do|try|start)(?: me)?(?: (?:some|a|an|something)(?: [a-z]+)?)? (?:blues|reggae|ska|funk|funky|soul|motown|country|disco)(?: (?:jam|groove|shuffle|music|song|tune))?\W*$/.test(
          t,
        ))) ||
    (/\b(12|twelve)[ -]bar\b/.test(t) && asks)
  )
    return { song: '', key, chords: '', feel: feel || 'blues', bpm, said: false }
  if (jam && bpm) return { song: '', key: '', chords: '', feel: '', bpm, said: false, only: 'bpm' }
  return null
}
// "Change the key to D": how far to move, by the shortest way.
export function moveTo(text, now) {
  if (!/\b(key|move|change|transpose|switch|go)\b/i.test(text) || !/\b(key|transpose)\b/i.test(text))
    return null
  const want = keyOf(keyIn(text)),
    home = keyOf(String(now ?? '').replace(/\s+(minor|major)$/, ' $1'))
  return want && home ? mod(want.root - home.root + 5, 12) - 5 : null
}
