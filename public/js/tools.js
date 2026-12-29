// The bounded tools the model may call. The same controller serves the buttons, typed text and voice.
import { INSTRUMENTS, ROLES, STYLES } from './catalog.js'
import { EditError, StaleError, label, audible } from './session.js'
import { noteName } from './theory.js'
import { newId } from './capture.js'
import { passage, facts, compare, fingering } from './teach.js'

const S = (o) => ({ type: 'object', properties: o, additionalProperties: false })
const reply = {
  type: 'string',
  description: 'One short spoken sentence to the player, at most 15 words. Do not name notes here.',
}
const bar = { type: 'integer', minimum: 1, description: 'Bar number, first bar is 1' }
// Private render operations and Calliope extensions must never become
// callable just because another module registered them with Session.
const studioOps = [
  'start_song',
  'add_part',
  'update_part',
  'mix',
  'remove_part',
  'drop_out',
  'bring_back',
  'edit_notes',
  'set_form',
  'set_quantize',
  'set_tempo',
  'set_chord',
]
export const TOOLS = [
  {
    name: 'edit_arrangement',
    description:
      'Change the band. All operations apply together on the next bar, or none do. Put every change the player asked for in one call and touch nothing else.',
    parameters: {
      ...S({
        operations: {
          type: 'array',
          minItems: 1,
          maxItems: 24,
          items: {
            type: 'object',
            required: ['op'],
            properties: {
              op: { type: 'string', enum: studioOps },
              track: {
                type: 'string',
                description: 'Existing part id, or "take" for the player (mix only)',
              },
              role: { type: 'string', enum: Object.keys(ROLES) },
              instrument: { type: 'string', enum: Object.keys(INSTRUMENTS) },
              style: { type: 'string', enum: [...new Set(Object.values(STYLES).flat())] },
              density: {
                type: 'number',
                minimum: 0,
                maximum: 1,
                description: 'How busy: 0.25 sparse, 0.5 normal, 0.8 busy',
              },
              density_scale: {
                type: 'number',
                description: 'update_part only: 0.5 means half as busy as now',
              },
              dynamics: {
                type: 'number',
                minimum: 0,
                maximum: 1,
                description: '0.3 soft, 0.55 normal, 0.8 strong',
              },
              dynamics_change: {
                type: 'number',
                description: 'update_part only: -0.15 a little softer, 0.15 a little stronger',
              },
              leave_space: { type: 'boolean', description: 'Stay out of the right hand' },
              from_bar: bar,
              to_bar: bar,
              regenerate: { type: 'boolean', description: 'update_part only: write a new version' },
              gain_db: { type: 'number' },
              gain_change_db: { type: 'number' },
              pan: { type: 'number' },
              mute: { type: 'boolean' },
              solo: { type: 'boolean' },
              keep: {
                type: 'array',
                items: { type: 'string' },
                description: 'drop_out only: ids that keep playing. ["take"] is just the player',
              },
              action: {
                type: 'string',
                enum: ['add', 'replace', 'delete', 'transpose', 'move'],
                description: 'edit_notes only',
              },
              semitones: { type: 'integer' },
              beats: { type: 'number' },
              notes: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['start', 'dur', 'pitch'],
                  properties: {
                    start: { type: 'number', description: 'beats from the top, 0 based' },
                    dur: { type: 'number' },
                    pitch: { type: 'integer' },
                    vel: { type: 'integer' },
                  },
                },
              },
              note_ids: { type: 'array', items: { type: 'string' } },
              chords: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { name: { type: 'string' }, beats: { type: 'integer' } },
                },
                description: 'start_song only, when there is no take: the chord loop, 4 to 8 chords',
              },
              beats_per_bar: { type: 'integer' },
              sections: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    parts: { type: 'array', items: { type: 'string' } },
                    vocal: { type: 'string', enum: ['rap', 'hook', 'dj'] },
                    level: { type: 'number', description: 'energy, 0.4 to 1.3' },
                  },
                },
                description:
                  'set_form only: the shape of the whole song. Each section is one pass of the loop',
              },
              on: { type: 'boolean', description: 'set_quantize only' },
              grid: { type: 'number' },
              strength: { type: 'number' },
              bpm: { type: 'number' },
              chord_number: { type: 'integer' },
              name: { type: 'string', description: 'set_chord only, such as Am7' },
            },
          },
        },
        reply,
      }),
      required: ['operations', 'reply'],
    },
  },
  {
    name: 'teach',
    description:
      'Show the player what a part played: solo and loop a passage slowly with the notes lit up, then give them a turn. Also answers "what did you play over chord N". If they do not say which part, use the bass if there is one. The result holds the real notes.',
    parameters: {
      ...S({
        track: { type: 'string' },
        chord_number: { type: 'integer', description: 'Second chord is 2' },
        from_bar: bar,
        to_bar: bar,
        speed: { type: 'number', minimum: 0.25, maximum: 1, description: 'Default 0.5' },
      }),
    },
  },
  {
    name: 'audition',
    description: 'Solo one part, or a few bars of it, at full speed. Nothing is changed.',
    parameters: {
      ...S({ track: { type: 'string' }, from_bar: bar, to_bar: bar, reply }),
      required: ['track', 'reply'],
    },
  },
  {
    name: 'control',
    description:
      'Transport and history. undo reverses the last request in one step. restore_groove leaves a lesson and brings the band back.',
    parameters: {
      ...S({
        action: {
          type: 'string',
          enum: [
            'play',
            'stop',
            'record',
            'undo',
            'redo',
            'restore_groove',
            'metronome_on',
            'metronome_off',
          ],
        },
        reply,
      }),
      required: ['action', 'reply'],
    },
  },
  {
    name: 'inspect',
    description: 'Read the notes of a part or the take before editing single notes.',
    parameters: { ...S({ track: { type: 'string' }, from_bar: bar, to_bar: bar }), required: ['track'] },
  },
  {
    name: 'rap',
    description:
      'Perform or write vocals over the loop. Each line fills one bar and is placed on the beat in a synthetic voice, so write 8 to 11 syllables with the rhyme as the last word. Use as many lines as the loop has bars, or twice that.',
    parameters: {
      ...S({
        kind: { type: 'string', enum: ['rap', 'hook', 'dj'] },
        lines: { type: 'array', minItems: 1, maxItems: 16, items: { type: 'string' } },
        for_player: {
          type: 'boolean',
          description: 'true: show the words for the player to sing or rap, no voice',
        },
        reply,
      }),
      required: ['kind', 'lines', 'reply'],
    },
  },
  {
    name: 'say',
    description: 'Answer a question or ask one short question when no change is needed.',
    parameters: {
      ...S({ reply: { type: 'string', description: 'At most 35 words' } }),
      required: ['reply'],
    },
  },
]

