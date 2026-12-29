// Kai's ears. Pure logic: a log of what you play in beats, the newest playing of each bar of the loop, and who comes in when.
export class Listener {
  constructor() {
    this.clear()
  }
  clear() {
    this.notes = []
    this.open = new Map()
    this.kept = []
    this.shape = ''
  }
  down(id, pitch, vel, beat) {
    const n = { pitch, vel, start: beat, end: null }
    this.notes.push(n)
    this.open.set(id, n)
  }
  up(id, beat) {
    const n = this.open.get(id)
    if (n) {
      n.end = Math.max(n.start + 0.05, beat)
      this.open.delete(id)
    }
  }
  // Bars are counted from the loop top. A note a hair before the line belongs to the bar it leads into.
  bar(k, origin, bpb) {
    const a = origin + k * bpb - 0.15
    return this.notes.filter((n) => n.start >= a && n.start < a + bpb)
  }
  heard({ origin, bars, bpb, now }) {
    const cur = Math.floor((now - origin) / bpb + 1e-6),
      by = new Array(bars).fill(null)
    for (let p = 0; p < bars; p++) {
      const k = cur - ((((cur - p) % bars) + bars) % bars)
      for (const at of [k, k - bars]) {
        const notes = this.bar(at, origin, bpb)
        if (notes.length) {
          by[p] = { at, notes }
          break
        }
      }
    }
    // Bars you have stopped playing are remembered, so the band carries on while you rest.
    const shape = `${bars}:${bpb}:${(((origin / bpb) % bars) + bars) % bars}`
    if (shape !== this.shape) {
      this.shape = shape
      this.kept = []
    }
    for (let p = 0; p < bars; p++) by[p] ? (this.kept[p] = by[p]) : (by[p] = this.kept[p] ?? null)
    const known = by.filter(Boolean).length
    // A long loop heard only in part borrows from four bars earlier until you play the rest.
    if (bars > 4) for (let p = 4; p < bars; p++) by[p] ??= by[p - 4]
    const notes = by.flatMap((b, p) =>
      b
        ? b.notes.map((n) => ({
            id: `h${p}-${n.pitch}-${n.start.toFixed(2)}`,
            start: n.start - origin - b.at * bpb + p * bpb,
            dur: Math.max(0.05, Math.min((n.end ?? now) - n.start, bars * bpb)),
            pitch: n.pitch,
            vel: n.vel,
          }))
        : [],
    )
    const keep = now - (2 * bars + 2) * bpb
    this.notes = this.notes.filter((n) => n.end === null || n.start > keep)
    return {
      notes: notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch),
      known,
      full: known >= Math.min(bars, 4),
    }
  }
}

// Drums straight away, bass once the loop has been heard, then voices and low strings, taking turns.
export class Jam {
  constructor() {
    this.on = false
    this.refused = new Set()
    this.last = null
  }
  start(parts = ['drums', 'bass', 'voices', 'strings']) {
    Object.assign(this, { on: true, wants: [...parts], since: null, last: null })
    for (const p of parts) this.refused.delete(p)
  }
  stop() {
    this.on = false
  }
  refuse(part) {
    this.refused.add(part)
  }
  allow(part) {
    this.refused.delete(part)
  }
  // Once per bar, even if a check came late. Returns the parts to bring in on the next bar line.
  step({ bar, full, have }) {
    if (!this.on || bar === this.last) return []
    this.last = bar
    const open = this.wants.filter((p) => !have.includes(p) && !this.refused.has(p))
    if (open.includes('drums')) return ['drums']
    if (!full || (this.since !== null && bar - this.since < 4)) return []
    const next = open[0]
    if (!next) return []
    this.since = bar
    return next === 'voices' || next === 'strings'
      ? open.filter((p) => p === 'voices' || p === 'strings')
      : [next]
  }
}
