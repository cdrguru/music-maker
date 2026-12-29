// Say the chords, get a band. Reads chords the way people say them, and turns them into a loop for drums, bass and keys. The tune is left to the person.
import { parseChord } from '../../js/theory.js'

const MOST = 16
// How each feel is played: speed, then a pattern, how busy and how strong for each player. A lilt is the long and short of a shuffle.
const FEELS = {
  easy: { bpm: 96, drums: ['pop', 0.5, 0.5], bass: ['roots', 0.5, 0.55], keys: ['comp', 0.5, 0.5] },
  slow: { bpm: 68, drums: ['ballad', 0.4, 0.4], bass: ['roots', 0.4, 0.5], keys: ['comp', 0.35, 0.45] },
  rock: { bpm: 124, drums: ['pop', 0.75, 0.7], bass: ['pulse', 0.7, 0.65], keys: ['comp', 0.55, 0.6] },
  jazzy: {
    bpm: 126,
    drums: ['jazz', 0.5, 0.5],
    bass: ['walking', 0.6, 0.55],
    keys: ['comp', 0.5, 0.45],
  },
  bossa: {
    bpm: 124,
    drums: ['bossa', 0.5, 0.45],
    bass: ['bossa', 0.5, 0.5],
    keys: ['comp', 0.45, 0.45],
  },
  beat: {
    bpm: 90,
    drums: ['boom_bap', 0.7, 0.7],
    bass: ['pulse', 0.5, 0.65],
    keys: ['comp', 0.45, 0.5],
  },
  waltz: {
    bpm: 112,
    bpb: 3,
    drums: ['ballad', 0.4, 0.45],
    bass: ['roots', 0.4, 0.5],
    keys: ['comp', 0.4, 0.45],
  },
  blues: {
    bpm: 104,
    triplet: true,
    drums: ['pop', 0.55, 0.6],
    bass: ['walking', 0.6, 0.6],
    keys: ['comp', 0.55, 0.55],
  },
}
export const FEEL_NAMES = Object.keys(FEELS).filter((k) => k !== 'blues')
// Twelve bars: four at home, two away and two home, then five, four and home again. The last bar leads back to the first.
const TWELVE = [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7]
const NOTES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const quality = (q) =>
  q === ''
    ? ''
    : ({
        m: ' minor',
        7: ' seven',
        maj7: ' major seven',
        m7: ' minor seven',
        dim: ' diminished',
        dim7: ' diminished seven',
        m7b5: ' half diminished',
        aug: ' augmented',
        sus4: ' sus four',
        sus2: ' sus two',
        '7sus4': ' seven sus four',
        6: ' six',
        m6: ' minor six',
        5: ' five',
      }[q] ?? ` ${q}`)
