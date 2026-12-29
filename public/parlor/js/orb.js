// Kai's body: a spiral of dots, each linked to the next. The turn between dots drifts, so the pattern keeps changing.
// Resting and listening, it is a still sunflower. Thinking or talking, the dots pull into arms joined by light.
const GOLD = Math.PI * (3 - Math.sqrt(5)),
  TAU = Math.PI * 2,
  N = 460
const MOOD = { rest: [0.1, 0.6], listen: [0.2, 0.66], think: [0.8, 0.9], speak: [1, 1] }

export function fit(canvas) {
  const d = Math.min(2, devicePixelRatio || 1),
    w = canvas.clientWidth,
    h = canvas.clientHeight
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d)
    canvas.height = Math.round(h * d)
  }
  const g = canvas.getContext('2d')
  g.setTransform(d, 0, 0, d, 0, 0)
  g.clearRect(0, 0, w, h)
  return [g, w, h]
}
export class Orb {
  constructor(canvas) {
    Object.assign(this, {
      canvas,
      e: 0.1,
      size: 0.55,
      phase: 0,
      spin: 0,
      hit: 0,
      loud: 0,
      last: 0,
      mood: 'rest',
      calm: matchMedia('(prefers-reduced-motion: reduce)'),
    })
  }
  // A key press sends a small ripple outward.
  pluck(vel) {
    this.hit = Math.min(1, this.hit + vel / 160)
    this.wave = 0
  }
  draw(now, level) {
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016)
    this.last = now
    const [g, w, h] = fit(this.canvas),
      slow = this.calm.matches ? 0.12 : 1,
      [e, s] = MOOD[this.mood],
      k = 1 - Math.exp(-dt * 3)
    this.loud += (Math.min(1, level * 5) - this.loud) * (1 - Math.exp(-dt * 9))
    this.hit *= Math.exp(-dt * 3.2)
    this.wave = (this.wave ?? 2) + dt * 1.5
    this.e += (Math.min(1, e + this.loud * 0.55 * slow) - this.e) * k
    this.size += (s + this.loud * 0.12 * slow - this.size) * k
    this.phase += dt * slow * (0.05 + this.e * 0.16)
    this.spin += dt * slow * (0.03 + this.e * 0.1)
    const R = Math.min(w, h) * 0.47 * this.size,
      cx = w / 2,
      cy = h / 2,
      E = this.e
    // The arms: a turn close to a simple fraction of the circle, moving slowly past it.
    const arms = TAU * (0.4 + 0.0135 * Math.sin(this.phase) + 0.004 * Math.sin(this.phase * 2.3)),
      pull = Math.min(1, Math.max(0, (E - 0.12) / 0.35)),
      turn = GOLD + (arms - GOLD) * pull * pull * (3 - 2 * pull)
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, R * (0.55 + E * 0.35))
    const a = 0.16 + E * 0.62 + this.hit * 0.15
    glow.addColorStop(0, `rgba(255,190,128,${Math.min(0.95, a)})`)
    glow.addColorStop(0.35, `rgba(226,120,62,${a * 0.62})`)
    glow.addColorStop(0.7, `rgba(150,62,32,${a * 0.2})`)
    glow.addColorStop(1, 'rgba(120,40,20,0)')
    g.fillStyle = glow
    g.fillRect(0, 0, w, h)
    const X = new Float32Array(N),
      Y = new Float32Array(N),
      P = new Float32Array(N)
    for (let i = 0; i < N; i++) {
      const u = Math.sqrt((i + 0.6) / N),
        th = i * turn + this.spin,
        near = Math.exp(-(((u - this.wave) * 7) ** 2)) * this.hit,
        r = R * u * (1 + near * 0.12)
      X[i] = cx + Math.cos(th) * r
      Y[i] = cy + Math.sin(th) * r
      P[i] = near
    }
    g.lineWidth = 0.7
    g.strokeStyle = `rgba(255,236,214,${0.05 + E * 0.24})`
    g.beginPath()
    g.moveTo(X[0], Y[0])
    for (let i = 1; i < N; i++) g.lineTo(X[i], Y[i])
    if (E > 0.16) g.stroke()
    if (E > 0.3) {
      g.lineWidth = 1.1
      g.strokeStyle = `rgba(255,250,240,${(E - 0.3) * 0.6})`
      g.beginPath()
      for (let i = N - 130; i < N - 5; i++) {
        g.moveTo(X[i], Y[i])
        g.lineTo(X[i + 5], Y[i + 5])
      }
      g.stroke()
    }
    for (let i = 0; i < N; i++) {
      const u = i / N,
        warm = Math.max(0, 1 - u * 1.7),
        size = (0.9 + u * 1.35 + (u > 0.8 ? E * 0.8 : 0) + P[i] * 1.8) * (R / 190 + 0.28)
      g.fillStyle = `rgba(${Math.round(222 + 33 * warm)},${Math.round(214 - 24 * warm)},${Math.round(204 - 84 * warm)},${Math.min(1, 0.4 + E * 0.5 + P[i])})`
      g.beginPath()
      g.arc(X[i], Y[i], size, 0, TAU)
      g.fill()
    }
  }
}
