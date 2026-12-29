// One conversation. A connected model when there is one, the built-in command reader when there is not.
// The two are never passed off as each other: every reply says where it came from.
import { TOOLS, Controller } from './tools.js'
import { StaleError } from './session.js'
import { parse, HELP } from './commands.js'
import { explain, truthful } from './teach.js'
import { newId } from './capture.js'

const SYSTEM = `You are the player's bandmate, arranger and teacher in MusicMaker, a live studio. The player's hands are on the keyboard, so be brief and let the music answer.
Rules:
- Act through tools. To change the band, call edit_arrangement once with every change in it. Change only what was asked. If they say to keep a part, do not touch it.
- Use add_part for a part that does not exist and update_part for one that does. Part ids are in STATE.
- "Half as busy" is update_part with density_scale 0.5. "A little softer" is update_part with dynamics_change -0.12 on last_changed parts. "Last two bars" of ${'{bars}'} bars means from_bar and to_bar.
- "Light" means density about 0.4 and dynamics about 0.4. "Soft" or "warm" means dynamics about 0.4. Use the styles in the schema that match the request (jazz drums: style jazz).
- "Drop everyone out except me" is drop_out with keep ["take"]. "Undo that" is control undo.
- "What did you play" or "show me" is teach. Never guess notes: the tool result has them.
- Chord names in STATE are estimates. When confidence is low or could_be is present, say you are not sure.
- reply is spoken aloud: plain words, no lists, no dashes, and do not claim anything is done beyond the tool call.
- If a message is not addressed to the band or makes no sense, call say with an empty reply.`

export class Agent extends EventTarget {
  constructor(controller) {
    super()
    this.c = controller
    this.status = { llm: { ok: false } }
    this.history = []
    this.busy = null
    this.cloudOk = false
    this.forceLocal = false
    this.band = null
  }
  emit(type, detail) {
    this.dispatchEvent(Object.assign(new Event(type), { detail }))
  }
  get mode() {
    const l = this.status.llm
    return !this.forceLocal && l.ok && (!l.cloud || this.cloudOk) ? 'model' : 'commands'
  }
  cancel() {
    // The model fetch may be over while a vocal is still being rendered.
    if ((this.busy || this.band?.running) && this.c instanceof Controller) this.c.session.bump()
    this.busy?.abort()
    this.busy = null
    this.band?.cancel()
  }

  // `epoch` is the moment the player spoke. A stop or undo since then drops the request.
  async send(text, { epoch = this.c.session.epoch, source = 'typed' } = {}) {
    text = text.trim()
    if (!text) return
    // A pause mid-sentence arrives as two pieces. If the first has not been acted on yet, they become one request.
    const said = text,
      open =
        this.busy &&
        !this.band?.running &&
        source === 'voice' &&
        this.heard?.epoch === epoch &&
        this.heard.log === this.c.session.log.at(-1)
          ? this.heard.text
          : ''
    if (open) text = `${open} ${text}`
    const current = epoch === this.c.session.epoch
    this.cancel()
    if (current) epoch = this.c.session.epoch
    this.heard = source === 'voice' ? { text, epoch, log: this.c.session.log.at(-1) } : null
    const abort = (this.busy = new AbortController()),
      id = newId('turn')
    this.emit('user', { id, text: said, source })
    this.emit('thinking', { id, on: true })
    try {
      // These time-sensitive cues use the same local mix edit even with a model connected.
      const cue = /^(drop|mute|unmute|bring back)\s+(?:the\s+)?drums?[.!]?$/i.exec(text)
      const localText = cue ? (/^(drop|mute)$/i.test(cue[1]) ? 'mute drums' : 'unmute drums') : text
      if (!cue && !this.forceLocal && this.band?.on) {
        // Stop, undo and lessons stay instant and local. Everything else goes to a partner.
        const quick = parse(text, this.c.context())
        if (!(
          quick &&
          quick.every((q) => ['control', 'teach', 'audition'].includes(q.name)) &&
          !/\b(claude|codex|gemini|grok)\b/i.test(text)
        )) {
          const who = this.band.route(text),
            rules = SYSTEM.split('\n').slice(2).join('\n').replace('{bars}', this.c.context().bars)
          await Promise.all(
            who.map(async (w) => {
              try {
                const r = await this.band.turn(w, text, { epoch, abort, group: id, rules })
                if (!abort.signal.aborted)
                  this.emit('reply', {
                    id,
                    from: r.from,
                    text: r.text,
                    error: r.error,
                    receipt: receipt(r.done ?? []),
                  })
              } catch (e) {
                if (abort.signal.aborted || e instanceof StaleError || e.name === 'AbortError') throw e
                this.emit('reply', { id, from: w, error: true, text: e.message })
              }
            }),
          )
          return
        }
      }
      const out =
        !cue && this.mode === 'model'
          ? await this.model(text, { epoch, abort, group: id })
          : await this.local(localText, { epoch, group: id })
      if (!abort.signal.aborted) {
        this.emit('reply', { id, ...out })
        return out
      }
    } catch (e) {
      if (e.name === 'AbortError' || abort.signal.aborted) {
        if (!this.heard?.text.startsWith(text) || this.heard.text === text)
          this.emit('reply', { id, cancelled: true, text: 'Stopped before anything changed.' })
      } else if (e instanceof StaleError) this.emit('reply', { id, stale: true, text: e.message })
      else this.emit('reply', { id, error: true, text: e.message })
    } finally {
      if (this.busy === abort) this.busy = null
      this.emit('thinking', { id, on: false })
    }
  }

