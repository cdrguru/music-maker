// The live sound, drawn. Deep is a tube of recent moments: thin when quiet, thick when loud. Flat is the wave itself.
import { fit } from './orb.js'
const RINGS = 52,
  SPOKES = 22
export class Scope {
  constructor(canvas) {
    this.canvas = canvas
    this.mode = 'deep'
    this.rings = Array.from({ length: RINGS }, () => ({ level: 0, wave: new Float32Array(SPOKES) }))
    this.buf = new Float32Array(2048)
    this.t = 0
  }
  draw(meter) {
    const [g, w, h] = fit(this.canvas),
      b = this.buf
    if (meter) meter.getFloatTimeDomainData(b)
    else b.fill(0)
    let sum = 0
    for (const v of b) sum += v * v
    const level = Math.min(1, Math.sqrt(sum / b.length) * 7)
    if (this.mode === 'flat') {
      let at = 0
      for (let i = 1; i < 1024; i++)
        if (b[i - 1] <= 0 && b[i] > 0) {
          at = i
          break
        }
      g.strokeStyle = `hsl(${105 - level * 55} 85% 58%)`
      g.lineWidth = 1.8
      g.beginPath()
      for (let x = 0; x <= w; x += 1.5) {
        const y = h / 2 - Math.max(-1, Math.min(1, b[at + Math.floor((x / w) * 1000)] * 2.6)) * h * 0.44
        x ? g.lineTo(x, y) : g.moveTo(x, y)
      }
      return g.stroke()
    }
    const r = this.rings.shift()
    r.level = level
    for (let i = 0; i < SPOKES; i++) r.wave[i] = b[i * 44]
    this.rings.push(r)
    this.t += 0.008
    const tilt = 0.17 + Math.sin(this.t) * 0.05,
      span = w * 0.7
    for (let i = 0; i < RINGS; i++) {
      const { level: l, wave } = this.rings[i],
        z = i / (RINGS - 1),
        x = w / 2 + (z - 0.5) * span,
        y = h / 2 + (z - 0.5) * span * tilt,
        R = (4 + l * h * 0.33) * (0.8 + z * 0.3)
      g.strokeStyle = `hsla(${112 - l * 66}, 88%, ${50 + l * 12}%, ${0.35 + z * 0.55})`
      g.lineWidth = 1.1
      g.beginPath()
      for (let s = 0; s <= SPOKES; s++) {
        const th = (s / SPOKES) * Math.PI * 2 + i * 0.05,
          q = Math.min(h * 0.43, R + Math.max(-0.5, Math.min(0.5, wave[s % SPOKES])) * h * 0.4),
          px = x + Math.cos(th) * q * 0.36,
          py = y + Math.sin(th) * q
        s ? g.lineTo(px, py) : g.moveTo(px, py)
      }
      g.closePath()
      g.stroke()
    }
  }
}
