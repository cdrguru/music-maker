// The stage behind a scene, painted from shapes and light. It breathes with the beat, never flashes, and holds still when less motion is asked for.
const TAU = Math.PI * 2,
  hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)),
  rgba = (c, a) => {
    const [r, g, b] = hex(c)
    return `rgba(${r},${g},${b},${a})`
  }
const seeded = (n) => {
  let a = n >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const DOTS = (() => {
  const r = seeded(11)
  return Array.from({ length: 220 }, () => [r(), r(), r(), r()])
})()
const glow = (g, x, y, r, c, a) => {
  if (r <= 0) return
  const q = g.createRadialGradient(x, y, 0, x, y, r)
  q.addColorStop(0, rgba(c, a))
  q.addColorStop(0.4, rgba(c, a * 0.38))
  q.addColorStop(1, rgba(c, 0))
  g.fillStyle = q
  g.fillRect(x - r, y - r, r * 2, r * 2)
}
const lit = (g, f) => {
  g.save()
  g.globalCompositeOperation = 'lighter'
  f()
  g.restore()
}

// Every painter gets the canvas, its size, the time in seconds, how strongly the beat is felt now, and the look.
const PAINT = {
  haze: (g, w, h, t, k, L) =>
    lit(g, () => {
      for (let i = 0; i < 7; i++) {
        const [a, b, c] = DOTS[i],
          x = w * (((a + t * 0.008 * (c + 0.4)) % 1.4) - 0.2),
          y = h * (0.25 + b * 0.55)
        glow(g, x, y, Math.max(w, h) * (0.2 + c * 0.2), L.lights[i % 3], 0.1 + L.haze * 0.1 + k * 0.02)
      }
    }),
  beams: (g, w, h, t, k, L) =>
    lit(g, () => {
      const n = w < 700 ? 5 : 8
      for (let i = 0; i < n; i++) {
        const x = w * ((i + 0.5) / n),
          a = Math.sin(t * (0.22 + (i % 3) * 0.05) + i * 1.7) * 0.42,
          len = h * 0.95,
          half = w * 0.05 + 26,
          q = g.createLinearGradient(x, 0, x + Math.sin(a) * len, len)
        q.addColorStop(0, rgba(L.lights[i % 3], 0.34 + L.energy * 0.14 + k * 0.1))
        q.addColorStop(1, rgba(L.lights[i % 3], 0))
        g.fillStyle = q
        g.beginPath()
        g.moveTo(x - 4, 0)
        g.lineTo(x + 4, 0)
        g.lineTo(x + Math.sin(a) * len + half, len)
        g.lineTo(x + Math.sin(a) * len - half, len)
        g.fill()
        glow(g, x, 6, 38, L.lights[i % 3], 0.6)
      }
    }),
  spots: (g, w, h, t, k, L) =>
    lit(g, () => {
      for (const [i, x0] of [
        [0, 0.12],
        [1, 0.88],
        [2, 0.5],
      ]) {
        const x = w * x0,
          to = w * (0.5 + Math.sin(t * 0.2 + i * 2) * 0.12),
          y = h * 0.62,
          half = w * 0.16,
          q = g.createLinearGradient(x, 0, to, y)
        q.addColorStop(0, rgba(L.lights[i], 0.34 + k * 0.05))
        q.addColorStop(1, rgba(L.lights[i], 0.03))
        g.fillStyle = q
        g.beginPath()
        g.moveTo(x - 5, 0)
        g.lineTo(x + 5, 0)
        g.lineTo(to + half, y)
        g.lineTo(to - half, y)
        g.fill()
      }
      glow(g, w / 2, h * 0.5, w * 0.36, L.lights[0], 0.2 + k * 0.05)
    }),
  crowd: (g, w, h, t, k, L) => {
    for (let row = 0; row < 3; row++) {
      const base = h * (0.8 + row * 0.08),
        s = (w < 700 ? 24 : 38) * (0.8 + row * 0.3),
        n = Math.ceil(w / (s * 1.5)) + 2
      g.fillStyle = `rgba(${6 + (2 - row) * 9},${3 + (2 - row) * 5},${12 + (2 - row) * 11},0.94)`
      for (let i = 0; i < n; i++) {
        const [a, b, c] = DOTS[(i * 7 + row * 41) % 220],
          x = (i - 0.5 + a * 0.5) * s * 1.5,
          y = base + b * s * 0.5 - k * s * 0.24 * L.energy * (c > 0.35 ? 1 : 0.35)
        g.beginPath()
        g.arc(x, y, s * 0.36, 0, TAU)
        g.fill()
        g.beginPath()
        g.ellipse(x, y + s * 1.15, s * 0.68, s * 0.85, 0, 0, TAU)
        g.fill()
        if (c > 0.6) {
          g.lineWidth = s * 0.2
          g.lineCap = 'round'
          g.strokeStyle = g.fillStyle
          const lean = Math.sin(t * 1.1 + i) * s * 0.14
          g.beginPath()
          g.moveTo(x + s * 0.45, y + s * 0.6)
          g.lineTo(x + s * 0.55 + lean, y - s * (0.7 + b * 0.5) - k * s * 0.2)
          g.stroke()
        }
      }
      g.fillRect(0, base + s * 1.1, w, h)
    }
  },
  bulbs: (g, w, h, t, k, L) => {
    const y = h * 0.13,
      n = Math.floor(w / 34)
    for (let i = 0; i <= n; i++) {
      const x = (i / n) * w,
        on = 0.55 + 0.45 * Math.sin(t * 1.6 - i * 0.7),
        yy = y + Math.sin((i / n) * Math.PI) * h * 0.02
      lit(g, () => glow(g, x, yy, 17, L.lights[0], 0.35 + on * 0.4))
      g.fillStyle = rgba(L.lights[2], 0.7 + on * 0.3)
      g.beginPath()
      g.arc(x, yy, 2.8, 0, TAU)
      g.fill()
    }
  },
  dust: (g, w, h, t, k, L) =>
    lit(g, () => {
      for (let i = 0; i < 46; i++) {
        const [a, b, c, d] = DOTS[i + 60],
          x = w * ((a + Math.sin(t * 0.06 + d * 9) * 0.03 + 1) % 1),
          y = h * ((b - t * 0.008 * (0.4 + c) + 40) % 1)
        glow(g, x, y, 3 + c * 7, L.lights[i % 3], 0.24 + 0.24 * Math.sin(t * 0.7 + d * 20))
      }
    }),
  stars: (g, w, h, t, k, L) => {
    for (let i = 0; i < 130; i++) {
      const [a, b, c, d] = DOTS[i]
      g.fillStyle = `rgba(255,246,226,${0.25 + 0.5 * c * (0.65 + 0.35 * Math.sin(t * 0.9 + d * 30))})`
      g.beginPath()
      g.arc(a * w, b * b * h * 0.62, 0.6 + c * 1.3, 0, TAU)
      g.fill()
    }
  },
  moon: (g, w, h, t, k, L) => {
    const x = w * 0.8,
      y = h * 0.24,
      r = Math.min(w, h) * 0.06
    lit(g, () => glow(g, x, y, r * 5, L.lights[0], 0.32))
    g.fillStyle = '#fff4d6'
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.fill()
  },
  snow: (g, w, h, t) => {
    for (let i = 0; i < 150; i++) {
      const [a, b, c, d] = DOTS[i],
        x = w * ((a + Math.sin(t * 0.25 + d * 12) * 0.02 + 1) % 1),
        y = h * ((b + t * (0.022 + c * 0.03)) % 1)
      g.fillStyle = `rgba(255,255,255,${0.3 + c * 0.5})`
      g.beginPath()
      g.arc(x, y, 1 + c * 2.3, 0, TAU)
      g.fill()
    }
  },
  pines: (g, w, h, t, k, L) => {
    for (let row = 0; row < 2; row++) {
      g.fillStyle = row ? '#071512' : '#10262a'
      const n = Math.ceil(w / (row ? 110 : 70))
      for (let i = 0; i <= n; i++) {
        const [a, b] = DOTS[i + row * 30],
          x = (i + a * 0.6) * (w / n),
          y = h * (row ? 0.98 : 0.9),
          s = h * (row ? 0.2 : 0.14) * (0.7 + b * 0.6)
        for (let j = 0; j < 3; j++) {
          g.beginPath()
          g.moveTo(x, y - s * (1.5 - j * 0.36))
          g.lineTo(x + s * (0.22 + j * 0.13), y - s * (0.86 - j * 0.38))
          g.lineTo(x - s * (0.22 + j * 0.13), y - s * (0.86 - j * 0.38))
          g.fill()
        }
        if (row && i % 2)
          lit(g, () => {
            for (let q = 0; q < 9; q++) {
              const [m, u, v] = DOTS[i * 9 + q]
              glow(
                g,
                x + (m - 0.5) * s * 0.62 * (1 - u * 0.6),
                y - s * (0.2 + u),
                7,
                L.lights[q % 3],
                0.45 + 0.35 * Math.sin(t * 1.2 + v * 20),
              )
            }
          })
      }
      g.fillRect(0, h * (row ? 0.97 : 0.89), w, h)
    }
  },
  ball: (g, w, h, t, k, L) => {
    const x = w * (w < 700 ? 0.5 : 0.76),
      y = h * (w < 700 ? 0.21 : 0.25),
      r = Math.min(w, h) * 0.07
    lit(g, () => {
      for (let i = 0; i < 64; i++) {
        const [a, b, c] = DOTS[i + 100],
          th = a * TAU + t * 0.1,
          d = (0.25 + b * 0.75) * Math.hypot(w, h) * 0.62
        glow(
          g,
          x + Math.cos(th) * d,
          y + Math.sin(th) * d * 0.8 + h * 0.12,
          9 + c * 15,
          L.lights[i % 3],
          0.3 + k * 0.08,
        )
      }
      glow(g, x, y, r * 3.4, L.lights[0], 0.3)
    })
    g.strokeStyle = '#fff3'
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x, y - r)
    g.stroke()
    for (let i = -4; i <= 4; i++) {
      const yy = (i / 4.6) * r,
        rr = Math.sqrt(r * r - yy * yy),
        n = 9
      for (let j = 0; j < n; j++) {
        const u = -1 + (2 * (j + ((t * 0.5) % 1))) / n
        if (Math.abs(u) > 0.97) continue
        const s = Math.sqrt(1 - u * u),
          v = 0.25 + 0.6 * Math.abs(Math.sin(i * 2.1 + j * 1.3 + t * 0.6))
        g.fillStyle = rgba(L.lights[(i + j + 9) % 3], v)
        g.fillRect(x + u * rr - (s * r) / 11, y + yy - r / 11, (s * r) / 5.4, r / 5.4)
      }
    }
  },
  sun: (g, w, h, t, k, L) => {
    const x = w / 2,
      y = h * 0.52,
      r = Math.min(w, h) * 0.2
    lit(g, () => glow(g, x, y, r * 2.8, L.lights[1], 0.38 + k * 0.05))
    const q = g.createLinearGradient(0, y - r, 0, y + r)
    q.addColorStop(0, L.lights[1])
    q.addColorStop(1, L.lights[0])
    g.fillStyle = q
    g.globalAlpha = 0.72
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.fill()
    g.globalAlpha = 1
  },
  grid: (g, w, h, t, k, L) => {
    const y = h * 0.58
    g.fillStyle = '#0c0518'
    g.fillRect(0, y, w, h - y)
    g.lineWidth = 1.2
    g.strokeStyle = rgba(L.lights[0], 0.55 + k * 0.15)
    g.beginPath()
    for (let i = -14; i <= 14; i++) {
      g.moveTo(w / 2 + i * w * 0.045, y)
      g.lineTo(w / 2 + i * w * 0.24, h)
    }
    for (let i = 0; i < 12; i++) {
      const u = ((i + ((t * 0.35) % 1)) / 12) ** 2.4,
        yy = y + u * (h - y)
      g.moveTo(0, yy)
      g.lineTo(w, yy)
    }
    g.stroke()
    lit(g, () => glow(g, w / 2, y, w * 0.5, L.lights[0], 0.16))
  },
  road: (g, w, h, t, k, L) => {
    const y = h * 0.6
    g.fillStyle = '#0d0a16'
    g.fillRect(0, y, w, h - y)
    g.fillStyle = '#1b1826'
    g.beginPath()
    g.moveTo(w / 2 - 6, y)
    g.lineTo(w / 2 + 6, y)
    g.lineTo(w * 0.95, h)
    g.lineTo(w * 0.05, h)
    g.fill()
    g.fillStyle = L.lights[0]
    for (let i = 0; i < 7; i++) {
      const u = ((i + ((t * 0.8) % 1)) / 7) ** 2.6,
        v = ((i + 0.45 + ((t * 0.8) % 1)) / 7) ** 2.6,
        a = y + u * (h - y),
        b = Math.min(h, y + v * (h - y))
      g.globalAlpha = 0.3 + 0.5 * u
      g.beginPath()
      g.moveTo(w / 2 - 1 - u * 9, a)
      g.lineTo(w / 2 + 1 + u * 9, a)
      g.lineTo(w / 2 + 1 + v * 9, b)
      g.lineTo(w / 2 - 1 - v * 9, b)
      g.fill()
    }
    g.globalAlpha = 1
  },
  waves: (g, w, h, t, k, L) => {
    for (let i = 0; i < 5; i++) {
      const y = h * (0.6 + i * 0.075)
      g.fillStyle = `rgba(${14 + i * 3},${58 - i * 8},${84 - i * 10},0.92)`
      g.beginPath()
      g.moveTo(0, h)
      for (let x = 0; x <= w + 20; x += 20)
        g.lineTo(x, y + Math.sin(x * 0.011 + t * (0.5 + i * 0.09) + i * 1.9) * (4 + i * 2.4))
      g.lineTo(w, h)
      g.fill()
    }
    lit(g, () => {
      for (let i = 0; i < 22; i++) {
        const [a, b, c] = DOTS[i + 30]
        g.fillStyle = rgba(L.lights[0], 0.12 + 0.2 * Math.abs(Math.sin(t * 0.8 + c * 20)))
        g.fillRect(w / 2 + (a - 0.5) * w * 0.32, h * (0.61 + b * 0.24), 18 + c * 34, 2)
      }
    })
  },
  hills: (g, w, h) => {
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#1c2a30', '#142019', '#0a120d'][i]
      g.beginPath()
      g.moveTo(0, h)
      for (let x = 0; x <= w + 24; x += 24)
        g.lineTo(x, h * (0.66 + i * 0.09) + Math.sin(x * 0.004 * (1 + i * 0.4) + i * 2.4) * h * 0.035)
      g.lineTo(w, h)
      g.fill()
    }
  },
  fireflies: (g, w, h, t, k, L) =>
    lit(g, () => {
      for (let i = 0; i < 40; i++) {
        const [a, b, c, d] = DOTS[i + 120],
          x = w * (a + Math.sin(t * 0.18 + d * 14) * 0.04),
          y = h * (0.42 + b * 0.5 + Math.sin(t * 0.24 + c * 11) * 0.03)
        glow(
          g,
          x,
          y,
          8 + c * 7,
          L.lights[i % 2],
          0.75 * Math.max(0, Math.sin(t * (0.5 + c * 0.5) + d * 25)),
        )
      }
    }),
  window: (g, w, h, t, k, L) => {
    const s = Math.min(w * 0.42, h * 0.4),
      x = w / 2 - s / 2,
      y = h * 0.16
    lit(g, () => glow(g, w / 2, y + s / 2, s * 1.9, L.lights[0], 0.34 + 0.02 * Math.sin(t * 0.8)))
    const q = g.createLinearGradient(0, y, 0, y + s)
    q.addColorStop(0, '#5a2f16')
    q.addColorStop(1, '#a8622c')
    g.fillStyle = q
    g.fillRect(x, y, s, s)
    g.strokeStyle = '#2a1408'
    g.lineWidth = Math.max(5, s * 0.03)
    g.strokeRect(x, y, s, s)
    g.beginPath()
    g.moveTo(x + s / 2, y)
    g.lineTo(x + s / 2, y + s)
    g.moveTo(x, y + s / 2)
    g.lineTo(x + s, y + s / 2)
    g.stroke()
  },
  glass: (g, w, h, t, k, L) => {
    const n = w < 700 ? 3 : 5,
      bw = Math.min(150, (w / n) * 0.62)
    for (let i = 0; i < n; i++) {
      const x = (w * (i + 0.5)) / n,
        y = h * 0.14,
        hh = h * 0.46
      g.save()
      g.beginPath()
      g.moveTo(x - bw / 2, y + hh)
      g.lineTo(x - bw / 2, y + bw / 2)
      g.arc(x, y + bw / 2, bw / 2, Math.PI, 0)
      g.lineTo(x + bw / 2, y + hh)
      g.closePath()
      g.clip()
      for (let r = 0; r < 8; r++)
        for (let c = 0; c < 3; c++) {
          g.fillStyle = rgba(
            L.lights[(r + c * 2 + i) % 3],
            0.24 + 0.14 * Math.sin(t * 0.35 + r + c * 2 + i),
          )
          g.fillRect(x - bw / 2 + (c * bw) / 3 + 1.5, y + (r * hh) / 8 + 1.5, bw / 3 - 3, hh / 8 - 3)
        }
      g.restore()
      lit(g, () => {
        const q = g.createLinearGradient(x, y + hh, x + w * 0.05, h)
        q.addColorStop(0, rgba(L.lights[i % 3], 0.18))
        q.addColorStop(1, rgba(L.lights[i % 3], 0))
        g.fillStyle = q
        g.beginPath()
        g.moveTo(x - bw / 2, y + hh)
        g.lineTo(x + bw / 2, y + hh)
        g.lineTo(x + bw * 0.9, h)
        g.lineTo(x - bw * 0.3, h)
        g.fill()
      })
    }
  },
}
export const SHAPES = Object.keys(PAINT)
export class Look {
  constructor(canvas) {
    this.canvas = canvas
    this.look = null
    this.was = null
    this.since = 0
    this.last = 0
    this.calm = matchMedia('(prefers-reduced-motion: reduce)')
  }
  // A new look melts in over the old one.
  set(look) {
    if (this.look && this.canvas.width > 1) {
      const c = document.createElement('canvas')
      c.width = this.canvas.width
      c.height = this.canvas.height
      c.getContext('2d').drawImage(this.canvas, 0, 0)
      this.was = c
      this.since = performance.now()
    }
    this.look = look ? { haze: 0.5, energy: 0.5, ...look } : null
    this.last = 0
  }
  draw(now, beat = null) {
    const L = this.look,
      c = this.canvas
    if (!L || now - this.last < 30 || (this.calm.matches && this.last && !this.was)) return
    this.last = now
    const [w, h, d] = this.size ?? [innerWidth, innerHeight, Math.min(1.25, devicePixelRatio || 1)]
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
      c.width = Math.round(w * d)
      c.height = Math.round(h * d)
    }
    const g = c.getContext('2d'),
      t = this.calm.matches ? 12 : now / 1000,
      k =
        beat === null || this.calm.matches
          ? 0
          : Math.exp(-(beat - Math.floor(beat)) * 3.2) * (0.4 + L.energy * 0.6)
    g.setTransform(d, 0, 0, d, 0, 0)
    g.globalAlpha = 1
    const q = g.createLinearGradient(0, 0, 0, h)
    q.addColorStop(0, L.sky[0])
    q.addColorStop(0.55, L.sky[1])
    q.addColorStop(1, L.sky[2])
    g.fillStyle = q
    g.fillRect(0, 0, w, h)
    if (L.drift)
      lit(g, () => {
        for (let i = 0; i < 3; i++)
          glow(
            g,
            w * (0.5 + 0.4 * Math.sin(t * 0.13 + i * 2.1)),
            h * (0.4 + 0.25 * Math.cos(t * 0.1 + i * 1.7)),
            Math.max(w, h) * 0.45,
            L.lights[i],
            0.2,
          )
      })
    for (const p of L.parts) PAINT[p](g, w, h, t, k, L)
    // A soft shade keeps the words easy to read over anything.
    g.save()
    g.translate(w / 2, h * 0.4)
    g.scale(1, Math.min(0.62, (h * 0.34) / (Math.min(w, 1100) * 0.6)))
    const v = g.createRadialGradient(0, 0, 0, 0, 0, Math.min(w, 1100) * 0.68)
    v.addColorStop(0, 'rgba(10,4,8,0.7)')
    v.addColorStop(0.6, 'rgba(10,4,8,0.5)')
    v.addColorStop(1, 'rgba(10,4,8,0)')
    g.fillStyle = v
    g.fillRect(-w, -h * 2, w * 2, h * 4)
    g.restore()
    const f = g.createLinearGradient(0, h * 0.5, 0, h)
    f.addColorStop(0, 'rgba(10,4,8,0)')
    f.addColorStop(1, 'rgba(10,4,8,0.55)')
    g.fillStyle = f
    g.fillRect(0, h * 0.5, w, h * 0.5)
    if (this.was) {
      const a = 1 - (now - this.since) / 1100
      if (a <= 0) this.was = null
      else {
        g.globalAlpha = a
        g.drawImage(this.was, 0, 0, w, h)
        g.globalAlpha = 1
      }
    }
  }
}