export class Controller {
  constructor(session, engine) {
    this.session = session
    this.engine = engine
    this.lesson = null
    this.countInBars = 1
    this.bars = 4
    this.onRecorded = () => {}
  }

  context() {
    const { arr } = this.session,
      s = this.engine.scheduler,
      a = audible(arr)
    return {
      tempo: arr.bpm,
      meter: `${arr.bpb}/4`,
      bars: arr.bars,
      playing: s.playing,
      recording: !!s.rec,
      in_lesson: !!this.lesson,
      take: arr.take?.chart
        ? 'none: this song was started from a chord chart'
        : arr.take
          ? {
              notes: arr.take.notes.length,
              heard: a.take,
              right_hand_range: null,
              quantized: arr.quantize.on,
            }
          : null,
      key: arr.harmony.key && {
        best: arr.harmony.key.name,
        confidence: arr.harmony.key.confidence,
        or: arr.harmony.key.alternatives,
      },
      chords: arr.harmony.chords.map((c, i) => ({
        number: i + 1,
        name: c.name,
        bar: Math.floor(c.start / arr.bpb) + 1,
        beat: (c.start % arr.bpb) + 1,
        beats: c.dur,
        confidence: c.confidence,
        ...(c.alternatives.length ? { could_be: c.alternatives } : {}),
      })),
      parts: arr.tracks.map((t) => ({
        id: t.id,
        instrument: t.instrument,
        style: t.params.style ?? 'auto',
        density: +t.params.density.toFixed(2),
        dynamics: +t.params.dynamics.toFixed(2),
        bars: `${t.params.fromBar}-${t.params.toBar ?? arr.bars}`,
        notes: t.notes.length,
        gain_db: t.gain,
        heard: a.tracks.includes(t),
      })),
      vocals: arr.loops
        .filter((l) => l.vocal)
        .map((l) => ({ id: l.id, kind: l.vocal, by: l.by, lines: l.lines })),
      mic_loops: arr.loops.filter((l) => !l.vocal).map((l) => l.id),
      dropped_out: !!arr.dropout,
      song_sections: arr.form ?? undefined,
      last_changed: this.session.touched,
      recent_requests: this.session.log.slice(-4).map((l) => l.label),
      queued: s.queued.length ? 'a change is waiting for the next bar' : null,
    }
  }

