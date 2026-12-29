// The built-in command reader. No model: a small grammar that turns common requests into the same tool calls.
import { INSTRUMENTS } from './catalog.js'
const PARTS = [
  ['drums', /\b(drum(?:s|mer|ming| kit)?|percussion|kit|beat|brushes)\b/],
  ['bass', /\bbass(?:ist)?(?: ?line)?\b/],
  ['strings', /\b(strings?|violins?|cellos?|orchestra|pad|organ)\b/],
  ['guitar', /\bguitar(?:ist)?\b/],
  ['piano', /\b(electric piano|rhodes|keys part|second piano|comping piano)\b/],
  ['melody', /\b(flute|clarinet|melody|horn)\b/],
]
const ORD = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
}
const num = (s) => ORD[s] ?? (Number.isFinite(parseInt(s, 10)) ? parseInt(s, 10) : null)
const instrumentFor = (role, t) =>
  ({
    bass: /electric/.test(t) ? 'electric_bass' : /fretless/.test(t) ? 'fretless_bass' : 'upright_bass',
    drums: /rock|pop|tight|studio/.test(t) ? 'studio_drums' : 'jazz_drums',
    guitar: /steel|acoustic/.test(t) ? 'steel_guitar' : 'nylon_guitar',
    strings: /organ/.test(t) ? 'organ' : 'strings',
    piano: 'electric_piano',
    melody: /clarinet/.test(t) ? 'clarinet' : 'flute',
  })[role]

function bars(t, total) {
  let m
  if ((m = /last (\w+ )?bars?/.exec(t))) {
    const n = m[1] ? num(m[1].trim()) : 1
    if (n) return { from_bar: Math.max(1, total - n + 1), to_bar: total }
  }
  if ((m = /first (\w+ )?bars?/.exec(t))) {
    const n = m[1] ? num(m[1].trim()) : 1
    if (n) return { from_bar: 1, to_bar: Math.min(total, n) }
  }
  if ((m = /bars? (\w+)(?: ?(?:to|through|and|-) ?(\w+))?/.exec(t))) {
    const a = num(m[1]),
      b = m[2] ? num(m[2]) : a
    if (a) return { from_bar: a, to_bar: b ?? a }
  }
  return {}
}
const softness = (t) => {
  const little = /\b(little|bit|slightly|touch|tad)\b/.test(t) ? 0.12 : 0.22
  if (/\b(softer|quieter|gentler|lighter|less loud|turn (?:it |them |that )?down|down a)\b/.test(t))
    return -little
  if (/\b(louder|harder|stronger|turn (?:it |them |that )?up|up a)\b/.test(t)) return little
  return 0
}

