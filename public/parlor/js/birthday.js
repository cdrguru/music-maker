// Who the birthday song is for. The name comes from what they said or typed, goes where the score prints "children", and is never stored: it is gone when the page closes.
export const SONG = 'Happy Birthday to You'
const FAMILY =
  'mom|mum|mommy|mama|mother|dad|daddy|papa|father|sister|brother|son|daughter|wife|husband|partner|grandma|granny|nana|grandmother|grandpa|grandad|grandfather|aunt|auntie|uncle|cousin|niece|nephew|friend|best friend|boss|teacher|neighbou?r|girlfriend|boyfriend|dog|cat|baby'
const NOBODY =
  /^(my|our|you|me|us|him|her|it|them|this|that|everyone|everybody|all|someone|somebody|again|please|now|song|there|party|cake|crowd|room|day|today|birthday|weekend|no ?one|(the |a )?(second|next|last|first|third) .*|(a |one )?(little|bit) .*)$/i
const LATER =
  /\s+(?:please|now|today|tonight|tomorrow|this|next|again|with|who|because|and (?:then|make|play|add|bring|keep)|in (?:the|a|my|his|her|their|[a-g])|on|at|a (?:bit|little)|slowly|slower|faster|louder|softer|quietly)(?:\s.*)?$/i
// A name and nothing else: letters, at most three words and 24 letters. An empty one means no name.
export function named(text) {
  let t = String(text ?? '')
    .replace(/<[^>]*>/g, '')
    .normalize('NFC')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^\p{L}\p{M}' -]+/gu, ' ')
    .replace(/(^|\s)['-]+|['-]+(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  t = t
    .replace(LATER, '')
    .replace(/'s(?: \w+)? (?:birthday|party)$/i, '')
    .replace(/'s$/i, '')
    .replace(/^(?:my|our|the|your|his|her|their|little|dear)\s+/i, '')
    .replace(new RegExp(`^(?:${FAMILY})\\s+(?=\\p{L})(?!and\\b)`, 'iu'), (m) =>
      /^(aunt|auntie|uncle|cousin|grandma|grandpa|granny|nana)\b/i.test(m) ? m : '',
    )
  if (NOBODY.test(t)) return ''
  const words = t.split(' ').filter(Boolean),
    kept = words.slice(0, /\band\b/i.test(t) ? 5 : 3)
  while (kept.join(' ').length > 24) kept.pop()
  while (/^and$/i.test(kept.at(-1) ?? '')) kept.pop()
  return kept.map((w) => (/^and$/i.test(w) ? 'and' : w[0].toUpperCase() + w.slice(1))).join(' ')
}
// The name in a request. An empty one is a birthday with nobody named, and null is not about a birthday at all. While the song is open, the name alone is enough.
export function nameIn(text, ctx = {}) {
  const t = String(text)
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[.!?;:"]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^(?:(?:hey|hi|ok|okay|so) ,? ?)?(?:kai|calliope)\b ?,? ?/i, ''),
    said = (re) => re.exec(t)?.groups.who
  const whose = said(
    /^(?:it is|it's|today is|today's|tomorrow is)\s+(?<who>.+?)(?:'s|s')? (?:\w+ )?birthday(?: today| tomorrow| party)?$/i,
  )
  if (whose) return named(whose)
  const song = /\bhappy birthday\b|\bbirthday song\b/i
  if (song.test(t)) {
    const who =
      said(
        /\b(?:birthday song|happy birthday)(?: song)?(?: to you)?,? (?:for|to|dear) (?!you\b)(?<who>.+)$/i,
      ) ??
      said(
        /^(?:sing|play) (?:for |to )?(?<who>(?!the\b|a\b|me\b|us\b)[\p{L}' -]+?) (?:the |a )?happy birthday$/iu,
      ) ??
      said(/^happy birthday,? (?!to\b|song\b|party\b|again\b|please\b)(?<who>[\p{L}' -]+)$/iu)
    return who === undefined ? null : named(who)
  }
  if (ctx.lesson !== SONG) return null
  if (
    /^(?:no|without (?:a|the|any)|take (?:out |off )?(?:the|that)|remove the|drop the|leave out the|forget the) ?name(?: out| off)?$/i.test(
      t,
    )
  )
    return ''
  if (
    /\b(?:verses?|line|top|beginning|start|end|key|note|words|notes|band|drums?|bass|piano|strings|choir|flute|horns|bells|guitar|while|minute|moment|second|bars?|song|one)\b/i.test(
      t,
    )
  )
    return null
  const who = said(
    /^(?:(?:the|her|his|their|my) name(?:'s| is)|(?:change|set|make) the name(?: to)?|(?:it's|it is|this is|this one is|this one's|make it|sing it|sing this(?: one)?|play it|play this(?: one)?|no,?|actually,?)?\s*for|sing (?:it|this(?: one)?) to|dear)\s+(?<who>.+)$/i,
  )
  return who === undefined ? null : named(who) || null
}
// The same song with the name in its words. One without a name is the song as it was printed.
export function addressed(song, name) {
  const who = song.title === SONG && named(name)
  if (!who) return song
  const say = (v) => v.replace(/chil- dren,/, `${who.replace(/ /g, '\u00a0')}, _`)
  return { ...song, to: who, words: say(song.words), verses: song.verses.map(say) }
}

// The way in with a finger: a line for the name, before the song or while it plays.
export function makeBirthday({ $, el, guard, room, done }) {
  const d = $('birthday'),
    shut = () => {
      if (d.open) d.close()
    },
    go = async (name) => {
      shut()
      await room.birthday(name)
      done(room.dear)
    }
  function open() {
    const on = room.lesson?.song.title === SONG,
      box = el('input', {
        autocomplete: 'off',
        autocapitalize: 'words',
        spellcheck: false,
        maxLength: 24,
        placeholder: 'Their name',
        value: room.dear,
      })
    box.setAttribute('aria-label', 'Their name')
    const form = el(
      'form',
      {},
      box,
      el('button', { className: 'on', textContent: on ? 'Put it in' : 'Sing it' }),
    )
    form.onsubmit = guard((e) => {
      e.preventDefault()
      if (!named(box.value)) return box.focus()
      return go(box.value)
    })
    d.replaceChildren(
      el('h3', { textContent: 'Whose birthday is it?' }),
      el('p', { textContent: 'Their name goes in the words. It is not kept.' }),
      form,
      el(
        'div',
        { className: 'row' },
        el('button', {
          type: 'button',
          textContent: on ? 'No name' : 'Sing it without a name',
          onclick: guard(() => go('')),
        }),
        el('button', { type: 'button', textContent: 'Not now', onclick: shut }),
      ),
    )
    if (!d.open) d.showModal()
    box.focus()
  }
  return { open }
}