  async local(text, { epoch, group }) {
    const calls = (this.c.parse ?? parse)(text, this.c.context())
    if (!calls)
      return {
        from: 'commands',
        text: this.c.help ?? `I did not understand that without the AI connected. ${HELP}`,
        silent: true,
      }
    const [r] = await this.c.run(calls, { epoch, group })
    if (!r.ok) return { from: 'commands', text: r.error, error: true }
    return {
      from: 'commands',
      text: r.lesson ? explain(r.lesson) : (calls[0].args.reply ?? ''),
      receipt: receipt([r]),
    }
  }

  async model(text, { epoch, abort, group }) {
    const ctx = this.c.context()
    const system = (this.c.system ?? SYSTEM).replace('{bars}', ctx.bars)
    const messages = [
      { role: 'system', content: system },
      ...this.history.slice(-8),
      { role: 'user', content: `STATE ${JSON.stringify(ctx)}\n\nPLAYER: ${text}` },
    ]
    const tools = (this.c.tools ?? TOOLS).map((t) => ({ type: 'function', function: t }))
    let done = []
    let rejectedEdit = null
    const refusal = () => ({ from: 'model', error: true, text: 'I could not do that. ' + rejectedEdit })
    for (let step = 0; step < 4; step++) {
      const msg = await this.ask({ messages, tools, tool_choice: 'required' }, abort.signal)
      if (abort.signal.aborted) throw new DOMException('Stopped', 'AbortError')
      const raw = msg.tool_calls ?? []
      if (!raw.length && rejectedEdit) return refusal()
      if (!raw.length)
        return this.finish(text, msg.content || 'I am not sure what to change there.', done)
      const calls = raw.map((c) => {
        try {
          return { id: c.id, name: c.function.name, args: JSON.parse(c.function.arguments || '{}') }
        } catch {
          return { id: c.id, name: c.function.name, args: {} }
        }
      })
      if (rejectedEdit && calls.some((call) => !['inspect', 'edit_arrangement'].includes(call.name)))
        return refusal()
      const results = await this.c.run(calls, { epoch, group })
      // An explanation cannot turn a refused edit into a success.
      const edit = calls.findIndex((call) => call.name === 'edit_arrangement')
      if (edit >= 0) rejectedEdit = results[edit].ok ? null : results[edit].error
      epoch = this.c.session.epoch
      messages.push({ role: 'assistant', content: msg.content || '', tool_calls: raw })
      calls.forEach((c, i) =>
        messages.push({
          role: 'tool',
          tool_call_id: c.id ?? `call${i}`,
          content: JSON.stringify(results[i]),
        }),
      )
      done = done.concat(results.filter((r) => r.ok))
      const lesson = results.find((r) => r.ok && r.lesson)?.lesson
      if (lesson) {
        messages.push({
          role: 'user',
          content:
            'It is playing slowly now. In at most 40 words, tell the player which notes these are and explain one musical choice, using only the notes and roles in the tool result. Plain sentences, no lists.',
        })
        let say = ''
        try {
          say = (await this.ask({ messages, max_tokens: 160 }, abort.signal)).content?.trim() ?? ''
        } catch (e) {
          if (abort.signal.aborted) throw e
        }
        const good = say && truthful(say, lesson)
        return this.finish(text, good ? tidy(say) : explain(lesson), done, good ? 'model' : 'notes')
      }
      if (results.every((r) => r.ok) && !calls.some((c) => c.name === 'inspect'))
        return this.finish(
          text,
          calls
            .map((c) => c.args?.reply)
            .filter(Boolean)
            .at(-1) ?? '',
          done,
        )
      if (step === 3 || (step === 2 && results.some((r) => !r.ok))) {
        const bad = results.find((r) => !r.ok)
        if (bad) return { from: 'model', error: true, text: `I could not do that. ${bad.error}` }
      }
    }
    return { from: 'model', error: true, text: 'I could not work that out. Try saying it another way.' }
  }
  finish(text, say, done, from = 'model') {
    if (typeof say !== 'string') say = ''
    this.history.push(
      { role: 'user', content: text },
      { role: 'assistant', content: say || receipt(done) || 'Done.' },
    )
    return { from, text: tidy(say), receipt: receipt(done) }
  }
  async ask(body, signal) {
    const r = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...body, cloudConsent: this.cloudOk }),
      signal,
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw Error(j.error ?? 'The AI did not answer. The built-in commands still work.')
    return j.message
  }
}
const DASH = new RegExp(`\\s*[${String.fromCharCode(0x2013, 0x2014)}]\\s*`, 'g')
const tidy = (s) =>
  (s ?? '')
    .replace(DASH, ', ')
    .replace(/[*_`#]{1,3}(?=\S)|(?<=\S)[*_`]{1,3}/g, (m) => (m === '#' ? '#' : ''))
    .trim()
// Written from what the engine accepted, never from what the model said.
export function receipt(results) {
  return [...new Set(results)]
    .flatMap((r) =>
      r.changes?.length
        ? [r.changes.join('. ') + (r.when?.seconds > 0.05 ? `. In at bar ${r.when.bar + 1}` : '')]
        : [],
    )
    .join('. ')
}
