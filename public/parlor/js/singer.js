// What a singer asks for: a verse, a note, a song picked for them, and how they did. And the three things Kai offers when she cannot do something.
// An offer is [what the button says, what tapping it asks for]. Everything offered is a request the reader understands.
import { SONGS, CAROLS, OTHERS, program, find } from './lessons.js'

const name = (s) => s.title.split(' (')[0],
  listed = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} or ${l.at(-1)}`)
// Three songs, starting with ones they have not just sung. Carols only in their season, or when they are asked for.
export function songOffers(
  ctx = {},
  { list = (ctx.plain ? OTHERS : program(ctx.today)).filter((s) => !s.day), ask = 'play' } = {},
) {
  const others = list.filter((s) => s.title !== ctx.lesson),
    fresh = others.filter((s) => !ctx.sung?.includes(s.title)),
    three = [...fresh, ...others.filter((s) => !fresh.includes(s))].slice(0, 3)
  return three.map((s) => [name(s), `${ask} ${name(s)}`])
}
export const suggest = (o) => listed(o.map(([label]) => label))
export function offers(ctx = {}) {
  const same = (...l) => l.map((x) => (Array.isArray(x) ? x : [x, x.toLowerCase()]))
  if (ctx.singing || ctx.lesson)
    return same(
      'A little lower',
      ['That verse again', 'sing that verse again'],
      ['My note', 'give me my note'],
    )
  if (ctx.scene) return same('Make it bigger', 'Make it calmer', 'Keep this scene')
  if (ctx.made)
    return same(['Another one', 'play another one'], 'A bit slower', ['Softer', 'turn it down'])
  if (ctx.playing) return same('Bring in the bass', 'Softer drums', 'A bit slower')
  return songOffers(ctx)
}

const NUMBER = {
  one: 1,
  first: 1,
  '1st': 1,
  won: 1,
  two: 2,
  second: 2,
  '2nd': 2,
  to: 2,
  too: 2,
  three: 3,
  third: 3,
  '3rd': 3,
  four: 4,
  fourth: 4,
  '4th': 4,
  for: 4,
  five: 5,
  fifth: 5,
  six: 6,
  sixth: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
}
const PART_OF = '(?:verse|stanza|chorus|refrain)',
  NTH = 'first|1st|second|2nd|third|3rd|fourth|4th|fifth|sixth'
// Which verse they mean: a number, last, next, or again. Null when it is not about a verse.
function verseIn(t) {
  if (!new RegExp(`\\b${PART_OF}\\b`).test(t) || /\b(words|lyrics|how many|what|which)\b/.test(t))
    return null
  if (new RegExp(`\\b(last|final) ${PART_OF}\\b`).test(t)) return 'last'
  const nth =
    new RegExp(`\\b(${NTH}) ${PART_OF}\\b`).exec(t)?.[1] ??
    new RegExp(
      `\\b${PART_OF} (?:number )?(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\\b(?! more)`,
    ).exec(t)?.[1] ??
    new RegExp(`\\b${PART_OF} (to|too|for|won)$`).exec(t)?.[1]
  if (nth) return NUMBER[nth] ?? +nth
  if (new RegExp(`\\bnext ${PART_OF}\\b|\\bskip (this|that|the) ${PART_OF}\\b`).test(t)) return 'next'
  return new RegExp(
    `\\b(again|repeat|redo|over|once more|one more time)\\b|\\b(start|beginning|top) of (the|this|that) ${PART_OF}\\b`,
  ).test(t)
    ? 'again'
    : null
}
const NOTE =
  /\b(give|play|hear|need|want|find|get|what's|what is|where's|where is)\b.*\b(my|the|a) (first |starting |start |opening )?note\b|^(the |my )?(first |starting |opening )?note$|\bwhat note (do|should|am) i (start|come|begin|sing|supposed)/
const PICK =
  /^(just )?(you )?(pick|choose|decide|select)( (a|one|some|any|another|something|anything|the|out|us|me|next|what|which)\b.*)?$/
const WANT =
    /^(i )?((just )?(want|wanna|like|love|need|would like)( to)? |let me |can i |can we |may i |we (want to|can) )?(just )?sing( (something|anything|some|a|an|one|song|songs|more|too|with you|here|something else))*$/,
  IDEA =
    /\bwhat (should|shall|can|could|do|would) (i|we|you) (want to |like to |think i should )?sing\b|\b(don't|do not) know what to sing\b|\b(ideas?|suggest(ions?)?|recommend) ?(for|a|some)? ?(songs?|something)?( to sing)?$/
const HOW = [
  /\bhow (did|do) (i|we|it|that) (do|sing|sound|go)$/,
  /\bhow did (i|we) (do|sing|sound)\b/,
  /\bhow (was|were|is) (that|my|our|it|this)( (last )?(singing|voice|performance|note|verse|song|one))?$/,
  /\bhow (am|are) (i|we) (doing|singing|sounding)\b/,
  /\b(was|am|were) (i|we|that|my (singing|voice)) (singing )?(it )?(in tune|on key|on pitch|on time|off|flat|sharp|out of tune|good|ok|okay|any good|right|alright|bad|terrible|awful|better)\b/,
  /\bdid (i|we|that) (do|sing|sound|hit|get)\b.*\b(good|well|ok|okay|right|in tune|better|notes?|nice)\b/,
  /\bdid you (like|hear|enjoy) (my|me|that|how i|the way i|us|our)\b/,
  /^(rate|score|judge|grade) (me|my|that|our|us)\b/,
  /\bwhat (did|do) you think( (of|about) (me|my|that|our|it)\b.*)?$/,
  /^(you )?hear me sing(ing)?$/,
]
const SHY =
  /^(but )?i (can't|cannot|can not|don't) sing( (very )?well| at all)?$|\b(bad|terrible|awful|horrible) (singer|voice)\b|\bnot (a|much of a) (very )?(good )?singer\b/
const FIND =
  /\b(find|get|work out|figure out|measure|test|check)( out)? (me )?(my (best |singing |vocal )?(key|range|voice)\b|(a|the|what|which) (best |right )?key\b)|\bwhat('s| is) my (best |singing |vocal )?(key|range)\b|\b(what|which) key (should i|suits?|fits?|works|can i|(is|would be) (best|right|good|better))\b|\b(fits?|suits?|match(es)?|set (it|this|that|them|the songs?) (to|for)|put (it|this|that|them|the songs?) in(to)?) my (voice|range|key)\b/
const FORGET =
  /\bforget (about )?my (singing |vocal )?(key|voice|range)s?\b|\bback (in|to|into) (their|its) (own |original |first |normal |usual )?keys?\b/
const HIGH =
    /\b(can't|cannot|can not|couldn't|hard to|trouble|struggl\w+)\b.*\b(reach|hit|sing|get|go|make|with)\b.*\b(high|top)\b/,
  LOW =
    /\b(can't|cannot|can not|couldn't|hard to|trouble|struggl\w+)\b.*\b(reach|hit|sing|get|go|make|with)\b.*\b(low|bottom|deep)\b/

// Reads one plain request, already in lower case. Null when it is about something else.
export function singer(t, ctx) {
  const one = (tool, args) => [{ name: tool, args }],
    say = (reply, o) => one('say', { reply, ...(o ? { offers: o } : {}) }),
    open = ctx.singing || !!ctx.lesson,
    first = (what) => say(`Pick a song first, and then ${what}.`, songOffers(ctx)),
    little = /\b(little|bit|touch|slightly|tad)\b/.test(t)
  if (/\bhow many verses\b|\b(what|which) verse\b/.test(t))
    return open && ctx.verses
      ? say(
          `${ctx.lesson.split(' (')[0]} has ${ctx.verses === 1 ? 'one verse, and we sing it twice' : `${ctx.verses} verses`}.${ctx.playing && ctx.verses > 1 && ctx.verse ? ` This is verse ${ctx.verse}.` : ''}`,
        )
      : first('I can tell you')
  if (FORGET.test(t)) return one('find_key', { action: 'forget' })
  if (FIND.test(t) && !find(t)) return one('find_key', { action: 'find' })
  const verse = verseIn(t)
  if (verse) {
    const song = find(t),
      other = song && !(open && song.title === ctx.lesson)
    if (!open && !song) return first('I can go to any verse')
    const count = other ? song.verses.length : ctx.verses
    if (count > 1 && verse > count)
      return say(
        `${(other ? song.title : ctx.lesson).split(' (')[0]} has ${count} verses. Which one?`,
        Array.from({ length: Math.min(3, count) }, (_, i) => [
          `Verse ${i + 1}`,
          `${other ? `play ${name(song)} from ` : ''}verse ${i + 1}`,
        ]),
      )
    return [
      ...(other ? one('sing', { song: song.title }) : []),
      { name: 'verse', args: { to: String(verse) } },
    ]
  }
  if (NOTE.test(t) && !/\b(wrong|high|low|last|longer|shorter|sticky)\b/.test(t))
    return open ? one('first_note', {}) : first('I can give you your note')
  if (
    PICK.test(t) &&
    !/\b(key|tempo|speed|sound|instrument|drums?|beat|bass|lights?|mood|notes?)\b/.test(t)
  ) {
    const kind = /\b(carol|christmas)\b/.test(t)
      ? CAROLS
      : /\b(broadway|show ?tune|musical)\b/.test(t)
        ? SONGS.filter((s) => s.show)
        : ctx.plain
          ? OTHERS
          : null
    return one('sing', { song: kind ? find(songOffers(ctx, { list: kind })[0][1]).title : 'any' })
  }
  if (HOW.some((re) => re.test(t))) {
    if (!ctx.simple)
      return say(
        'I follow what you play, but I do not listen while you sing. On the Sing screen you can record yourself with the band and hear it back.',
      )
    const honest = "I do not listen while you sing, so I can't tell you."
    if (!ctx.can_record) return say(honest)
    return open
      ? say(`${honest} Tap Record, and we will hear it together.`, [
          ['Record me', 'record me singing'],
          ...offers(ctx).slice(0, 2),
        ])
      : say(`${honest} Pick a song and tap Record, and we will hear it together.`, songOffers(ctx))
  }
  if (SHY.test(t))
    return say(
      'Nobody is keeping score here. If a song sits too high, tap Lower.',
      open ? offers(ctx) : songOffers(ctx),
    )
  if (HIGH.test(t)) return one('key', { change: little ? -1 : -2 })
  if (LOW.test(t)) return one('key', { change: little ? 1 : 2 })
  if (WANT.test(t) || IDEA.test(t)) {
    const o = songOffers(ctx)
    return say(
      `${ctx.singing && ctx.playing && WANT.test(t) ? 'Go on, the words are up. Or how about' : 'How about'} ${suggest(o)}?`,
      o,
    )
  }
  return null
}
