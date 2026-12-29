// The piano roll: chord ribbon, notes for every part, a drum lane, and note editing on the chosen track.
import { colorOf, audible } from './session.js'
import { quantized } from './capture.js'
import { noteName } from './theory.js'
import { DRUM_NAME, INSTRUMENTS } from './catalog.js'
const RIBBON = 48

export class Roll {
  constructor(canvas, app) {
    Object.assign(this, {
      canvas,
      app,
      g: canvas.getContext('2d'),
      follow: true,
      sel: null,
      picked: new Set(),
      drag: null,
      scroll: 0,
    })
    canvas.addEventListener('pointerdown', (e) => this.down(e))
    canvas.addEventListener('pointermove', (e) => this.move(e))
    canvas.addEventListener('pointerup', (e) => this.up(e))
    canvas.addEventListener('dblclick', (e) => this.add(e))
    canvas.addEventListener('keydown', (e) => this.key(e))
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.follow) return
        this.scroll = Math.max(0, this.scroll + (e.deltaX || e.deltaY) / this.ppb)
        e.preventDefault()
      },
      { passive: false },
    )
  }
  layout() {
    const { arr } = this.app.session,
      c = this.canvas,
      d = devicePixelRatio || 1,
      w = c.clientWidth,
      h = c.clientHeight
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
      c.width = Math.round(w * d)
      c.height = Math.round(h * d)
    }
    this.g.setTransform(d, 0, 0, d, 0, 0)
    const L = arr.bars * arr.bpb,
      drums = arr.tracks.filter((t) => t.role === 'drums')
    const rows = [...new Set(drums.flatMap((t) => t.notes.map((n) => n.pitch)))].sort((a, b) => b - a)
    const pitches = [
        ...(arr.take?.notes ?? []),
        ...arr.tracks.filter((t) => t.role !== 'drums').flatMap((t) => t.notes),
      ].map((n) => n.pitch),
      cap = this.app.engine.capture?.notes ?? []
    for (const n of cap) pitches.push(n.pitch)
    this.lo = Math.min(48, ...pitches) - 3
    this.hi = Math.max(76, ...pitches) + 3
    this.rowH = rows.length ? Math.min(14, (h * 0.24) / rows.length) : 0
    const floor = h - 36
    Object.assign(this, { w, h, L, rows, drumTop: floor - rows.length * this.rowH, left: 40 })
    this.noteH = (this.drumTop - RIBBON - 8) / (this.hi - this.lo + 1)
    this.ppb = (w - this.left) / Math.min(L, Math.max(arr.bpb * 4, 8))
  }
  y(p) {
    return RIBBON + 4 + (this.hi - p) * this.noteH
  }
  draw(pos, live) {
    this.layout()
    const { g, w, h, L, left, ppb } = this,
      { arr } = this.app.session,
      flats = arr.harmony.key?.flats ?? true,
      lesson = this.app.controller.lesson
    const at = pos?.inLoop ?? 0
    if (this.follow && pos)
      this.scroll =
        pos.recording || lesson
          ? Math.max(0, Math.min(at - 2, L - (w - left) / ppb))
          : at - ((w - left) / ppb) * 0.28
    else if (!this.follow) this.scroll = Math.min(this.scroll, Math.max(0, L - 4))
    else this.scroll = 0
    const s = this.scroll,
      x = (b) => left + (b - s) * ppb,
      b0 = s,
      b1 = s + (w - left) / ppb
    const wrap = this.follow && pos && !pos.recording && !lesson,
      k0 = wrap ? Math.floor(b0 / L) - (pos.pass > 0 ? 0 : -Math.min(0, Math.floor(b0 / L)) - 0) : 0
    const kA = wrap ? Math.max(pos.pass > 0 ? -1 : 0, Math.floor(b0 / L)) : 0,
      kB = wrap ? Math.floor(b1 / L) : 0
    void k0
    g.fillStyle = '#18222d'
    g.fillRect(0, 0, w, h)
    for (let p = this.lo; p <= this.hi; p++) {
      if ([1, 3, 6, 8, 10].includes(((p % 12) + 12) % 12)) {
        g.fillStyle = '#141d27'
        g.fillRect(left, this.y(p), w, this.noteH)
      }
    }
    this.rows.forEach((p, i) => {
      g.fillStyle = i % 2 ? '#1d2833' : '#212d39'
      g.fillRect(left, this.drumTop + i * this.rowH, w, this.rowH)
    })
    for (let b = Math.ceil(Math.max(b0, wrap ? kA * L : 0)); b <= b1; b++) {
      const bar = ((b % arr.bpb) + arr.bpb) % arr.bpb === 0
      if (!wrap && b > L) break
      g.fillStyle = b % L === 0 ? '#6b7f91' : bar ? '#46586a' : '#293644'
      g.fillRect(Math.round(x(b)), bar ? 0 : RIBBON, 1, h - 36)
      if (bar) {
        g.fillStyle = '#a9b8c4'
        g.font = '12px "Avenir Next", system-ui'
        g.fillText(((((b / arr.bpb) % arr.bars) + arr.bars) % arr.bars) + 1, x(b) + 4, h - 41)
      }
    }
    if (lesson) {
      g.fillStyle = '#f2b84b1c'
      g.fillRect(x(lesson.from), RIBBON, lesson.len * ppb, h - RIBBON - 36)
    }
    const on = audible(arr),
      hot = new Set(live.map((v) => v.noteId))
    const lists = [
      ...arr.tracks.map((t) => ({
        id: t.id,
        t,
        notes: t.notes,
        c: colorOf(t),
        heard: on.tracks.includes(t),
      })),
    ]
    if (arr.take && !pos?.recording)
      lists.push({ id: 'take', notes: quantized(arr.take, arr.quantize), c: '#f2b84b', heard: on.take })
    this.hits = []
    for (let k = kA; k <= kB; k++) {
      const off = k * L
      for (const c of arr.harmony.chords) {
        // chord ribbon: each block is as wide as the chord is long
        const X = Math.max(left, x(c.start + off)),
          Z = x(c.start + c.dur + off)
        if (Z < left || X > w || pos?.recording) continue
        const now = pos && !pos.countIn && at >= c.start && at < c.start + c.dur && k === 0
        g.fillStyle = now ? '#f2b84b' : '#2b3947'
        g.fillRect(X + 1, 4, Z - X - 2, RIBBON - 10)
        g.save()
        g.beginPath()
        g.rect(X, 0, Z - X - 4, RIBBON)
        g.clip()
        g.fillStyle = now ? '#20160a' : '#f1f4ee'
        g.font = '600 23px "Avenir Next Condensed", "Avenir Next", system-ui'
        g.fillText(c.name, X + 9, 31)
        const nx = X + 9 + g.measureText(c.name).width + 8
        if (c.confidence < 0.7 && !c.corrected && c.alternatives[0]) {
          g.font = '12px "Avenir Next", system-ui'
          g.fillStyle = now ? '#4a3510' : '#a9b8c4'
          g.fillText(`or ${c.alternatives[0]}`, nx, 30)
        }
        g.restore()
        this.hits.push({ chord: arr.harmony.chords.indexOf(c), x: X, y: 0, w: Z - X, h: RIBBON })
      }
      for (const l of lists)
        for (const n of l.notes) {
          const moved = this.drag?.moved && this.picked.has(n.id) && l.id === this.sel
          const st = n.start + (moved ? this.drag.db : 0),
            p = n.pitch + (moved ? this.drag.dp : 0)
          const X = x(st + off),
            W = Math.max(3, n.dur * ppb - 1.5)
          if (X + W < left || X > w) continue
          const drum = l.t?.role === 'drums',
            Y = drum ? this.drumTop + this.rows.indexOf(p) * this.rowH + 1 : this.y(p) + 0.5,
            H = Math.max(3, (drum ? this.rowH : this.noteH) - 2)
          const inLesson = lesson && l.id === lesson.track.id && lesson.notes.some((m) => m.id === n.id),
            lit = hot.has(n.id) && (k === 0 || lesson)
          g.globalAlpha = lesson
            ? inLesson
              ? 1
              : 0.14
            : !l.heard
              ? 0.2
              : this.sel && l.id !== this.sel
                ? 0.38
                : 0.45 + (n.vel / 127) * 0.5
          if (l.id === 'take' && n.sus > n.dur + 0.05) {
            g.fillStyle = '#f2b84b38'
            g.fillRect(Math.max(left, X), Y + H * 0.3, n.sus * ppb - 2, H * 0.4)
          }
          g.fillStyle = lit ? '#ffffff' : l.c
          const x0 = Math.max(left, X)
          g.beginPath()
          g.roundRect(x0, Y, drum ? Math.max(5, Math.min(W, 9)) : W - (x0 - X), H, Math.min(3, H / 2))
          g.fill()
          if (this.picked.has(n.id) && l.id === this.sel) {
            g.strokeStyle = '#fff'
            g.lineWidth = 1.5
            g.stroke()
          }
          g.globalAlpha = 1
          if (l.t)
            this.hits.push({
              track: l.id,
              note: n,
              x: X - 2,
              y: Y - 1,
              w: (drum ? 11 : W) + 4,
              h: H + 2,
            })
        }
    }
    const cap = this.app.engine.capture
    if (cap)
      for (const n of cap.notes) {
        const d = cap.held.has(`${n.key}`) || !n.dur ? Math.max(0.05, at - n.start) : n.dur
        g.fillStyle = '#f2b84b'
        g.fillRect(
          Math.max(left, x(n.start)),
          this.y(n.pitch),
          Math.max(3, d * ppb),
          Math.max(3, this.noteH - 1),
        )
      }
    if (pos) {
      const X = x(pos.countIn ? 0 : at)
      g.fillStyle = pos.recording ? '#ff6b5e' : '#ffffff'
      g.fillRect(X - 1, 0, 2, h - 36)
    }
    if (pos?.countIn || (pos?.count && lesson)) {
      g.fillStyle = '#ffffff'
      g.font = '600 120px "Avenir Next Condensed", system-ui'
      g.textAlign = 'center'
      g.fillText(pos.countIn ? arr.bpb - ((pos.countIn - 1) % arr.bpb) : pos.count, w / 2, h / 2 + 30)
      g.textAlign = 'left'
    }
    g.fillStyle = '#18222d'
    g.fillRect(0, 0, left, h)
    g.fillStyle = '#a9b8c4'
    g.font = '12px "Avenir Next", system-ui'
    for (let p = this.lo; p <= this.hi; p++)
      if (((p % 12) + 12) % 12 === 0) g.fillText(noteName(p, flats), 12, this.y(p) + this.noteH / 2 + 4)
    if (this.rows.length) {
      g.save()
      g.font = '10px "Avenir Next", system-ui'
      this.rows.forEach((p, i) =>
        g.fillText(
          (DRUM_NAME[p] ?? '').replace('closed hat', 'hat').slice(0, 8),
          2,
          this.drumTop + (i + 0.5) * this.rowH + 3,
        ),
      )
      g.restore()
    }
  }
  hit(e) {
    const r = this.canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top
    return {
      x,
      y,
      h: [...(this.hits ?? [])]
        .reverse()
        .find(
          (q) =>
            x >= q.x &&
            x <= q.x + q.w &&
            y >= q.y &&
            y <= q.y + q.h &&
            (q.track === undefined || !this.sel || q.track === this.sel),
        ),
    }
  }
  down(e) {
    const { x, y, h } = this.hit(e)
    this.canvas.focus()
    if (h?.chord !== undefined) return this.app.chordClicked(h.chord)
    if (!h) {
      this.picked.clear()
      return
    }
    if (this.follow) this.app.setFollow(false)
    this.app.select(h.track)
    if (!this.picked.has(h.note.id)) {
      if (!e.shiftKey) this.picked.clear()
      this.picked.add(h.note.id)
    }
    this.drag = { x, y, db: 0, dp: 0, moved: false }
    this.canvas.setPointerCapture(e.pointerId)
  }
  move(e) {
    if (!this.drag) return
    const { x, y } = this.hit(e),
      fine = e.altKey ? 0.01 : 0.25,
      drum = this.app.session.arr.tracks.find((t) => t.id === this.sel)?.role === 'drums'
    this.drag.db = Math.round((x - this.drag.x) / this.ppb / fine) * fine
    this.drag.dp = drum ? 0 : Math.round((this.drag.y - y) / this.noteH)
    this.drag.moved = this.drag.db !== 0 || this.drag.dp !== 0
  }
  up() {
    const d = this.drag
    this.drag = null
    if (d?.moved)
      this.app.direct([
        {
          op: 'edit_notes',
          track: this.sel,
          action: 'move',
          note_ids: [...this.picked],
          beats: d.db,
          semitones: d.dp,
        },
      ])
  }
  add(e) {
    const t = this.app.session.arr.tracks.find((q) => q.id === this.sel)
    if (!t) return
    const { x, y, h } = this.hit(e)
    if (h || y < RIBBON) return
    const start = Math.floor((this.scroll + (x - this.left) / this.ppb) * 4) / 4,
      L = this.L,
      drum = t.role === 'drums'
    const pitch = drum
      ? this.rows[Math.floor((y - this.drumTop) / this.rowH)]
      : this.hi - Math.floor((y - RIBBON - 4) / this.noteH)
    if (pitch === undefined) return
    const [a, z] = INSTRUMENTS[t.instrument].range
    if (pitch < a || pitch > z)
      return this.app.toast(`${INSTRUMENTS[t.instrument].name} cannot reach ${noteName(pitch)}.`)
    this.app.direct([
      {
        op: 'edit_notes',
        track: t.id,
        action: 'add',
        notes: [{ start: ((start % L) + L) % L, dur: drum ? 0.2 : 0.9, pitch, vel: 78 }],
      },
    ])
  }
  key(e) {
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.picked.size) {
      this.app.direct([
        { op: 'edit_notes', track: this.sel, action: 'delete', note_ids: [...this.picked] },
      ])
      this.picked.clear()
      e.preventDefault()
    }
  }
}