// "F#m7" as it is said: F sharp minor seven.
export const sayChord = (name) => {
  const p = parseChord(name),
    m = /^([A-Ga-g])([#b]?)/.exec(name)
  return p
    ? `${m[1].toUpperCase()}${{ '#': ' sharp', b: ' flat' }[m[2]] ?? ''}${quality(p.quality)}`
    : name
}

// What was asked for, made into a loop. One chord to a bar, and an odd one out is held for one bar more.
export function band({ chords, blues, feel, bpm } = {}) {
  // The tool has one field for both, so "blues in E" can come in place of the names.
  const said =
    !blues &&
    typeof chords === 'string' &&
    /\bblues\b(?:.*\bin (?:the key of )?([A-G][#b]?(?: ?m(?:in(?:or)?)?\b)?))?/i.exec(chords)
  if (said) blues = (said[1] ?? 'E').replace(/ ?m(in(or)?)?$/i, 'm')
  const f = (feel === 'easy' && blues ? null : FEELS[feel]) ?? (blues ? FEELS.blues : FEELS.easy),
    out = {
      ...f,
      bpb: f.bpb ?? 4,
      triplet: !!f.triplet || (!!blues && f === FEELS.slow),
      bpm: Math.max(50, Math.min(200, Math.round(+bpm || f.bpm))),
    }
  if (blues) {
    const k = parseChord(blues),
      low = k && /^(m|m7)$/.test(k.quality),
      at = (by) => NOTES[(k.root + by) % 12]
    if (!k || !/^(m?7?)$/.test(k.quality)) throw Error('Tell me the key, like a twelve bar blues in E.')
    // In a minor key the ninth bar leans down onto the tenth.
    const list = low
      ? [0, 0, 0, 0, 5, 5, 0, 0, 8, 7, 0, 7].map((by) => `${at(by)}${by === 8 || by === 7 ? '7' : 'm7'}`)
      : TWELVE.map((by) => `${at(by)}7`)
    return {
      ...out,
      blues: true,
      chords: list,
      title: `Twelve bar blues in ${sayChord(at(0))}${low ? ' minor' : ''}`,
    }
  }
  const list = (Array.isArray(chords) ? chords : String(chords ?? '').split(/[\s,|]+/))
    .map((c) => String(c).trim())
    .filter(Boolean)
  if (!list.length) throw Error('Tell me the chords, like C G A minor F.')
  for (const c of list) if (!parseChord(c)) throw Error(`I cannot read "${c}" as a chord.`)
  if (list.length > MOST) throw Error(`${MOST} bars is as long as a loop goes, with one chord to a bar.`)
  const even = list.length % 2 ? [...list, list.at(-1)] : list
  return { ...out, blues: false, chords: even, title: list.map(sayChord).join(', ') }
}

// Reading. Everything that is not a chord has to be a word that belongs around chords, or it is not a request for them.
const LEAD =
  /^(?:(?:can|could|would|will) (?:you|we)|please|let's|let us|(?:i|we)(?:'d| would)? (?:want|like|wanna|need)(?: to)?|(?:play|give|get|make|start|loop|repeat|do|try|use|hear|put on|jam|vamp)|(?:change|switch|go)(?= (?:it|them|to|the chords)\b)|me|us|now|the|an|some|these|chords?|progression|(?:a |chord )*(?:progression|loop|groove|jam|vamp|backing track)|(?:on|over|with|of|to|it|them|just)(?! the key))\b */
const TAIL =
  / *\b(?:please|for (?:me|us)|over and over(?: again)?|again and again|round and round|(?:on|in) (?:a )?(?:loop|repeat)|(?:with|and) (?:the |a |your )?(?:whole |full )?band|with drums(?:(?: and)? bass)?(?:(?: and)? keys)?|one (?:bar|measure|chord) (?:each|per chord|to a bar)|chords?|progression|loop|groove|jam|vamp|now|forever|and repeat|repeat)$/
const FEEL = [
  ['slow', 'slow(?:ly)?|ballad|gentl[ey]|soft(?:ly)?|mellow'],
  ['rock', 'rock(?: and roll)?|driving|fast|upbeat|quick(?:ly)?'],
  ['jazzy', 'jazzy?|swing(?:ing)?'],
  ['bossa', 'bossa(?: nova)?|latin'],
  ['beat', 'hip ?hop|funky?'],
  ['waltz', 'waltz|three four(?: time)?|3 4(?: time)?'],
].map(([k, w]) => [
  k,
  new RegExp(
    `(?:\\b(?:with|in|as|like|to)\\b )?(?:\\b(?:a|an) )?\\b(?:nice |really |very |bit )?(?:${w})\\b(?: (?:beat|feel|groove|style|drums|rhythm|loop|tempo)\\b)?(?: (?:on|with|over|to|of)\\b)?`,
  ),
])
const SOUNDS = {
  see: 'c',
  sea: 'c',
  dee: 'd',
  ee: 'e',
  eff: 'f',
  ef: 'f',
  gee: 'g',
  jee: 'g',
  eh: 'a',
  be: 'b',
  bee: 'b',
}
const KINDS = {
    minor: 'm',
    min: 'm',
    major: 'M',
    maj: 'M',
    seven: '7',
    seventh: '7',
    7: '7',
    '7th': '7',
    six: '6',
    sixth: '6',
    6: '6',
    nine: '9',
    ninth: '9',
    9: '9',
    diminished: 'dim',
    dim: 'dim',
    augmented: 'aug',
    aug: 'aug',
    suspended: 'sus',
    sus: 'sus',
    five: '5',
    5: '5',
    dominant: '',
    natural: '',
  },
  AFTER_SUS = { four: '4', fourth: '4', for: '4', 4: '4', two: '2', second: '2', 2: '2' }
const JOIN = new Set(['and', 'then', 'to', 'next', 'back']),
  WORDS = new Set(
    'add bad bed dad fed cab bag beg fab gab face fade edge egg dead deaf cafe babe dab ace age'.split(
      ' ',
    ),
  )
// A row of chords, or null when any word in it is something else. Sure means that at least one of them can only be a chord.
function row(words) {
  const out = []
  let sure = false,
    rich = false
  for (let i = 0; i < words.length;) {
    const w = words[i++]
    if (JOIN.has(w) && out.length) continue
    let letter = /^[a-g]$/.test(w) ? w : SOUNDS[w],
      acc = '',
      q = ''
    if (!letter) {
      const m = /^([a-g])([#b]?)(.*)$/.exec(w),
        whole = m && !WORDS.has(w) && parseChord(w)
      if (whole) [, letter, acc, q] = m
      else if (/^[a-g]{2,4}$/.test(w) && !WORDS.has(w)) {
        words = [...words.slice(0, i), ...w, ...words.slice(i)]
        continue
      } else return null
      if (acc || q) sure = rich = true
    } else if (/^[b-g]$/.test(w)) sure = true
    if (!acc && /^(flat|sharp)$/.test(words[i] ?? '')) {
      acc = words[i++] === 'flat' ? 'b' : '#'
      sure = rich = true
    }
    if (words[i] === 'half' && /^dim/.test(words[i + 1] ?? '')) {
      q = 'm7b5'
      i += 2
      if (KINDS[words[i]] === '7') i++
      sure = rich = true
    }
    while (words[i] in KINDS || (/sus$/.test(q) && words[i] in AFTER_SUS)) {
      q += /sus$/.test(q) && words[i] in AFTER_SUS ? AFTER_SUS[words[i]] : KINDS[words[i]]
      i++
      sure = rich = true
    }
    const p = parseChord(
      `${letter.toUpperCase()}${acc}${q.replace(/^M(?=\d)/, 'maj').replace(/^M$/, '')}`,
    )
    if (!p) return null
    out.push(`${letter.toUpperCase()}${acc}${p.quality}`)
  }
  return out.length ? { chords: out, sure, rich } : null
}
export function chordsIn(text) {
  let t = String(text)
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u266d/g, 'b')
    .replace(/\u266f/g, '#')
    .replace(/[^a-z0-9#'/ ]+/g, ' ')
    .replace(/(\d) ?\/ ?(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:hey|hi|ok|okay|so) )?(?:kai|calliope) /, '')
  const more = {},
    speed =
      /(?:\bat )(?:about |around )?(\d{2,3})(?: (?:bpm|beats?(?: (?:a|per) minute)?))?\b|\b(\d{2,3}) (?:bpm|beats?(?: (?:a|per) minute)?)\b/.exec(
        t,
      )
  if (speed) {
    more.bpm = +(speed[1] ?? speed[2])
    t = t.replace(speed[0], ' ')
  }
  for (const [k, re] of FEEL)
    if (re.test(t)) {
      more.feel = k
      t = t.replace(re, ' ')
      break
    }
  t = t.replace(/\s+/g, ' ').trim()
  const asked = t
  for (let was; was !== t;) {
    was = t
    t = t.replace(LEAD, '').trim()
  }
  const verb = t !== asked
  const b =
    /^(?:(?:a|the|another|good|nice|old|basic|simple|standard|classic|(minor)|major|twelve|12|bar|measure) )*blues(?: (?:loop|jam|shuffle|progression|groove|backing track|chords))*(?: (?:in|on)(?: the key of)? (.+?))?(?: key)?$/.exec(
      t.replace(TAIL, ''),
    )
  if (b) {
    const k = b[2] ? row(b[2].split(' ')) : { chords: ['E'] }
    if (k?.chords.length !== 1 || !/^[A-G][#b]?(m?7?)$/.test(k.chords[0])) return null
    const key = k.chords[0].replace(/7$/, '')
    return { blues: b[1] && !/m$/.test(key) ? (b[2] ? `${key}m` : 'Am') : key, ...more }
  }
  for (let was; was !== t;) {
    was = t
    t = t.replace(TAIL, '').trim()
  }
  if (!t) return null
  const r = row(t.split(' '))
  if (!r || !r.sure || (r.chords.length < 2 && !(r.rich && verb))) return null
  return { chords: r.chords, ...more }
}

// The way in with a finger: a few that are ready, and a line to type any others. It asks Kai the same way a voice would.
const READY = [
  'C G Am F',
  'Am F C G',
  'Dm7 G7 Cmaj7 A7',
  '12 bar blues in E',
  '12 bar blues in A',
  'Slow blues in C',
]
export function makeChords({ $, el, guard, room, ask }) {
  const d = $('chords'),
    shut = () => {
      if (d.open) d.close()
    },
    go = (text) => {
      shut()
      return ask(`play ${text}`)
    }
  function open() {
    const on = room.arr.vamp,
      box = el('input', {
        autocomplete: 'off',
        autocapitalize: 'characters',
        spellcheck: false,
        placeholder: 'C G Am F',
        value: on === 'chords' ? room.arr.harmony.chords.map((c) => c.name).join(' ') : '',
      }),
      note = el('p', {
        textContent: 'One for each bar, up to 16. Drums, bass and keys go round, and the tune is yours.',
      })
    box.setAttribute('aria-label', 'The chords, in order')
    const form = el('form', {}, box, el('button', { className: 'on', textContent: 'Start the band' }))
    form.onsubmit = guard((e) => {
      e.preventDefault()
      const t = box.value.trim()
      if (!t) return box.focus()
      if (!chordsIn(`play ${t}`)) {
        note.textContent = 'I cannot read that. Put a space between the chords, like C G Am F.'
        return box.focus()
      }
      return go(t)
    })
    d.replaceChildren(
      el('h3', { textContent: on ? 'Change the chords' : 'Name the chords' }),
      note,
      form,
      el(
        'div',
        { className: 'ready' },
        ...READY.map((t) =>
          el('button', { type: 'button', textContent: t, onclick: guard(() => go(t)) }),
        ),
      ),
      el(
        'div',
        { className: 'row' },
        el('button', { type: 'button', textContent: 'Not now', onclick: shut }),
      ),
    )
    if (!d.open) d.showModal()
  }
  return { open }
}
