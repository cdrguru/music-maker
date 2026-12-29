// The room: one song, one sound engine, the loop maker, and Kai's ears. The screen and the bandmate both act through here.
import { Session, emptyArrangement } from '../../js/session.js'
import { LOOKAHEAD } from '../../js/scheduler.js'
import { INSTRUMENTS } from '../../js/catalog.js'
import { newId } from '../../js/capture.js'
import './packs.js'
import './song.js'
import { plan, STYLES, MADE } from './make.js'
import { isLayer } from './song.js'
import { PARTS } from './parts.js'
import { Studio } from './studio.js'
import { LoopMaker } from './loops.js'
import { Listener, Jam } from './jam.js'
import { planJam } from './jamon.js'
import {
  Lesson,
  arranged,
  lines,
  find,
  passes,
  SONGS,
  OTHERS,
  carolTime,
  opener,
  INTRO,
  NAMES,
  ROWS,
} from './lessons.js'
import { fit, isVoice } from './mykey.js'
import { band as named } from './chords.js'
import { addressed, named as called, SONG as BIRTHDAY } from './birthday.js'
import { MODS } from './fx.js'
import { PRESETS, soundFor, sliders, isPiano } from './packs.js'

const blank = (bpm = 96, quantize = { on: true, strength: 0.75, grid: 0.5 }) => ({
  ...emptyArrangement(),
  bpm,
  quantize,
})
const list = (x) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`)

export const LINEUP = ['keys', 'drums', 'bass', 'strings', 'voices']
export class Room extends EventTarget {
  constructor() {
    super()
    this.engine = new Studio()
    this.session = new Session((a, o) => this.engine.accept(a, o))
    this.session.arr = blank()
    this.session.name = 'My loop'
    this.jam = new Jam()
    this.ears = new Listener()
    this.lesson = null
    this.seen = null
    this.fading = null
    this.next = null
    this.queue = []
    this.lineup = LINEUP
    this.sung = []
    this.left = 0
    this.dear = ''
    this.store = { get: (k, d) => d, set: () => false } // the page gives it this browser's own
    this.options = { kind: 'grows', lengths: 'fours', countIn: 1, click: 'recording', clickLoud: 50 }
    this.loops = new LoopMaker({
      session: this.session,
      engine: this.engine,
      options: this.options,
      changed: () => {
        this.clicks()
        this.emit('loops')
      },
      failed: (m) => this.emit('notice', m),
    })
    this.engine.onNote = (e) => this.heard(e)
    this.engine.onTick = (b) => this.tick(b)
    this.session.addEventListener('change', (e) => {
      if (this.lesson && this.arr.title === this.lesson.song.title) {
        this.lesson.move(this.arr.shift ?? 0)
        this.lineup = this.band.map((t) => t.id)
      }
      this.emit('song', e.detail)
    })
    this.engine.addEventListener('transport', () => this.emit('transport'))
    this.setClickLoud(50)
  }
  emit(type, detail) {
    this.dispatchEvent(Object.assign(new Event(type), { detail }))
  }
  get arr() {
    return this.session.arr
  }
  get playing() {
    return this.engine.scheduler.playing
  }
  get band() {
    return this.arr.tracks.filter((t) => !isLayer(t))
  }
  get layers() {
    return this.arr.tracks.filter(isLayer)
  }
  get instrument() {
    return this.engine.liveInstrument
  }
  async wake() {
    await this.engine.startAudio()
  }

  // Transport
  async play({ countIn = 0 } = {}) {
    await this.wake()
    this.endFade()
    this.hushLesson()
    this.ears.clear()
    this.seen = null
    this.jam.since = null
    this.jam.last = null
    this.clicks()
    this.engine.play(this.arr, { countIn: countIn * this.arr.bpb })
    this.clicks()
  }
  stop() {
    this.next = null
    this.session.bump()
    this.loops.tick(null)
    this.jam.stop()
    this.hushLesson()
    if (this.lesson?.band) this.lesson.band = false
    this.engine.stop()
    this.endFade()
    this.clicks()
    this.emit('lesson')
  }
  async toggle() {
    if (this.playing) this.stop()
    else if (this.lesson && this.arr.chart) await this.lessonBand()
    else await this.play()
  }
  fade(bars = 4) {
    if (!this.playing) throw Error('Nothing is playing.')
    const secs = (bars * this.arr.bpb * 60) / this.arr.bpm
    this.engine.fadeBand(secs)
    this.fading = this.engine.ctx.currentTime + secs
    return `Fading out over ${bars} bars`
  }
  endFade() {
    this.fading = null
    this.engine.bandUp()
  }
  clicks() {
    const s = this.engine.scheduler,
      o = this.options,
      counting = s.playing && s.schedBeat < (s.timeline[0]?.origin ?? 0)
    s.metronome =
      o.click === 'always' ||
      (o.click === 'recording' && !!this.loops.job) ||
      counting ||
      (!s.playing && this.countingIn)
  }
  setClick(v) {
    this.options.click = v
    this.clicks()
    this.emit('settings')
  }
  setClickLoud(v) {
    this.options.clickLoud = v
    this.engine.setClick(v)
  }
  setTempo(bpm) {
    bpm = Math.max(50, Math.min(200, Math.round(bpm)))
    this.session.edit([{ op: 'set_tempo', bpm }], { group: `tempo${Math.floor(Date.now() / 4000)}` })
    this.keep({ bpm })
    return `${bpm} beats a minute`
  }
  tap(now = performance.now()) {
    this.taps = (this.taps ?? []).filter((t) => now - t < 6000)
    if (this.taps.length && now - this.taps.at(-1) > 2000) this.taps = []
    this.taps.push(now)
    if (this.taps.length > 6) this.taps.shift()
    if (this.taps.length >= 3) this.setTempo((60000 * (this.taps.length - 1)) / (now - this.taps[0]))
    return this.taps.length
  }

  // Loops
  async record() {
    await this.wake()
    if (this.lesson) this.closeLesson()
    if (!this.playing && !this.loops.job) {
      this.endFade()
      this.ears.clear()
      this.seen = null
      this.countingIn = this.options.countIn > 0
      this.clicks()
    }
    this.loops.press()
    this.countingIn = false
    this.clicks()
  }
  empty() {
    this.stop()
    this.closeLesson()
    const a = this.arr
    this.session.commit(blank(a.bpm, a.quantize), { label: 'New empty loop' })
    this.ears.clear()
    this.jam = new Jam()
    this.session.id = newId('song')
    this.session.name = 'My loop'
  }
  async wholeSong(on = !this.arr.song) {
    const r = this.session.edit([{ op: 'whole_song', on }])
    if (on || this.playing) {
      this.jam.stop()
      await this.play()
    }
    return r.changes[0]
  }
  undo() {
    const { shift, bpm } = this.arr,
      before = this.band.map((t) => t.id),
      u = this.session.undo()
    if (!u) throw Error('There is nothing to undo.')
    this.keep({
      ...(this.arr.shift !== shift ? { shift: this.arr.shift ?? 0 } : {}),
      ...(this.arr.bpm !== bpm ? { bpm: this.arr.bpm } : {}),
    })
    for (const id of before) if (!this.band.some((t) => t.id === id)) this.jam.refuse(id)
    return `Undid: ${u.label}`
  }
  redo() {
    const u = this.session.redo()
    if (!u) throw Error('There is nothing to redo.')
    for (const t of this.band) this.jam.allow(t.id)
    return `Redid: ${u.label}`
  }

  // The band
  part(id, action, feel) {
    const ids = id === 'everyone' ? Object.keys(PARTS) : [id],
      r = this.session.edit([{ op: 'band', part: id, action, feel }])
    for (const p of ids) {
      if (action === 'off') this.jam.refuse(p)
      if (action === 'on') this.jam.allow(p)
    }
    return r
  }
  // What this device remembers about a song: how far its key was moved, and how fast it goes. A voice, once found, sets the key of every song they have not moved themselves.
  tuned(song) {
    const k = this.store.get('songs', {})?.[song.title] ?? {},
      v = this.voice()
    return {
      shift: Number.isInteger(k.shift) ? Math.max(-7, Math.min(7, k.shift)) : v ? fit(song, v) : 0,
      bpm: k.bpm >= 50 && k.bpm <= 200 ? Math.round(k.bpm) : song.bpm,
    }
  }
  keep(what) {
    const { arr, lesson } = this
    if (!lesson || !arr.chart || arr.title !== lesson.song.title || !Object.keys(what).length) return
    const all = this.store.get('songs', {}) ?? {}
    this.store.set('songs', { ...all, [arr.title]: { ...all[arr.title], ...what } })
  }
  // The voice that was found, a new one, or null to forget it. A new one starts every key afresh, and the song that is open moves with it. Forgetting takes the keys and speeds as well.
  voice(v) {
    if (v === undefined) {
      const k = this.store.get('voice', null)
      return isVoice(k) ? k : null
    }
    const all = Object.entries(this.store.get('songs', {}) ?? {})
      .filter(([, k]) => v && k?.bpm)
      .map(([t, { bpm }]) => [t, { bpm }])
    this.store.set('voice', v)
    this.store.set('songs', Object.fromEntries(all))
    const { arr, lesson } = this
    if (!lesson || !arr.chart || arr.title !== lesson.song.title) return v
    const to = this.tuned(lesson.song),
      by = to.shift - (arr.shift ?? 0),
      ops = [
        ...(by ? [{ op: 'transpose', by }] : []),
        ...(to.bpm !== arr.bpm ? [{ op: 'set_tempo', bpm: to.bpm }] : []),
      ]
    if (ops.length) this.session.edit(ops, { label: v ? 'Your key' : 'Its own key' })
    return v
  }
  // A song to sing: the band plays every verse. If something is already playing it fades into this one.
  // What follows it waits in the queue. Stop leaves the queue alone, so Play picks up where the row was. Choosing something else ends it.
  async sing(name, { fade = false, then = [] } = {}) {
    const found = typeof name === 'string' ? find(name) : name
    if (!found) throw Error('I do not have that one yet.')
    const song = addressed(found, this.dear)
    if (fade && this.playing) {
      this.fade(2)
      this.next = song
      this.queue = then
      this.emit('lesson')
      return `Fading into ${song.title}`
    }
    const open = this.openLesson(song)
    if (!this.sung.includes(song.title)) this.sung.push(song.title)
    this.store.set('last', song.title)
    this.queue = then
    if (this.arr.title !== song.title) this.lesson.move(this.tuned(song).shift)
    await open
    await this.lessonBand()
    return song.title
  }
  // Happy Birthday, for someone. While it is open only the words change, and the band plays straight on. The name lasts until the page closes, and nothing keeps it.
  async birthday(name) {
    const song = find(BIRTHDAY)
    this.dear = called(name)
    if (this.lesson?.song.title !== BIRTHDAY) {
      await this.sing(song)
      return this.dear
    }
    this.lesson.reword(addressed(song, this.dear))
    this.emit('lesson')
    if (!this.playing) await this.lessonBand()
    return this.dear
  }
  // Several songs, one after another. With after, the one that is playing finishes first.
  async row(names, { after = false } = {}) {
    const songs = [...new Set(names.flatMap((x) => ROWS[x] ?? [typeof x === 'string' ? find(x) : x]))]
    if (!songs.length || songs.some((x) => !x)) throw Error('I do not have that one yet.')
    if (after && this.lesson && this.playing) {
      this.queue = [...this.queue, ...songs.filter((x) => !this.queue.includes(x))]
      this.emit('lesson')
      return songs
    }
    await this.sing(songs[0], { then: songs.slice(1) })
    return songs
  }
  // The last song they sang here, on any day, and the one to open the curtain on.
  get last() {
    const t = this.store.get('last', null)
    return SONGS.find((s) => s.title === t) ?? null
  }
  opener() {
    return this.last ?? opener()
  }
  skip() {
    const [next, ...then] = this.queue
    if (!next) throw Error('That was the last one in the row.')
    return this.sing(next, { fade: true, then })
  }
  // Kai makes up a piece and plays it round and round. With change, the piece that is playing keeps its tune and its players, and only what is named is different.
  async make({ style, title, lead, backing, bpm, chords, change = false } = {}) {
    const was = this.arr.made,
      keep = change && was
    if (style && !MADE[style]) throw Error(`I can play something ${STYLES.join(', ')}.`)
    if (this.lesson) {
      this.stop()
      this.closeLesson()
    }
    const seed = keep ? was.seed : 1 + Math.floor(Math.random() * 99999),
      pickStyle = style ?? (was ? was.style : 'cozy')
    const next = plan(
      keep
        ? {
            ...was,
            bpm: style && style !== was.style ? null : was.bpm,
            ...(style && style !== was.style ? { lead: null, backing: null, title: null } : {}),
            style: pickStyle,
            ...Object.fromEntries(
              Object.entries({ title, lead, backing, bpm, chords }).filter(([, v]) => v),
            ),
          }
        : { style: pickStyle, title, lead, backing, bpm, chords, seed },
    )
    // The same piece in other hands keeps its place and whoever has joined since. A new piece starts from its top.
    const same = keep && this.playing && next.bpb === was.bpb && next.style === was.style,
      joined = same ? this.band.map((x) => x.id).filter((id) => !was.core.includes(id)) : [],
      left = same
        ? was.core.filter((id) => id !== 'made-backing' && !this.band.some((x) => x.id === id))
        : []
    await this.engine.ready(next.lead)
    if (!same && this.playing) this.stop()
    this.jam.stop()
    this.session.edit(
      [
        { op: 'make', plan: next },
        ...left.map((part) => ({ op: 'band', part, action: 'off' })),
        ...joined.map((part) => ({ op: 'band', part, action: 'on' })),
      ],
      { label: next.title },
    )
    if (!this.playing) await this.play()
    this.emit('made')
    return next
  }
  // Chords they named, or a twelve bar blues, going round with drums, bass and keys. The tune is theirs.
  async chords(asked) {
    const b = named(asked)
    if (this.lesson) {
      this.stop()
      this.closeLesson()
    }
    if (this.playing) this.stop()
    this.jam.stop()
    this.session.edit([{ op: 'vamp', band: b }], { label: b.title })
    await this.play()
    this.emit('made')
    return b
  }
  // A scene from a memory: a piece planned elsewhere. While one plays, the next version carries on in its place. Players sent out stay out, and levels stay where they were put.
  async stage(p, { out = [], levels = {}, shift = 0, hold = false } = {}) {
    if (this.lesson) {
      this.stop()
      this.closeLesson()
    }
    if (this.playing && !(this.arr.made && this.arr.bpb === p.bpb)) this.stop()
    const has = (id) => id.startsWith('made-') || id in (p.band ?? MADE[p.style].band)
    this.endFade()
    this.jam.stop()
    this.session.edit(
      [
        { op: 'make', plan: p },
        ...out.filter(has).map((part) => ({ op: 'level', part, percent: 0 })),
        ...Object.entries(levels)
          .filter(([id]) => !out.includes(id))
          .map(([part, percent]) => ({ op: 'level', part, percent })),
        ...(shift ? [{ op: 'transpose', by: shift }] : []),
      ],
      { label: p.title },
    )
    if (!this.playing && !hold) await this.play()
    this.emit('made')
    return p
  }
  // Exact and safe to repeat: the same request twice is the same as once.
  setPart(id, on) {
    const now = this.arr.tracks.some((t) => t.id === id && !t.mute)
    if (now === !!on) return false
    if (PARTS[id]) this.part(id, on ? 'on' : 'off')
    else this.session.edit([{ op: 'level', part: id, percent: on ? 100 : 0 }])
    return true
  }
  setLevel(id, percent) {
    const r = this.session.edit([{ op: 'level', part: id, percent }])
    if (PARTS[id]) {
      if (+percent > 0) this.jam.allow(id)
      else this.jam.refuse(id)
    }
    return r.changes[0]
  }
  transpose(by) {
    if (this.lesson && !this.arr.chart) {
      this.lesson.move(Math.max(-7, Math.min(7, this.lesson.shift + by)))
      this.emit('lesson')
      return by > 0 ? 'A little higher' : 'A little lower'
    }
    const to = this.session.edit([{ op: 'transpose', by }]).changes[0].replace(/^(Up|Down) to /, ''),
      way = by > 0 ? 'higher' : 'lower'
    this.keep({ shift: this.arr.shift ?? 0 })
    return `${Math.abs(by) < 2 ? `A little ${way}` : way[0].toUpperCase() + way.slice(1)}, now in ${to}`
  }
  // Which verse and which beat of it the band is on.
  place() {
    const e = this.engine.scheduler.timeline[0],
      { arr } = this
    if (!this.playing || !arr.chart || !e) return null
    const L = arr.bars * arr.bpb,
      b = this.engine.beatNow() - e.origin,
      pass = Math.max(0, Math.floor(b / L))
    return { pass, beat: b - pass * L, L }
  }
  // Lost your place: a little slower, and back to the start of the line you were on, at the next bar.
  again() {
    const l = this.lesson,
      p = this.place()
    if (!l || !p) throw Error('Nothing is playing. Pick a song and I will play you in.')
    const { arr } = this,
      lead = arr.intro * arr.bpb,
      starts = lines(l.song, p.pass).map((row) => lead + l.notes[row[0].from].start),
      from = starts.findLast((s) => s <= p.beat + 0.5) ?? 0
    const bar = Math.floor(from / arr.bpb + 1e-6) * arr.bpb,
      at = this.engine.scheduler.nextBarBeat()
    this.session.edit([{ op: 'set_tempo', bpm: Math.max(50, Math.round(arr.bpm * 0.9)) }], {
      label: 'Back to the start of the line',
      opts: { at, origin: at - p.pass * p.L - bar },
    })
    return 'Back to the start of the line, a little slower'
  }
  // To a verse, by its number, or last, next or again. It starts from the two bars that lead into it. In those two bars the band carries straight on, and only the verse changes.
  async verse(to) {
    const l = this.lesson
    if (!l) throw Error('Pick a song first, and then I can go to any verse.')
    const n = l.song.verses.length,
      all = passes(l.song),
      p = this.place(),
      at = p?.pass ?? this.left,
      waiting = p && p.beat < INTRO * l.song.bpb,
      last = Math.min(at, all - 1)
    // Again, in the lead-in, means the verse that has just gone by, unless they have only now asked for this one.
    const pass =
      to === 'last'
        ? all - 1
        : to === 'next'
          ? at + 1
          : to === 'again'
            ? waiting && this.jumped !== at
              ? Math.max(0, last - 1)
              : last
            : n === 1
              ? 0
              : +to - 1
    if (!(pass >= 0)) throw Error('Tell me which verse, like verse two.')
    if (pass >= all)
      throw Error(to === 'next' ? 'This is the last verse.' : `There are only ${n} verses.`)
    if (this.fading) {
      this.next = null
      this.endFade()
    }
    if (!p) await this.lessonBand()
    const s = this.engine.scheduler,
      e = s.timeline[0],
      here = this.place(),
      smooth = !p || waiting,
      when = smooth ? s.schedBeat : s.nextBarBeat()
    s.accept(this.arr, {
      at: when,
      origin: smooth
        ? e.origin + ((here?.pass ?? 0) - pass) * this.arr.bars * this.arr.bpb
        : when - pass * this.arr.bars * this.arr.bpb,
    })
    this.left = this.jumped = pass
    this.emit('lesson')
    return to === 'again'
      ? 'That verse again'
      : n === 1
        ? to === 'last' || pass
          ? 'The last time through'
          : 'This one has one verse, so from the top'
        : pass === n - 1
          ? 'The last verse'
          : `Verse ${pass + 1}`
  }
  // The note to come in on, played on the piano: the first of the song, or while the band plays, the first of the next line.
  async firstNote() {
    const l = this.lesson
    if (!l) throw Error('Pick a song first, and then I can give you your note.')
    await this.wake()
    if (l.demo) this.hushLesson()
    const p = this.place(),
      beat = p ? p.beat - INTRO * l.song.bpb : -1e9,
      rows = lines(l.song, (p?.pass ?? 0) % l.song.verses.length),
      row = rows.find((r) => l.notes[r[0].from].start > beat + 0.2) ?? rows[0],
      { pitch } = l.notes[row[0].from]
    const t = this.engine.ctx.currentTime + 0.05,
      node = this.engine.node('demo', 'concert_grand'),
      id = 6e6 + (this.given = (this.given ?? 0) + 1)
    node.post({
      type: 'at',
      kind: 'on',
      time: t,
      id,
      pitch,
      freq: 440 * 2 ** ((pitch - 69) / 12),
      gain: 0.9,
    })
    node.post({ type: 'at', kind: 'off', time: t + 2.4, id })
    this.noted = { pitch, until: performance.now() + 2400 }
    const sharp = /^([DEAB]|G|F#|C#) major|^([EB]|F#|C#|G#) minor/.test(
        this.arr.chart ? (this.arr.harmony.key?.name ?? '') : '',
      ),
      flat = NAMES[pitch % 12]
    return {
      pitch,
      name: flat[1] ? (sharp ? `${NAMES[(pitch + 11) % 12][0]} sharp` : `${flat[0]} flat`) : flat,
      words: row
        .slice(0, 4)
        .map((w) => w.text)
        .join(' ')
        .replace(/[",.;:!?]+$/, ''),
    }
  }
  // One for a singer who cannot decide: not the one that is open, not one they have sung since they came, and a carol only in the season for them.
  choose() {
    const others = (carolTime() ? SONGS : OTHERS).filter(
        (s) => !s.day && s.title !== this.lesson?.song.title,
      ),
      fresh = others.filter((s) => !this.sung.includes(s.title)),
      from = fresh.length ? fresh : others
    return from[Math.floor(Math.random() * from.length)]
  }
  async startJam(parts) {
    if (this.lesson) this.closeLesson()
    await this.wake()
    this.jam.start(parts)
    if (this.arr.chart) this.session.edit([{ op: 'hear', notes: [] }])
    if (!this.band.some((t) => t.id === 'drums') && this.jam.wants.includes('drums'))
      this.session.edit([{ op: 'band', part: 'drums', action: 'on' }], { label: 'Drums in' })
    if (!this.playing) await this.play()
    this.emit('jam')
    return `Drums are in at ${this.arr.bpm}`
  }
  // The band on a named song, a key, a style or chords. Null when the song is not one with known chords, so the caller can say so.
  async jamOn(ask) {
    const p = planJam(ask)
    if (!p) return null
    if (this.playing) this.stop()
    if (this.lesson) this.closeLesson()
    await this.wake()
    this.endFade()
    this.jam.stop()
    this.session.edit([{ op: 'jam_on', plan: p }], { label: p.title || `${p.feel} jam` })
    await this.play()
    this.emit('jam')
    return p
  }
  heard(e) {
    if (this.lesson && !this.lesson.band && !this.lesson.demo) {
      if (e.down) {
        const r = this.lesson.play(e.pitch)
        this.emit('lesson', r)
      }
    }
    if (e.beat !== null) {
      this.loops.note(e)
      if (INSTRUMENTS[this.instrument].role !== 'drums')
        e.down ? this.ears.down(e.id, e.pitch, e.vel, e.beat) : this.ears.up(e.id, e.beat)
    }
    this.emit('note', e)
  }
  tick(beat) {
    this.clicks()
    if (beat === null) return
    this.loops.tick(beat)
    if (this.fading && this.engine.ctx.currentTime >= this.fading) {
      const { next, queue: then } = this
      this.stop()
      if (next) {
        this.sing(next, { then }).catch((err) => this.emit('notice', err.message))
        return
      }
      return this.emit('faded')
    }
    const s = this.engine.scheduler,
      e = s.timeline.at(-1),
      { arr } = this,
      on = arr.chart && this.lesson && this.place()
    if (on) this.left = Math.min(on.pass, arr.passes - 1)
    if (
      arr.passes &&
      s.timeline[0].arr.passes &&
      beat >= s.timeline[0].origin + arr.passes * arr.bars * arr.bpb - 0.02
    ) {
      const [next, ...then] = this.lesson ? this.queue : []
      this.stop()
      if (!next) return this.emit('sung')
      this.emit('following', next)
      this.sing(next, { then }).catch((err) => this.emit('notice', err.message))
      return
    }
    if (
      arr.song &&
      s.timeline[0].arr.song &&
      beat >= s.timeline[0].origin + arr.form.length * arr.bars * arr.bpb
    ) {
      this.stop()
      return this.emit('ended')
    }
    if (arr.chart || beat < e.origin - 1 || !(this.jam.on || this.band.length)) return
    // Once per bar, early enough that the change is ready for the bar line. A late check still counts.
    const lead = Math.max(0.5, ((LOOKAHEAD + 0.1) * arr.bpm) / 60),
      bar = Math.floor((beat + lead - e.origin) / arr.bpb),
      key = `${e.origin}:${bar}`
    if (key === this.seen) return
    this.seen = key
    if (bar < 1) return
    try {
      const h = this.ears.heard({ origin: e.origin, bars: arr.bars, bpb: arr.bpb, now: beat })
      if (h.known) this.session.amend([{ op: 'hear', notes: h.notes }])
      const add = this.jam.step({
        bar: Math.floor((beat + lead) / arr.bpb),
        full: h.full || (this.layers.length > 0 && this.arr.harmony.chords.length > 0),
        have: this.band.map((t) => t.id),
      })
      if (add.length) {
        this.session.edit(
          add.map((part) => ({ op: 'band', part, action: 'on' })),
          { label: `${list(add.map((p) => PARTS[p].name))} in` },
        )
        this.emit('joined', add)
      }
    } catch (err) {
      if (!/cannot come in yet/.test(err.message)) throw err
    }
  }
  // What Kai can say about the music, straight from the notes.
  reading() {
    const { chords, key } = this.arr.harmony,
      seen = []
    for (const c of chords) if (c.name && c.root !== null && seen.at(-1) !== c.name) seen.push(c.name)
    return {
      key: key?.name ?? null,
      sure: key
        ? !(key.alternatives?.length && key.confidence !== undefined && key.confidence < 0.5)
        : false,
      chords: seen,
    }
  }

  // Sound
  async setInstrument(id) {
    if (!INSTRUMENTS[id]) throw Error(`There is no instrument called ${id}.`)
    const asked = (this.asked = {})
    if (INSTRUMENTS[id].animal) {
      await this.engine.ready(id)
      if (asked !== this.asked) return INSTRUMENTS[id].name
    } // something else was picked meanwhile
    this.engine.setLiveInstrument(id)
    this.emit('sound')
    return INSTRUMENTS[id].name
  }
  setSound(patch, ins = this.instrument) {
    this.engine.setSound(ins, patch)
    this.emit('sound')
  }
  preset(name) {
    const key = Object.keys(PRESETS).find((k) => k.toLowerCase() === name.toLowerCase())
    if (!key) throw Error(`There is no piano sound called ${name}.`)
    if (!isPiano(this.instrument)) this.engine.setLiveInstrument('concert_grand')
    this.engine.sound(this.instrument).preset = key
    this.setSound({ ...soundFor(this.instrument), ...PRESETS[key], preset: key })
    return `${key} piano`
  }
  setMod(id, on, amount) {
    const m = MODS.find(([x]) => x === id)
    if (!m) throw Error(`There is no modulator called ${id}.`)
    this.mods ??= {}
    const now = (this.mods[id] ??= { on: false, amount: m[2] })
    if (on !== undefined) now.on = !!on
    if (amount !== undefined) now.amount = Math.max(0, Math.min(100, Math.round(amount)))
    if (this.engine.ctx) this.engine.setMod(id, now.on, now.amount)
    this.emit('sound')
    return `${m[1]} ${now.on ? 'on' : 'off'}`
  }
  modState(id) {
    return this.mods?.[id] ?? { on: false, amount: MODS.find(([x]) => x === id)[2] }
  }
  applyMods() {
    for (const [id, m] of Object.entries(this.mods ?? {})) this.engine.setMod(id, m.on, m.amount)
  }

  // Lessons
  async openLesson(song) {
    if (this.playing) this.stop()
    this.left = 0
    this.jumped = null
    this.queue = []
    this.hushLesson()
    this.lesson = Object.assign(new Lesson(song), { band: false, demo: null })
    if (this.arr.title === song.title) this.lesson.move(this.arr.shift ?? 0)
    this.emit('lesson')
    await this.wake()
  }
  closeLesson() {
    if (!this.lesson) return
    this.hushLesson()
    const was = this.arr.chart
    this.lesson = null
    this.next = null
    this.queue = []
    if (was) {
      if (this.playing) this.stop()
      this.session.commit(blank(this.arr.bpm, this.arr.quantize), { label: 'Closed the lesson' })
    }
    this.emit('lesson')
  }
  // Hear the tune first, on the concert grand.
  async demo() {
    const l = this.lesson
    if (!l) return
    if (l.demo) {
      this.hushLesson()
      return this.emit('lesson')
    }
    await this.wake()
    if (this.playing) this.stop()
    const n = this.engine.node('demo', 'concert_grand'),
      sec = 60 / l.song.bpm,
      t0 = this.engine.ctx.currentTime + 0.15 - l.notes[0].start * sec
    for (const [i, x] of l.notes.entries()) {
      const id = 5e6 + i
      n.post({
        type: 'at',
        kind: 'on',
        time: t0 + x.start * sec,
        id,
        pitch: x.pitch,
        freq: 440 * 2 ** ((x.pitch - 69) / 12),
        gain: 0.6,
      })
      n.post({ type: 'at', kind: 'off', time: t0 + (x.start + x.dur * 0.95) * sec, id })
    }
    l.demo = { t0, sec, end: t0 + (l.notes.at(-1).start + l.notes.at(-1).dur) * sec }
    this.emit('lesson')
  }
  hushLesson() {
    if (this.lesson?.demo) {
      this.engine.nodes.get('demo')?.post({ type: 'panic' })
      this.lesson.demo = null
    }
  }
  async lessonBand() {
    const l = this.lesson
    if (!l) return
    const s = l.song,
      was = l.shift,
      { bpm } = this.tuned(s)
    this.stop()
    if (this.arr.title !== s.title) {
      const parts = this.lineup.length ? this.lineup : LINEUP
      this.session.commit({ ...blank(bpm, this.arr.quantize) }, { label: s.title })
      this.session.edit(
        [
          { op: 'chart', name: s.title, bpb: s.bpb, bpm, ...arranged(s) },
          ...(was ? [{ op: 'transpose', by: was }] : []),
          ...parts.map((part) => ({ op: 'band', part, action: 'on' })),
        ],
        { label: `The band plays ${s.title}` },
      )
    }
    l.band = true
    await this.play()
    this.emit('lesson')
  }
  // Where the lesson is now: note to light, for waiting, listening, or playing along.
  lessonIndex() {
    const l = this.lesson
    if (!l) return -1
    if (l.demo) {
      const t = this.engine.ctx.currentTime
      if (t > l.demo.end) {
        l.demo = null
        this.emit('lesson')
        return l.i
      }
      const b = (t - l.demo.t0) / l.demo.sec
      return l.notes.findIndex((n) => b >= n.start && b < n.start + n.dur)
    }
    if (l.band) {
      const p = this.place()
      return p ? l.at(p.beat) : -1
    }
    return l.i
  }

  // Everything needed to pick up where you left off.
  save(name) {
    if (name) this.session.name = name
    return {
      ...this.session.serialize(),
      parlor: {
        version: 1,
        instrument: this.instrument,
        sounds: structuredClone(this.engine.sounds),
        mods: structuredClone(this.mods ?? {}),
        options: { ...this.options },
      },
    }
  }
  open(data) {
    const p = data?.parlor
    if (!p || p.version !== 1 || !INSTRUMENTS[p.instrument]) throw Error('This is not a Calliope loop.')
    this.stop()
    this.closeLesson()
    this.session.load(data)
    this.jam = new Jam()
    this.ears.clear()
    for (const [id, s] of Object.entries(p.sounds ?? {}))
      if (INSTRUMENTS[id]) {
        const known = [...sliders(id).map(([k]) => k), 'hold', 'preset']
        this.engine.setSound(
          id,
          Object.fromEntries(Object.entries(s).filter(([k]) => known.includes(k))),
        )
      }
    for (const [id] of MODS) {
      const m = p.mods?.[id]
      this.setMod(id, !!m?.on, Number.isFinite(m?.amount) ? m.amount : undefined)
    }
    for (const k of ['kind', 'lengths', 'countIn', 'click', 'clickLoud'])
      if (p.options?.[k] !== undefined) this.options[k] = p.options[k]
    this.setClickLoud(this.options.clickLoud)
    this.setInstrument(p.instrument)
    this.emit('settings')
  }
}