  // One batch of calls from one model reply. Every arrangement edit in it lands together.
  async run(calls, { epoch = this.session.epoch, group = newId('turn'), by = null } = {}) {
    this.session.check(epoch)
    const reject = (error) => calls.map(() => ({ ok: false, error }))
    const results = new Array(calls.length)
    const edits = []
    // Validate the entire envelope before any call can have a side effect.
    for (const [i, call] of calls.entries()) {
      if (!TOOLS.some((t) => t.name === call?.name)) return reject(`There is no tool "${call?.name}".`)
      if (call.name !== 'edit_arrangement') continue
      const ops = call.args?.operations
      if (!Array.isArray(ops) || !ops.length) return reject('Each edit needs operations.')
      if (ops.some((op) => !studioOps.includes(op?.op))) return reject('Unknown arrangement operation.')
      edits.push(i)
    }
    // A transport or inspection cannot roll back with the draft. Partner rounds
    // can also request a separately rendered vocal after their backing track.
    if (edits.length && calls.some((c) => c.name !== 'edit_arrangement' && !(by && c.name === 'rap')))
      return reject('Send arrangement edits together, separately from other tools.')
    if (edits.length) {
      let r
      try {
        const ops = edits.flatMap((i) => calls[i].args.operations)
        r = { ok: true, ...this.session.edit(ops, { epoch, group, by }) }
      } catch (e) {
        if (e instanceof StaleError) throw e
        if (!(e instanceof EditError)) console.error(e)
        r = { ok: false, error: e.message }
      }
      if (!r.ok) return reject(r.error)
      edits.forEach((i) => {
        results[i] = r
      })
    }
    for (let i = 0; i < calls.length; i++) {
      if (results[i]) continue
      try {
        this.session.check(epoch)
        results[i] = {
          ok: true,
          ...(await this.one(calls[i].name, calls[i].args ?? {}, { epoch, group, by })),
        }
        if (calls[i].name === 'control') epoch = this.session.epoch
      } catch (e) {
        if (e instanceof StaleError) throw e
        results[i] = { ok: false, error: e.message }
      }
    }
    return results
  }
  async one(name, a, turn = {}) {
    const { session, engine } = this
    if (name === 'say') return {}
    if (name === 'rap') return this.vocal(a, turn)
    if (name === 'teach') return { lesson: await this.teach(a) }
    if (name === 'audition') return { audition: await this.audition(a) }
    if (name === 'inspect') {
      const z = session.arr,
        src = a.track === 'take' ? z.take : z.tracks.find((t) => t.id === a.track)
      if (!src) throw Error(`There is no part "${a.track}".`)
      const lo = ((a.from_bar ?? 1) - 1) * z.bpb,
        hi = (a.to_bar ?? a.from_bar ?? z.bars) * z.bpb
      return {
        notes: src.notes
          .filter((n) => n.start >= lo - 0.5 && n.start < hi)
          .slice(0, 80)
          .map((n) => ({
            id: n.id,
            start: +n.start.toFixed(2),
            dur: +n.dur.toFixed(2),
            pitch: n.pitch,
            name: noteName(n.pitch, z.harmony.key?.flats),
            vel: n.vel,
          })),
      }
    }
    if (name === 'control') {
      switch (a.action) {
        case 'play':
          await this.play()
          return { changes: ['Playing from the top'] }
        case 'stop':
          this.stop()
          return { changes: ['Stopped'] }
        case 'record':
          await this.record()
          return { changes: ['Recording after the count-in'] }
        case 'undo': {
          const u = session.undo()
          if (!u) throw Error('There is nothing to undo.')
          return { changes: [`Undid: ${u.label}`], when: u.when }
        }
        case 'redo': {
          const u = session.redo()
          if (!u) throw Error('There is nothing to redo.')
          return { changes: [`Redid: ${u.label}`], when: u.when }
        }
        case 'restore_groove':
          await this.restore()
          return { changes: ['The groove is back'] }
        case 'metronome_on':
        case 'metronome_off':
          engine.scheduler.metronome = a.action.endsWith('on')
          engine.emit('transport', {})
          return { changes: [`Metronome ${a.action.endsWith('on') ? 'on' : 'off'}`] }
      }
      throw Error(`Unknown action "${a.action}".`)
    }
  }
  // Words become a voice on the beat, on this Mac. The result only lands if nothing overtook it while it was being made.
  async vocal(a, { epoch = this.session.epoch, group, by } = {}) {
    const { arr } = this.session,
      kind = ['hook', 'dj'].includes(a.kind) ? a.kind : 'rap'
    if (!arr.take && !arr.tracks.length)
      throw Error('There is no loop to rap over yet. Start a song first.')
    const lines = (Array.isArray(a.lines) ? a.lines : [])
      .map((l) =>
        String(l)
          .replace(/[*_`"]/g, '')
          .trim(),
      )
      .filter(Boolean)
      .slice(0, 16)
    if (!lines.length || lines.some((l) => l.length > 140))
      throw Error('A verse is 1 to 16 short lines.')
    const barsPerLine = (60 / arr.bpm) * arr.bpb < 1.7 ? 2 : 1,
      passes = Math.max(1, Math.ceil((lines.length * barsPerLine) / arr.bars))
    const loop = {
      id: newId(kind),
      kind: 'audio',
      vocal: kind,
      by,
      name: `${by ?? 'Bandmate'}, ${kind}`,
      lines,
      barsPerLine,
      passes,
      bpm: arr.bpm,
      gain: 0,
      mute: false,
      solo: false,
      pan: 0,
      silent: !!a.for_player,
      rate: 44100,
    }
    if (a.for_player) loop.name = `Words for you, ${kind}`
    else {
      await this.engine.startAudio()
      const r = await fetch('/api/rap', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ lines, bpm: arr.bpm, bpb: arr.bpb, barsPerLine, kind }),
        }),
        j = await r.json()
      if (!r.ok) throw Error(j.error)
      this.session.check(epoch)
      if (this.session.arr.bpm !== arr.bpm || this.session.arr.bars !== arr.bars)
        throw Error('The tempo or form changed while the voice was being made. Ask again.')
      const pcm = new Float32Array(Uint8Array.from(atob(j.pcm), (c) => c.charCodeAt(0)).buffer),
        whole = new Float32Array(Math.round(passes * arr.bars * arr.bpb * (60 / arr.bpm) * j.rate))
      whole.set(pcm.subarray(0, whole.length))
      Object.assign(loop, { rate: j.rate, onsets: j.onsets })
      this.engine.addBuffer(loop.id, whole, j.rate)
    }
    return this.session.edit([{ op: 'add_vocal', loop, trusted: true }], { epoch, group })
  }
  newSong() {
    this.stop()
    this.session.reset()
  }
  async play() {
    if (!this.session.arr.take && !this.session.arr.loops.length)
      throw Error('There is no take yet. Record one or load the demo take.')
    await this.engine.startAudio()
    this.setLesson(null)
    this.engine.play(this.session.arr)
  }
  stop() {
    this.session.bump()
    this.setLesson(null)
    this.engine.stop()
  }
  panic() {
    this.session.bump()
    this.setLesson(null)
    this.engine.panic()
  }
  setLesson(l) {
    this.lesson = l
    this.engine.emit('lesson', l)
  }
  async record() {
    await this.engine.startAudio()
    if (this.engine.scheduler.rec) {
      this.engine.finishRecordingAtBar()
      return
    }
    this.session.bump()
    this.setLesson(null)
    this.engine.record({
      arr: this.session.arr,
      bars: this.bars,
      countInBars: this.countInBars,
      onTake: (take) => {
        if (!take) {
          this.engine.play(this.session.arr)
          if (!this.session.arr.take) this.engine.stop()
          return this.onRecorded(null)
        }
        this.session.setTake({ ...take, name: 'New take', source: 'played' }, { immediate: true })
        this.onRecorded(take)
      },
    })
  }
  async loadTake(take) {
    await this.engine.startAudio()
    this.setLesson(null)
    this.engine.stop()
    this.session.setTake(take)
    this.engine.play(this.session.arr)
  }
  async teach(a) {
    const { arr } = this.session,
      p = passage(arr, a),
      speed = a.speed ?? 0.5
    if (!(speed >= 0.25 && speed <= 1)) throw Error('Speed runs from 0.25 to 1.')
    await this.engine.startAudio()
    const hand = p.track.role === 'bass' ? 'left' : 'right'
    const f = facts(arr, p)
    this.setLesson({
      ...p,
      speed,
      hand,
      facts: f,
      fingers: p.track.role === 'drums' ? new Map() : fingering(p.notes, hand),
      phase: 'listen',
      result: null,
    })
    this.engine.startLesson({
      from: p.from,
      len: p.len,
      tracks: [{ id: p.track.id, notes: p.notes }],
      speed,
      bpb: arr.bpb,
      bpm: arr.bpm,
      phases: ['listen', 'listen', 'count', 'turn'],
    })
    return {
      ...f,
      speed: `${speed * 100}% at the same pitch`,
      then: 'two listens, a count-in, then your turn',
    }
  }
  async audition(a) {
    const { arr } = this.session,
      p = passage(arr, {
        track: a.track,
        from_bar: a.from_bar ?? 1,
        to_bar: a.to_bar ?? a.from_bar ?? arr.bars,
      })
    await this.engine.startAudio()
    this.setLesson({
      ...p,
      speed: 1,
      hand: 'right',
      facts: facts(arr, p),
      fingers: new Map(),
      phase: 'listen',
      audition: true,
    })
    this.engine.startLesson({
      from: p.from,
      len: p.len,
      tracks: [{ id: p.track.id, notes: p.notes }],
      speed: 1,
      bpb: arr.bpb,
      bpm: arr.bpm,
      phases: ['listen'],
    })
    return { part: label(p.track), notes: p.notes.length }
  }
  scoreTurn(take) {
    const l = this.lesson
    if (!l) return null
    l.result = compare(l.notes, take.notes, {
      from: l.from,
      bpm: this.session.arr.bpm * l.speed,
      flats: this.session.arr.harmony.key?.flats,
    })
    this.engine.emit('lesson', l)
    return l.result
  }
  async restore() {
    if (!this.session.arr.take) throw Error('There is no groove to go back to.')
    this.setLesson(null)
    this.engine.play(this.session.arr)
  }
}
