// The playable keys. Shows what you play, what the band plays, and lesson targets with fingers.
import { noteName } from './theory.js'
const LO = 24,
  HI = 96,
  BLACK = new Set([1, 3, 6, 8, 10])
export class Keys {
  constructor(canvas, app) {
    Object.assign(this, { canvas, app, g: canvas.getContext('2d'), held: new Map() })
    canvas.addEventListener('pointerdown', async (e) => {
      canvas.setPointerCapture(e.pointerId)
      const p = this.at(e)
      this.held.set(e.pointerId, p)
      await app.wake()
      if (this.held.get(e.pointerId) === p) this.press(e, p)
    })
    canvas.addEventListener('pointermove', (e) => {
      if (!this.held.has(e.pointerId)) return
      const p = this.at(e)
      if (p !== this.held.get(e.pointerId)) {
        app.engine.liveOff(`screen:${e.pointerId}`, e.timeStamp)
        this.held.set(e.pointerId, p)
        this.press(e, p)
      }
    })
    for (const t of ['pointerup', 'pointercancel'])
      canvas.addEventListener(t, (e) => {
        this.held.delete(e.pointerId)
        app.engine.liveOff(`screen:${e.pointerId}`, e.timeStamp)
      })
  }
  press(e, p) {
    if (p === null) return
    const r = this.canvas.getBoundingClientRect(),
      y = (e.clientY - r.top) / r.height
    this.app.engine.liveOn(
      `screen:${e.pointerId}`,
      p,
      Math.round(50 + 60 * Math.min(1, Math.max(0, y))),
      e.timeStamp,
    )
  }
  rects() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight,
      whites = []
    for (let p = LO; p <= HI; p++) if (!BLACK.has(p % 12)) whites.push(p)
    const kw = w / whites.length,
      out = whites.map((p, i) => ({ p, x: i * kw, y: 0, w: kw, h, black: false }))
    for (let p = LO; p <= HI; p++)
      if (BLACK.has(p % 12)) {
        const i = whites.indexOf(p - 1)
        out.push({ p, x: (i + 1) * kw - kw * 0.3, y: 0, w: kw * 0.6, h: h * 0.62, black: true })
      }
    return out
  }
  at(e) {
    const r = this.canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top
    const hit = this.rects().filter((k) => x >= k.x && x < k.x + k.w && y >= 0 && y < k.h)
    return (hit.find((k) => k.black) ?? hit[0])?.p ?? null
  }
  draw(lit, targets, octave, flats) {
    const c = this.canvas,
      d = devicePixelRatio || 1,
      w = c.clientWidth,
      h = c.clientHeight,
      g = this.g
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
      c.width = Math.round(w * d)
      c.height = Math.round(h * d)
    }
    g.setTransform(d, 0, 0, d, 0, 0)
    g.clearRect(0, 0, w, h)
    for (const k of this.rects()) {
      const on = lit.get(k.p),
        t = targets.get(k.p)
      g.fillStyle = on ?? (k.black ? '#1a232d' : '#e9ede6')
      g.beginPath()
      g.roundRect(k.x + 0.5, 0, k.w - 1, k.h - 1, [0, 0, 4, 4])
      g.fill()
      if (t) {
        g.strokeStyle = t.color
        g.lineWidth = 3
        g.stroke()
        const cy = k.h - 17
        g.fillStyle = t.color
        g.beginPath()
        g.arc(k.x + k.w / 2, cy, Math.min(11, k.w * 0.48), 0, 7)
        g.fill()
        g.fillStyle = '#0f1720'
        g.font = '700 14px "Avenir Next", system-ui'
        g.textAlign = 'center'
        g.fillText(t.finger || noteName(k.p, flats).replace(/-?\d+$/, ''), k.x + k.w / 2, cy + 5)
        g.textAlign = 'left'
      } else if (!k.black && k.p % 12 === 0) {
        g.fillStyle = on ? '#18222d' : '#7a8791'
        g.font = '11px "Avenir Next", system-ui'
        g.textAlign = 'center'
        g.fillText(noteName(k.p), k.x + k.w / 2, h - 7)
        g.textAlign = 'left'
      }
      if (k.p === octave || k.p === octave + 12) {
        g.fillStyle = '#f2b84b'
        g.fillRect(k.x + 2, k.black ? 0 : 0, k.w - 4, 3)
      }
    }
  }
}
