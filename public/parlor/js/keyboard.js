// The keys on screen: play them with a mouse or finger, see what everyone is playing, and follow the lit key in a lesson.
import { fit } from './orb.js'
import { noteName } from '../../js/theory.js'
const BLACK = new Set([1, 3, 6, 8, 10])
export const ROW = {
  KeyA: 0,
  KeyW: 1,
  KeyS: 2,
  KeyE: 3,
  KeyD: 4,
  KeyF: 5,
  KeyT: 6,
  KeyG: 7,
  KeyY: 8,
  KeyH: 9,
  KeyU: 10,
  KeyJ: 11,
  KeyK: 12,
  KeyO: 13,
  KeyL: 14,
  KeyP: 15,
  Semicolon: 16,
  Quote: 17,
}
const CAP = Object.fromEntries(
  Object.entries(ROW).map(([k, v]) => [v, { Semicolon: ';', Quote: "'" }[k] ?? k.slice(3)]),
)
export class Keyboard {
  constructor(canvas, { down, up }) {
    Object.assign(this, {
      canvas,
      held: new Map(),
      lo: 48,
      hi: 84,
      letters: true,
      whole: false,
      base: 60,
    })
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      canvas.setPointerCapture(e.pointerId)
      this.go(e, down, up)
    })
    canvas.addEventListener('pointermove', (e) => {
      if (this.held.has(e.pointerId)) this.go(e, down, up)
    })
    for (const t of ['pointerup', 'pointercancel'])
      canvas.addEventListener(t, (e) => {
        if (this.held.delete(e.pointerId)) up(`screen:${e.pointerId}`, e.timeStamp)
      })
  }
  go(e, down, up) {
    const p = this.at(e)
    if (p === this.held.get(e.pointerId)) return
    if (this.held.has(e.pointerId)) up(`screen:${e.pointerId}`, e.timeStamp)
    this.held.set(e.pointerId, p)
    if (p !== null) {
      const r = this.canvas.getBoundingClientRect()
      down(
        `screen:${e.pointerId}`,
        p,
        Math.round(56 + 56 * Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))),
        e.timeStamp,
      )
    }
  }
  // The whole piano for a real keyboard, or three octaves for computer keys. The letters play in both, so both show them.
  shape(computer, octave) {
    this.letters = true
    this.whole = !computer
    this.base = 60 + octave * 12
    ;[this.lo, this.hi] = computer
      ? [Math.max(21, Math.min(72, this.base - 12)), Math.min(108, Math.max(57, this.base + 24))]
      : [21, 108]
    this.keys = null
  }
  // Exactly these keys, for fingers.
  span(lo, hi) {
    this.letters = matchMedia('(hover: hover) and (pointer: fine)').matches
    this.whole = false
    this.base = 60
    this.lo = lo
    this.hi = hi
    this.keys = null
  }
  rects() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (this.keys?.w === w && this.keys.h === h) return this.keys
    const whites = [],
      out = []
    for (let p = this.lo; p <= this.hi; p++) if (!BLACK.has(p % 12)) whites.push(p)
    const kw = w / whites.length
    whites.forEach((p, i) => out.push({ p, x: i * kw, w: kw, h, black: false }))
    for (let p = this.lo; p <= this.hi; p++)
      if (BLACK.has(p % 12)) {
        const i = whites.indexOf(p - 1)
        if (i >= 0 && i < whites.length - 1)
          out.push({ p, x: (i + 1) * kw - kw * 0.3, w: kw * 0.6, h: h * 0.62, black: true })
      }
    return (this.keys = Object.assign(out, { w, h }))
  }
  at(e) {
    const r = this.canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top,
      hit = this.rects().filter((k) => x >= k.x && x < k.x + k.w && y >= 0 && y < k.h)
    return (hit.find((k) => k.black) ?? hit[0])?.p ?? null
  }
  draw(lit, target, pulse, glow) {
    const [g, , h] = fit(this.canvas)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const k of this.rects()) {
      const on = lit.get(k.p),
        goal = k.p === target,
        letter = this.letters ? CAP[k.p - this.base] : null,
        c = k.x + k.w / 2,
        name = !letter || this.whole,
        lift = letter ? 21 : 0
      g.fillStyle =
        on ??
        (goal
          ? k.black
            ? '#c8742a'
            : '#ffc46b'
          : glow?.has(k.p)
            ? k.black
              ? '#a8712c'
              : '#ffd996'
            : k.black
              ? '#211b19'
              : '#efe7da')
      g.beginPath()
      g.roundRect(k.x + 0.6, 0, k.w - 1.2, k.h - (k.black ? 0 : 1), [0, 0, 3, 3])
      g.fill()
      if (goal) {
        g.strokeStyle = `rgba(255,120,60,${0.45 + 0.55 * pulse})`
        g.lineWidth = 3
        g.stroke()
      }
      if (letter) {
        g.font = `700 ${Math.min(k.black ? 12 : 15, k.w * 0.8)}px "DM Sans", sans-serif`
        g.fillStyle = on && !k.black ? '#1b1716' : goal ? '#2a1408' : k.black ? '#d9cdbf' : '#4a403a'
        g.fillText(letter, c, k.black ? k.h - 13 : h - 17)
      }
      if (goal && !k.black && name) {
        g.font = '600 13px "DM Sans", sans-serif'
        g.fillStyle = '#2a1408'
        g.fillText(noteName(k.p).replace(/-?\d+$/, ''), c, h - 15 - lift)
      } else if (name && !k.black && k.p % 12 === 0 && k.w > 13) {
        g.font = '600 11px "DM Sans", sans-serif'
        g.fillStyle = '#7d7067'
        g.fillText(noteName(k.p), c, h - 12 - lift - (letter ? 3 : 0))
      }
    }
  }
}