export function parse(text, ctx) {
  const t = ` ${text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\.(?!\d)/g, ' , ')
    .replace(/[^\w\s'#.,/%-]/g, ' , ')
    .replace(/,/g, ' , ')
    .replace(/\s+/g, ' ')} `
  const call = (name, args) => [{ name, args }]
  const have = (role) => ctx.parts.find((p) => p.id === role || p.id.startsWith(role))
  const only = (action, reply) => call('control', { action, reply })
  if (/\b(undo|take that back|go back to before|put it back)\b/.test(t))
    return only('undo', 'Back to how it was.')
  if (/\bredo\b/.test(t)) return only('redo', 'Put back.')
  if (/\b(restore|bring back|back to|resume|return to)\b.*\b(groove|band|loop|jam|song)\b/.test(t))
    return ctx.dropped_out && !ctx.in_lesson
      ? call('edit_arrangement', { operations: [{ op: 'bring_back' }], reply: 'Everyone back in.' })
      : only('restore_groove', 'Back to the groove.')
  if (/\b(everyone|everybody|band|all)\b.*\bback( in)?\b/.test(t))
    return ctx.dropped_out
      ? call('edit_arrangement', { operations: [{ op: 'bring_back' }], reply: 'Everyone back in.' })
      : only('restore_groove', 'Back to the groove.')
  if (
    /\b(drop|everyone|everybody)\b.*\b(out|except|but) ?.*\bme\b|\bjust me\b|\bdrop (everyone|everybody|the band) out\b/.test(
      t,
    )
  )
    return call('edit_arrangement', {
      operations: [{ op: 'drop_out', keep: ['take'] }],
      reply: 'Just you.',
    })
  if (/^ (please )?(stop|halt|be quiet|silence)\b/.test(t)) return only('stop', '')
  if (/^ (please )?(play|start|go)( it| the loop| from the top)? ?,? $/.test(t))
    return only('play', 'From the top.')
  if (/\b(record|new take)\b/.test(t)) return only('record', 'Counting you in.')
  if (/\bmetronome|click\b/.test(t))
    return only(/\boff|no\b/.test(t) ? 'metronome_off' : 'metronome_on', '')
  let m
  if ((m = /\b(?:tempo|bpm|speed)\D*(\d{2,3})\b|\b(\d{2,3}) ?bpm\b/.exec(t)))
    return call('edit_arrangement', {
      operations: [{ op: 'set_tempo', bpm: +(m[1] ?? m[2]) }],
      reply: 'New tempo at the bar.',
    })
  if (/\b(quantize|tighten|straighten)\b/.test(t))
    return call('edit_arrangement', {
      operations: [{ op: 'set_quantize', on: !/\b(off|undo|no|original)\b/.test(t) }],
      reply: 'Done.',
    })
  if (
    /\b(show me|teach|what did you play|what (?:is|was) (?:the |that )|slowly|how do i play|learn)\b/.test(
      t,
    ) &&
    !/what (?:chord|key)/.test(t)
  ) {
    const role = PARTS.find(([, re]) => re.test(t))?.[0]
    const c = /(?:chord (\w+)|(\w+) chord)/.exec(t),
      n = c ? (num(c[1]) ?? num(c[2]) ?? (/last chord/.test(t) ? ctx.chords.length : null)) : null
    return call('teach', {
      ...(role && have(role) ? { track: have(role).id } : {}),
      ...(n
        ? { chord_number: n }
        : Object.keys(bars(t, ctx.bars)).length
          ? bars(t, ctx.bars)
          : { chord_number: 1 }),
    })
  }
  if (/\bwhat\b.*\b(key|chords?)\b/.test(t)) {
    if (!ctx.chords.length)
      return call('say', { reply: 'Play me something first and I will listen for the chords.' })
    const k = ctx.key,
      unsure = ctx.chords.filter((c) => c.could_be?.length && c.confidence < 0.7)
    return call('say', {
      reply: `I hear ${ctx.chords.map((c) => c.name).join(', ')}, ${k && k.confidence < 0.5 ? 'perhaps' : 'likely'} in ${k?.best}.${unsure.length ? ` ${unsure[0].name} could also be ${unsure[0].could_be[0]}.` : ''}`,
    })
  }

  // Arrangement requests, clause by clause, so each part gets only what was said about it.
  const ops = [],
    reply = []
  const clauses = t
    .split(
      / , | then | but | and (?=(?:a |an |some |the |make|bring|add|give|keep|mute|solo|turn|take|remove|drop|let|soft|light|warm|have)\b)/,
    )
    .filter((s) => s.trim())
  let verb = '',
    last = null
  for (const raw of clauses) {
    const c = ` ${raw.trim()} `
    const role = PARTS.find(([, re]) => re.test(c))?.[0]
    if (/\b(add|give|bring|want|need|put|get|have|play me|let's|start)\b/.test(c)) verb = 'add'
    else if (/\b(keep|leave the)\b/.test(c) && !/\bspace\b/.test(c)) verb = 'keep'
    else if (/\b(make|turn|change|mute|solo|remove|take)\b/.test(c)) verb = 'change'
    if (/\bleave (?:me |some |more )?(?:space|room)\b/.test(c)) {
      if (ops.length)
        ops.forEach((o) => {
          if (o.op === 'add_part') o.leave_space = true
        })
      else
        for (const p of ctx.parts)
          ops.push({
            op: 'update_part',
            track: p.id,
            leave_space: true,
            density_scale: undefined,
            density: Math.max(0.2, p.density * 0.8),
          })
      continue
    }
    if (verb === 'keep' && role) {
      verb = ''
      continue
    }
    const existing = role ? have(role) : null
    const ids = existing
      ? [existing.id]
      : role
        ? []
        : /\b(it|that|them|everything|this|both)\b/.test(c) || softness(c) || /\bbus(y|ier)\b/.test(c)
          ? /\beverything|all\b/.test(c)
            ? ctx.parts.map((p) => p.id)
            : ctx.last_changed.filter((x) => ctx.parts.some((p) => p.id === x))
          : []
    const range = bars(c, ctx.bars),
      soft = softness(c)
    if (role && !existing) {
      if (/\b(mute|remove|solo)\b/.test(c)) continue
      if (verb === '' && !/\b(warm|soft|light|some|an?)\b/.test(c)) continue
      const o = { op: 'add_part', role, instrument: instrumentFor(role, c), ...range, leave_space: true }
      if (/\b(soft|light|gentle|quiet|warm)\b/.test(c)) {
        o.dynamics = 0.38
      }
      if (/\b(light|sparse|simple)\b/.test(c)) o.density = 0.4
      if (/\b(busy|driving)\b/.test(c)) o.density = 0.8
      const style = [
        ['walking', /walk/],
        ['bossa', /bossa|latin/],
        ['brushes', /brush/],
        ['jazz', /jazz|swing/],
        ['ballad', /ballad/],
        ['pop', /pop|rock/],
        ['arpeggio', /arpeggi|finger ?pick/],
        ['strum', /strum/],
      ].find(([, re]) => re.test(c))?.[0]
      if (style && !(role === 'bass' && style === 'jazz')) o.style = style
      if (role !== 'drums' && ['jazz', 'brushes', 'ballad', 'pop'].includes(o.style)) delete o.style
      ops.push(o)
      reply.push(INSTRUMENTS[o.instrument].name.toLowerCase())
      last = role
      continue
    }
    for (const id of ids) {
      if (/\bremove|take out|get rid\b/.test(c)) ops.push({ op: 'remove_part', track: id })
      else if (/\bunmute\b/.test(c)) ops.push({ op: 'mix', track: id, mute: false })
      else if (/\bmute\b/.test(c)) ops.push({ op: 'mix', track: id, mute: true })
      else if (/\bsolo\b/.test(c)) ops.push({ op: 'mix', track: id, solo: !/\b(off|un)/.test(c) })
      else if (/\bhalf as (busy|much|many)\b|\bhalf the notes\b/.test(c))
        ops.push({ op: 'update_part', track: id, density_scale: 0.5 })
      else if (/\btwice as busy\b/.test(c)) ops.push({ op: 'update_part', track: id, density_scale: 2 })
      else if (/\b(less busy|simpler|sparser|fewer notes|calmer)\b/.test(c))
        ops.push({ op: 'update_part', track: id, density_scale: 0.7 })
      else if (/\b(busier|more notes|more active)\b/.test(c))
        ops.push({ op: 'update_part', track: id, density_scale: 1.4 })
      else if (soft) ops.push({ op: 'update_part', track: id, dynamics_change: soft })
      else if (/\b(different|new version|another version|regenerate|again)\b/.test(c))
        ops.push({ op: 'update_part', track: id, regenerate: true })
      else if (/\bwalk/.test(c) && id.startsWith('bass'))
        ops.push({ op: 'update_part', track: id, style: 'walking' })
      else if (Object.keys(range).length) ops.push({ op: 'update_part', track: id, ...range })
      else continue
      last = id
    }
  }
  const clean = ops.map((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)))
  if (clean.length)
    return call('edit_arrangement', {
      operations: clean,
      reply: reply.length
        ? `${reply.join(' and ').replace(/^./, (x) => x.toUpperCase())} coming in.`
        : 'Coming up on the next bar.',
    })
  return null
}
export const HELP =
  'Built-in commands understand things like: "add upright bass and light jazz drums", "make the drums half as busy", "a little softer", "undo that", "drop everyone out except me", "show me the second chord slowly", "restore the groove".'
