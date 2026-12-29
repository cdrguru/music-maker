// The four partners: Claude, Codex, Gemini and Grok, each through the owner's own sign-in.
// They use the same checked tools as everyone else. A partner's words are only ever shown as that partner's.
import { TOOLS } from './tools.js'
import { INSTRUMENTS, STYLES, DRUM } from './catalog.js'
import { StaleError } from './session.js'
import { newId } from './capture.js'

export const ORDER = ['claude', 'codex', 'gemini', 'grok']
export const NAMES = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', grok: 'Grok' }
export const JOBS = {
  arrange: 'Plays the instruments',
  rap: 'Raps',
  hook: 'Performs the hook',
  dj: 'DJ and hype',
  out: 'Sits out',
}
const PARTS = {
    drums: 'drums',
    bass: 'bass',
    keys: 'piano',
    guitar: 'guitar',
    strings: 'strings',
    melody: 'melody',
  },
  VOICES = ['rap', 'hook', 'dj']

const CRAFT = `Instruments by role: ${Object.entries(
  Object.groupBy(Object.entries(INSTRUMENTS), ([, v]) => v.role),
)
  .map(
    ([r, l]) =>
      `${r}: ${l.map(([k, v]) => `${k} (notes ${v.range.join(' to ')})`).join(', ')}, styles ${STYLES[r].join(', ')}`,
  )
  .join('. ')}.
Drum notes: ${Object.entries(DRUM)
  .map(([k, v]) => `${k} ${v}`)
  .join(', ')}.
add_part writes a generated part from the style, density and dynamics, and its track id is the role name. To make it yours, follow it in the same operations list with {"op":"edit_notes","action":"replace","track":"<role>","notes":[{"start":0,"dur":0.5,"pitch":40,"vel":90}]}, which replaces the whole part (start is in beats from the top, 0 based). Write real notes when you have an idea worth hearing.
Vocals are performed by a synthetic voice on this Mac, one line per bar. 8 to 11 syllables a line, the rhyme is the last word, spell words the way they sound, no stage directions. Keep it clean.`
const FORM =
  'You are a musician in a band, not a coding agent. Use no tools of your own, read no files. Answer with ONLY one JSON object, no code fence.'
const schema = (names) => JSON.stringify(TOOLS.filter((t) => names.includes(t.name)))
const DASH = new RegExp(`\\s*[${String.fromCharCode(0x2013, 0x2014)}]\\s*`, 'g'),
  clean = (s) =>
    String(s ?? '')
      .replace(DASH, ', ')
      .trim()

export class Band extends EventTarget {
  constructor(controller) {
    super()
    this.c = controller
    this.on = false
    this.status = {}
    this.history = []
    this.running = null
    this.jobs = { claude: 'rap', codex: 'arrange', gemini: 'hook', grok: 'out' }
  }
  emit(type, detail) {
    this.dispatchEvent(Object.assign(new Event(type), { detail }))
  }
  async refresh(fresh) {
    try {
      this.status = await (
        await fetch('/api/partners', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ fresh, consent: true }),
        })
      ).json()
    } catch {
      this.status = {}
    }
    this.emit('status')
  }
  ready(id) {
    return this.status[id]?.state === 'ready'
  }
  // A partner set to sit out is not part of the rounds.
  members() {
    return ORDER.filter((id) => this.jobs[id] !== 'out')
  }
  missing() {
    return this.members().filter((id) => !this.ready(id))
  }

  async ask(who, system, prompt, signal) {
    const r = await fetch('/api/partner', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ who, system, prompt, consent: this.on }),
        signal,
      }),
      j = await r.json().catch(() => ({}))
    if (!r.ok) {
      if (r.status === 503) this.refresh(true)
      throw Error(j.error ?? `${NAMES[who]} did not answer.`)
    }
    return j.answer
  }

  // Who should take this message: whoever is named, otherwise whoever has the job.
  route(text) {
    const named = ORDER.filter((id) =>
      new RegExp(
        `\\b(?:${id === 'gemini' ? 'gemini|jiminy' : id === 'claude' ? 'claude|cloud' : id === 'grok' ? 'grok|crock' : 'codex'})\\b`,
        'i',
      ).test(text),
    )
    if (named.length) return named
    const job = /\b(rap|verse|bars about|lyrics?|rhymes?)\b/i.test(text)
      ? 'rap'
      : /\b(hook|chorus|sing)\b/i.test(text)
        ? 'hook'
        : /\b(dj|hype|shout ?out|intro)\b/i.test(text)
          ? 'dj'
          : 'arrange'
    const who = ORDER.filter((id) => this.jobs[id] === job)
    return who.length
      ? who
      : ORDER.filter((id) => this.jobs[id] === 'arrange')
          .concat(ORDER.filter((id) => this.jobs[id] !== 'out'))
          .slice(0, 1)
  }
  async turn(who, text, { epoch, abort, group, rules }) {
    const system = `You are ${NAMES[who]}, in the player's band in MusicMaker, a live studio. Your job: ${JOBS[this.jobs[who]]}. The other members are ${ORDER.filter(
      (x) => x !== who,
    )
      .map((x) => `${NAMES[x]} (${JOBS[this.jobs[x]].toLowerCase()})`)
      .join(
        ', ',
      )}. The player directs.\n${FORM} Shape: {"reply":"one short spoken sentence","calls":[{"name":"tool name","args":{}}]}.\nDo only your share of a message meant for several people.\n${rules}\nIf there is no take and they want music, put start_song first.\n${CRAFT}\nTOOLS ${schema(['edit_arrangement', 'rap', 'teach', 'audition', 'control', 'inspect', 'say'])}`
    let extra = '',
      done = [],
      reply = ''
    for (let step = 0; step < 3; step++) {
      const a = await this.ask(
        who,
        system,
        `RECENT ${JSON.stringify(this.history.slice(-6))}\nSTATE ${JSON.stringify(this.c.context())}\nPLAYER: ${text}${extra}`,
        abort.signal,
      )
      if (abort.signal.aborted) throw new DOMException('Stopped', 'AbortError')
      reply = clean(a.reply)
      if (!a.calls.length) break
      const res = await this.c.run(a.calls, { epoch, group, by: NAMES[who] })
      done = done.concat(res.filter((r) => r.ok))
      if (res.every((r) => r.ok) && !a.calls.some((c) => c.name === 'inspect')) break
      if (step === 2) {
        const bad = res.find((r) => !r.ok)
        if (bad && !done.length)
          return { from: who, error: true, text: `I could not do that. ${bad.error}` }
      }
      extra = `\nYOU ALREADY CALLED ${JSON.stringify(a.calls)}\nRESULTS ${JSON.stringify(res)}\nFix only what failed, or finish.`
      if (done.some((r) => r.lesson)) break
    }
    this.history.push({ player: text }, { [NAMES[who]]: reply })
    return { from: who, text: reply, done }
  }

  // A round: one partner leads and must use everyone else, and there must be a voice.
  async round(lead, { theme = '', number = 1, short = false } = {}) {
    if (this.running) throw Error('A round is already being made.')
    if (!this.on) throw Error('Turn the band on first.')
    const out = this.missing()
    if (out.includes(lead)) throw Error(this.status[lead]?.note ?? `${NAMES[lead]} is not ready.`)
    if (out.length && !short)
      throw Error(
        `Every round needs everyone who is playing. ${out.map((id) => this.status[id]?.note ?? `${NAMES[id]} is not ready.`).join(' ')}`,
      )
    if (this.jobs[lead] === 'out') throw Error(`${NAMES[lead]} is sitting out.`)
    const members = this.members(),
      others = members.filter((id) => id !== lead && !out.includes(id)),
      abort = (this.running = new AbortController()),
      { c } = this,
      group = newId('round')
    const step = (who, text, more = {}) => this.emit('round', { who, text, ...more })
    try {
      c.newSong()
      let epoch = c.session.epoch
      const stop = () => {
        if (abort.signal.aborted) throw new DOMException('Stopped', 'AbortError')
        c.session.check(epoch)
      }
      step(lead, `${NAMES[lead]} is writing round ${number}`, { busy: true })
      const jobs = [...Object.keys(PARTS), ...VOICES]
      const leadSys = `You are ${NAMES[lead]}, leading round ${number} of a friendly songwriting competition between ${members.map((id) => NAMES[id]).join(', ')}. Each of you leads one round. The player judges. Make something special and surprising with one clear idea, not a stock beat.
${FORM} Shape: {"reply":"one sentence introducing the song","title":"song title","briefs":{${others.map((o) => `"${o}":{"jobs":["job"],"brief":"exact direction in under 70 words"}`).join(',')}},"calls":[{"name":"edit_arrangement","args":{"operations":[{"op":"start_song","bpm":88,"chords":[{"name":"Fm9","beats":4}]}],"reply":""}}]}.
Rules: every partner gets one or two jobs, and so do you. Jobs: ${jobs.join(', ')}. No job may be used twice, counting yours. Two instruments suit one player; a voice job stands alone. Aim for four or five instruments in total, spread across everyone, that leave each other room, and one or two voices. Across the song there must be drums or a strong pulse, a bass, and at least one of rap, hook or dj. In calls, put start_song first with a loop of exactly 8 bars, then your own part in the same reply (a rap call is separate from edit_arrangement). Tell partners the subject, the mood and the pocket so it sounds like one song.
${CRAFT}
TOOLS ${schema(['edit_arrangement', 'rap'])}`
      let plan,
        err = ''
      for (let i = 0; i < 3; i++) {
        plan = await this.ask(
          lead,
          leadSys,
          `${theme ? `The player wants it to be about: ${theme}` : 'Any subject you like.'}${err ? `\nYour last answer was rejected: ${err}\nLast answer: ${JSON.stringify(plan)}` : ''}`,
          abort.signal,
        )
        stop()
        err = this.checkPlan(plan, others)
        if (!err) {
          const res = await c.run(plan.calls, { epoch, group, by: NAMES[lead] })
          err = res
            .filter((r) => !r.ok)
            .map((r) => r.error)
            .join(' ')
        }
        if (!err) break
        if (i === 2) throw Error(`${NAMES[lead]} could not finish a plan. ${err}`)
        c.newSong()
        epoch = c.session.epoch
      }
      const title = clean(plan.title) || 'Untitled',
        arr0 = c.session.arr
      step(lead, clean(plan.reply), { title })
      await c.play()
      const failed = []
      await Promise.all(
        others.map(async (who) => {
          const { jobs: mine, brief } = plan.briefs[who],
            job = mine[0]
          step(who, `${NAMES[who]} is on ${mine.join(' and ')}`, { busy: true })
          const voice = VOICES.includes(job),
            sys = `You are ${NAMES[who]}, playing in round ${number}, led by ${NAMES[lead]}. The song is "${title}". Your part is ${mine.join(' and ')}. Touch nothing else.
${FORM} Shape: {"reply":"one short sentence about what you did","calls":[{"name":"${voice ? 'rap' : 'edit_arrangement'}","args":{}}]}.
${voice ? `Answer with one rap call with kind "${job}". ${job === 'dj' ? '2 to 4 short spoken lines that open the song: name it, name the band (' + members.map((id) => NAMES[id]).join(', ') + '), set the mood.' : job === 'hook' ? '4 lines that repeat and stick.' : '8 or 16 lines.'}` : `Answer with one edit_arrangement call that uses add_part for ${mine.map((j) => `role "${PARTS[j]}"`).join(' and ')}, then makes each one your own with edit_notes.`} Follow the brief, and make it better than the brief.
${CRAFT}
TOOLS ${schema([voice ? 'rap' : 'edit_arrangement'])}`
          let e = '',
            last
          for (let i = 0; i < 3; i++) {
            try {
              last = await this.ask(
                who,
                sys,
                `BRIEF FROM ${NAMES[lead].toUpperCase()}: ${brief}\nSTATE ${JSON.stringify(c.context())}${e ? `\nYour last answer was rejected: ${e}\nLast answer: ${JSON.stringify(last)}` : ''}`,
                abort.signal,
              )
              stop()
              e = this.checkJob(last.calls, mine)
              if (!e) {
                const res = await c.run(last.calls, { epoch, group, by: NAMES[who] })
                e = res
                  .filter((r) => !r.ok)
                  .map((r) => r.error)
                  .join(' ')
              }
            } catch (x) {
              if (x.name === 'AbortError' || x instanceof StaleError) throw x
              e = x.message
            }
            if (!e) return step(who, clean(last.reply), { jobs: mine })
          }
          failed.push(NAMES[who])
          step(who, `${NAMES[who]} did not land a part. ${e}`, { error: true })
        }),
      )
      // A round is never left without a voice: if the partner with the words dropped out, the lead covers it.
      if (!c.session.arr.loops.some((l) => l.vocal)) {
        const gone = others.find((o) => VOICES.includes(plan.briefs[o].jobs[0])),
          job = plan.briefs[gone]?.jobs[0] ?? 'rap'
        step(lead, `${NAMES[lead]} is covering the ${job}`, { busy: true })
        const v = await this.ask(
          lead,
          `You are ${NAMES[lead]}, leading "${title}". ${FORM} Shape: {"reply":"one short sentence","calls":[one rap call with kind "${job}"]}.\n${CRAFT}\nTOOLS ${schema(['rap'])}`,
          `Perform this yourself: ${plan.briefs[gone]?.brief ?? 'a rap about the song, 8 lines'}\nSTATE ${JSON.stringify(c.context())}`,
          abort.signal,
        )
        stop()
        const bad =
          this.checkJob(v.calls, [job]) ||
          (await c.run(v.calls, { epoch, group, by: NAMES[lead] }))
            .filter((r) => !r.ok)
            .map((r) => r.error)
            .join(' ')
        step(lead, bad || clean(v.reply), { error: !!bad })
      }
      stop()
      step(lead, `${NAMES[lead]} is listening back`, { busy: true })
      const A = c.session.arr,
        ids = [...A.tracks, ...A.loops].map((t) => t.id),
        main = ['rap', 'hook', 'dj'].find((k) => A.loops.some((l) => l.vocal === k)) ?? null
      let heard = null
      try {
        const blob = await c.engine.capturePass(
          { ...A, form: [{ name: 'All', parts: A.tracks.map((t) => t.id), vocal: main, level: 1 }] },
          () => abort.signal.aborted,
        )
        stop()
        if (blob) {
          const r = await fetch('/api/listen', { method: 'POST', body: blob, signal: abort.signal })
          if (r.ok) heard = await r.json()
          this.lastHeard = heard
        }
      } catch (x) {
        if (x.name === 'AbortError' || x instanceof StaleError) throw x
      }
      stop()
      let e2 = '',
        last
      for (let i = 0; i < 3; i++)
        try {
          last = await this.ask(
            lead,
            `You are ${NAMES[lead]}, finishing "${title}": balance the mix, then give the song its shape. ${FORM} Shape: {"reply":"one sentence to the player","calls":[{"name":"edit_arrangement","args":{"operations":[{"op":"mix","track":"bass","gain_db":-2,"pan":0},{"op":"set_form","sections":[{"name":"Intro","parts":["piano"],"vocal":"dj","level":0.7}]}],"reply":""}}]}.
Only mix and set_form. gain_db from -12 to 6. The main voice should sit about 3 to 6 dB above any single part.
Each section is one ${A.bars}-bar pass. Use 5 to 8 sections that build a real arc: a sparse way in, room under the words, a lift, a breakdown or a drop, a last peak, and an ending that lets go. Change who plays from section to section and use level for dynamics. ${A.loops
              .filter((l) => l.vocal)
              .map(
                (l) =>
                  `The ${l.vocal} vocal needs ${l.passes} section${l.passes > 1 ? 's, in order,' : ''} to be heard whole`,
              )
              .join('. ')}. Every part and every voice must appear. Leave some passes without a voice.`,
            `PART IDS ${A.tracks.map((t) => t.id).join(', ')}\nVOCAL MIX IDS ${A.loops.map((l) => `${l.id} (${l.vocal})`).join(', ')}\nSTATE ${JSON.stringify(c.context())}\n${heard ? `MEASURED FROM A REAL RECORDING OF ONE PASS WITH EVERYONE IN ${JSON.stringify(heard)}` : 'No recording could be measured, so mix from the parts.'}${e2 ? `\nYour last answer was rejected: ${e2}\nLast answer: ${JSON.stringify(last)}` : ''}`,
            abort.signal,
          )
          stop()
          const ops = last.calls.flatMap((x) =>
              x.name === 'edit_arrangement' ? (x.args?.operations ?? []) : [],
            ),
            form = ops.find((o) => o?.op === 'set_form')
          const mix = ops
            .filter((o) => o?.op === 'mix' && ids.includes(o.track))
            .map((o) => ({
              op: 'mix',
              track: o.track,
              ...(Number.isFinite(o.gain_db) ? { gain_db: Math.max(-12, Math.min(6, o.gain_db)) } : {}),
              ...(Number.isFinite(o.pan) && A.tracks.some((t) => t.id === o.track)
                ? { pan: Math.max(-1, Math.min(1, o.pan)) }
                : {}),
            }))
          if (!form?.sections?.length) throw Error('There is no set_form.')
          const unused = [
            ...A.tracks
              .filter((t) => !form.sections.some((s) => s?.parts?.includes(t.id)))
              .map((t) => t.id),
            ...A.loops
              .filter(
                (l) => l.vocal && form.sections.filter((s) => s?.vocal === l.vocal).length < l.passes,
              )
              .map((l) => `all of the ${l.vocal}`),
          ]
          if (unused.length) throw Error(`Not used: ${unused.join(', ')}.`)
          c.session.edit([...mix, form], { epoch, group })
          step(lead, clean(last.reply), { mixed: true })
          break
        } catch (x) {
          if (x.name === 'AbortError' || x instanceof StaleError) throw x
          e2 = x.message
          if (i === 2)
            step(lead, `The final shape did not land, so it plays as one loop. ${x.message}`, {
              error: true,
            })
        }
      const arr = c.session.arr,
        credits = {}
      for (const t of [...arr.tracks, ...arr.loops])
        if (t.by) (credits[t.by] ??= []).push(t.vocal ?? t.role)
      const voice = arr.loops.some((l) => l.vocal && !l.silent),
        used = members.filter((id) => credits[NAMES[id]]),
        counts = voice && members.length > 1 && used.length === members.length
      const info = {
        number,
        lead,
        title,
        credits,
        counts,
        why: counts
          ? ''
          : !voice
            ? 'It has no voice.'
            : `${members
                .filter((x) => !used.includes(x))
                .map((x) => NAMES[x])
                .join(' and ')} did not play.`,
      }
      c.session.arr = { ...arr, round: info }
      c.engine.arr = c.session.arr
      c.session.name = `Round ${number}, led by ${NAMES[lead]}: ${title}`
      void arr0
      await c.play()
      this.emit('finished', info)
      return info
    } finally {
      this.running = null
      this.emit('round', { done: true })
    }
  }
  checkPlan(p, others) {
    const ops = (p.calls ?? []).flatMap((x) => x.args?.operations ?? [])
    if (ops[0]?.op !== 'start_song')
      return 'calls must begin with edit_arrangement whose first operation is start_song.'
    const bpb = ops[0].beats_per_bar ?? 4,
      beats = (ops[0].chords ?? []).reduce((a, c) => a + (c?.beats ?? bpb), 0)
    if (beats !== bpb * 8) return `The chords add up to ${beats} beats. The loop must be exactly 8 bars.`
    const mine = [
      ...ops
        .filter((o) => o.op === 'add_part')
        .map((o) => Object.keys(PARTS).find((k) => PARTS[k] === o.role)),
      ...p.calls.filter((x) => x.name === 'rap').map((x) => x.args?.kind),
    ]
    if (!mine.length) return 'You have not taken a job yourself.'
    for (const o of others)
      if (
        !Array.isArray(p.briefs?.[o]?.jobs) ||
        !p.briefs[o].jobs.length ||
        p.briefs[o].jobs.length > 2 ||
        typeof p.briefs[o].brief !== 'string'
      )
        return `briefs.${o} needs jobs (one or two from the list) and a brief.`
    const theirs = others.flatMap((o) => p.briefs[o].jobs)
    if (theirs.some((j) => !Object.hasOwn(PARTS, j) && !VOICES.includes(j)))
      return `Use only these jobs: ${[...Object.keys(PARTS), ...VOICES].join(', ')}.`
    if (
      others.some((o) => p.briefs[o].jobs.length > 1 && p.briefs[o].jobs.some((j) => VOICES.includes(j)))
    )
      return 'A voice job stands alone.'
    const all = [...mine, ...theirs]
    if (new Set(all).size !== all.length) return 'A job was given twice.'
    if (!all.some((j) => VOICES.includes(j)))
      return 'There is no voice. Somebody has to rap, perform the hook or DJ.'
    return ''
  }
  checkJob(calls, mine) {
    const job = mine[0],
      roles = mine.map((j) => PARTS[j])
    if (!calls.length) return 'You sent no calls.'
    if (VOICES.includes(job))
      return calls.length === 1 &&
        calls[0].name === 'rap' &&
        calls[0].args?.kind === job &&
        !calls[0].args.for_player
        ? ''
        : `Send one rap call with kind "${job}".`
    const ops = calls.flatMap((x) => x.args?.operations ?? [])
    if (
      calls.some((x) => x.name !== 'edit_arrangement') ||
      roles.some((r) => !ops.some((o) => o.op === 'add_part' && o.role === r))
    )
      return `Send one edit_arrangement call that uses add_part for ${roles.join(' and ')}.`
    return ops.every(
      (o) =>
        roles.includes(o.op === 'add_part' ? o.role : o.track) &&
        ['add_part', 'edit_notes', 'mix', 'update_part'].includes(o.op),
    )
      ? ''
      : `Only touch your own part, ${roles.join(' and ')}.`
  }
  cancel() {
    this.running?.abort()
  }
}
