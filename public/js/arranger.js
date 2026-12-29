// Parts written from the take: its chords, accents, swing and register. Seeded, so the same request gives the same part.
import { mod, chordAt } from './theory.js'
import { feel } from './capture.js'
import { INSTRUMENTS, STYLES, DRUM } from './catalog.js'

const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

export const DEFAULTS = {
  style: null,
  density: 0.5,
  dynamics: 0.55,
  leaveSpace: true,
  fromBar: 1,
  toBar: null,
  seed: 1,
}

const nearest = (pc, ref, lo, hi) => {
  let best = null
  for (let p = lo; p <= hi; p++)
    if (mod(p, 12) === pc && (best === null || Math.abs(p - ref) < Math.abs(best - ref))) best = p
  return best ?? lo
}

export function voicing(chord, prev, n, lo, hi) {
  const q = chord.pcs
  const order = q.length >= 4 ? [q[1], q[3], q[2], q[0]] : [q[1] ?? q[0], q[0], q[2] ?? q[0]]
  const pcs = [...new Set(order)].slice(0, n)
  let best = null
  const walk = (i, acc) => {
    if (i === pcs.length) {
      const v = [...acc].sort((a, b) => a - b)
      let cost = v.at(-1) - v[0] > 19 ? 8 : 0
      for (let k = 1; k < v.length; k++) if (v[k] - v[k - 1] < 2) cost += v[k] < 60 ? 5 : 2
      if (prev) for (const p of v) cost += Math.min(...prev.map((o) => Math.abs(o - p)))
      else cost += Math.abs(v.reduce((a, b) => a + b, 0) / v.length - (lo + hi) / 2) * 0.5
      if (!best || cost < best.cost) best = { cost, v }
      return
    }
    for (let p = lo; p <= hi; p++) if (mod(p, 12) === pcs[i]) walk(i + 1, [...acc, p])
  }
  walk(0, [])
  return best?.v ?? pcs.map((pc) => nearest(pc, (lo + hi) / 2, lo, hi))
}

const segments = (chords) => chords.filter((c) => c.root !== null)

function bass(c) {
  const { chords, bpb, beats, p, f, rand } = c
  const [lo, rHi] = c.range
  const hi =
    p.leaveSpace && f.rightHand ? clamp(f.rightHand[0] - 12, 43, Math.min(rHi, 50)) : Math.min(rHi, 52)
  const style = p.style ?? (p.density > 0.68 ? 'walking' : 'two_feel')
  const out = []
  const segs = segments(chords)
  let last = 38
  segs.forEach((ch, i) => {
    const next = segs[(i + 1) % segs.length]
    const root = nearest(ch.root, last, lo, hi)
    const target = nearest(next.root, root, lo, hi)
    const third = ch.pcs[1],
      fifth = ch.pcs[2] ?? ch.pcs[1],
      end = ch.start + ch.dur
    const add = (at, dur, pitch, vel, w) => {
      if (at < end - 0.05) {
        out.push({ start: at, dur: Math.min(dur, end - at), pitch, vel, w })
        last = pitch
      }
    }
    const approach = () => {
      const from = target > last ? -1 : 1
      const chrom = target + from
      return clamp(
        rand() < 0.6 ? chrom : nearest(mod(next.root + (from < 0 ? -2 : 2), 12), target, lo, hi),
        lo,
        hi,
      )
    }
    for (let b = ch.start; b < end; b++) {
      const inBar = mod(b, bpb),
        first = b === ch.start,
        lastBeat = b === end - 1
      if (style === 'walking') {
        const seq = [fifth, third, ch.pcs[3] ?? ch.root]
        const pitch = first
          ? root
          : lastBeat
            ? approach()
            : nearest(seq[mod(b - ch.start - 1, seq.length)], last + (target > last ? 2 : -2), lo, hi)
        add(b, 0.92, pitch, first ? 0.82 : 0.68 + rand() * 0.08, first ? 1 : inBar % 2 === 0 ? 0.7 : 0.5)
      } else if (style === 'pulse') {
        add(b, 0.45, root, first ? 0.8 : 0.66, first ? 1 : 0.7)
        add(b + 0.5, 0.42, lastBeat ? approach() : root, 0.56, 0.35)
      } else if (style === 'bossa') {
        if (inBar % 2 === 0)
          add(b, 1.4, first ? root : nearest(fifth, root, lo, hi), 0.74, first ? 1 : 0.8)
        else if (!lastBeat || p.density > 0.4)
          add(b + 0.5, 0.45, lastBeat ? target : nearest(fifth, root, lo, hi), 0.58, 0.4)
      } else {
        const half = bpb === 3 ? false : inBar === Math.floor(bpb / 2)
        if (first) add(b, Math.min(ch.dur, bpb === 3 ? 2.7 : 1.8), root, 0.8, 1)
        else if (inBar === 0)
          add(b, 1.8, nearest(style === 'roots' ? ch.root : fifth, last, lo, hi), 0.74, 0.9)
        else if (half) {
          // Lean on the player's own accent when it is pushed to the off-beat.
          const pushed = f.accents[b * 2 + 1] > 0.45 && f.accents[b * 2] < 0.2
          add(
            pushed ? b + f.swing : b,
            1.6,
            style === 'roots' ? root : nearest(fifth, last, lo, hi),
            0.7,
            0.8,
          )
        } else if (
          style !== 'roots' &&
          lastBeat &&
          ch.dur >= (p.density > 0.6 ? 2 : 3) &&
          p.density >= 0.35
        ) {
          const prev = out.at(-1)
          const at = p.density >= 0.45 || bpb === 3 ? b : b + f.swing
          if (prev) prev.dur = Math.min(prev.dur, at - prev.start)
          add(at, end - at, approach(), 0.6, 0.45)
        }
      }
    }
  })
  return out.map((n) => ({ ...n, start: n.start % beats }))
}

function drums(c) {
  const { bpb, bars, p, f, rand } = c
  const style = p.style ?? 'jazz'
  const jazz = style === 'jazz' || style === 'brushes'
  const sw = jazz ? (f.swingHeard && f.swing === 0.5 ? 0.5 : Math.max(f.swing, 0.62)) : f.swing
  const out = []
  const hit = (at, pitch, vel, w) => out.push({ start: at, dur: 0.2, pitch, vel, w })
  for (let bar = 0; bar < bars; bar++)
    for (let k = 0; k < bpb; k++) {
      const b = bar * bpb + k
      const back = bpb === 3 ? k > 0 : k % 2 === 1
      const accent = f.accents[b * 2] ?? 0,
        push = f.accents[b * 2 + 1] ?? 0
      const quiet = p.leaveSpace && f.busy[b] > 1
      if (jazz) {
        const top = style === 'brushes' ? DRUM.brush : DRUM.ride
        hit(b, top, back ? 0.62 : 0.5, 0.9 - (back ? 0 : 0.05))
        if (back && p.density > 0.3) hit(b + sw, top, 0.38, 0.55)
        if (back) hit(b, DRUM.pedal, 0.5, 0.8)
        if (k === 0 || accent > 0.6) hit(b, DRUM.kick, k === 0 ? 0.42 : 0.36, k === 0 ? 0.85 : 0.5)
        if (!quiet && rand() < p.density * 0.45) hit(b + sw, DRUM.snare, 0.24 + rand() * 0.1, 0.25)
        else if (push > 0.5 && p.density > 0.4) hit(b + sw, DRUM.kick, 0.32, 0.35)
      } else if (style === 'boom_bap' || style === 'trap') {
        const trap = style === 'trap',
          lag = trap ? 0.5 : Math.max(f.swing, 0.56)
        hit(b, DRUM.closed, 0.5, 0.6)
        hit(b + lag, DRUM.closed, 0.36, 0.45)
        if (trap && p.density > 0.35 && (k === bpb - 1 || rand() < p.density * 0.4))
          for (const o of [0.25, 0.75]) hit(b + o, DRUM.closed, 0.3, 0.2)
        if (trap ? k === Math.floor(bpb / 2) : back) hit(b, trap ? DRUM.clap : DRUM.snare, 0.78, 0.98)
        if (k === 0) hit(b, DRUM.kick, 0.85, 1)
        if (trap ? k === bpb - 1 || (bar % 2 && k === 1) : k === Math.floor(bpb / 2))
          hit(b + (trap ? 0.5 : lag), DRUM.kick, 0.74, 0.85)
        if (!trap && bar % 2 && k === bpb - 1) hit(b + lag, DRUM.kick, 0.55, 0.4)
        if (!trap && rand() < p.density * 0.3) hit(b + 0.75, DRUM.snare, 0.2, 0.15)
      } else if (style === 'metal') {
        const fill = bar % 8 === 7 && k === bpb - 1
        if (k === 0 && bar % 4 === 0) hit(b, DRUM.crash, 0.8, 1)
        else hit(b, DRUM.open, back ? 0.5 : 0.58, 0.75)
        if (!fill) hit(b + 0.5, DRUM.closed, 0.44, 0.55)
        if (back) hit(b, DRUM.snare, 0.92, 1)
        else hit(b, DRUM.kick, 0.9, 1)
        hit(b + 0.5, DRUM.kick, 0.74, 0.7)
        if (!back && p.density > 0.6) hit(b + 0.75, DRUM.kick, 0.68, 0.5)
        if (fill)
          for (const [o, d] of [
            [0.25, DRUM.snare],
            [0.5, DRUM.highTom],
            [0.75, DRUM.lowTom],
          ])
            hit(b + o, d, 0.8, 0.6)
      } else if (style === 'reggae') {
        // One drop: nothing on the first beat, kick and rim together on the third, and the hat between the beats.
        hit(b, DRUM.closed, 0.3, 0.4)
        hit(b + sw, DRUM.closed, 0.52, 0.7)
        if (k === Math.floor(bpb / 2)) {
          hit(b, DRUM.kick, 0.85, 1)
          hit(b, DRUM.rim, 0.72, 0.95)
        }
        if (bar % 4 === 3 && k === bpb - 1 && p.density > 0.4) hit(b + sw, DRUM.open, 0.45, 0.5)
      } else if (style === 'bossa') {
        hit(b, DRUM.closed, 0.45, 0.6)
        hit(b + 0.5, DRUM.closed, 0.36, 0.4)
        if (k === 0 || k === 2) hit(b, DRUM.kick, 0.55, 0.9)
        if (k === 1 || k === 3) hit(b + 0.5, DRUM.kick, 0.4, 0.5)
        if ([0, 1.5, 3].includes(bar % 2 ? k - 0.5 : k) || (bar % 2 && k === 2))
          hit(bar % 2 ? b + 0.5 : b, DRUM.rim, 0.5, 0.75)
      } else {
        const slow = style === 'ballad'
        hit(b, DRUM.closed, back ? 0.5 : 0.42, 0.6)
        if (!slow || p.density > 0.6) hit(b + sw, DRUM.closed, 0.32, 0.4)
        if (back && (bpb !== 3 || k === 2)) hit(b, slow ? DRUM.rim : DRUM.snare, slow ? 0.5 : 0.72, 0.95)
        if (!back || accent > 0.75) hit(b, DRUM.kick, 0.72, k === 0 ? 1 : 0.8)
        if (push > 0.5 && !quiet) hit(b + sw, DRUM.kick, 0.5, 0.45)
        if (rand() < p.density * 0.2) hit(b + 0.75, DRUM.snare, 0.2, 0.15)
      }
    }
  return out
}

function comping(c) {
  const { chords, bpb, p, f, rand, role } = c
  const style = p.style ?? (role === 'strings' ? 'pad' : 'comp')
  // Leave space: sit under the right hand if there is room, otherwise above it.
  let [lo, hi] = role === 'strings' ? [52, 79] : role === 'guitar' ? [50, 71] : [52, 74]
  if (p.leaveSpace && f.rightHand) {
    if (f.rightHand[0] - 1 - lo >= 13) hi = Math.min(hi, f.rightHand[0] - 1)
    else if (role === 'strings') {
      lo = Math.max(lo, f.rightHand[1] - 5)
      hi = Math.max(hi, lo + 16)
    }
  }
  hi = Math.max(hi, lo + 13)
  const out = []
  let prev = null
  for (const ch of segments(chords)) {
    const v = (prev = voicing(ch, prev, role === 'strings' ? 4 : 3 + (p.density > 0.5 ? 1 : 0), lo, hi))
    const end = ch.start + ch.dur
    const stab = (at, dur, vel, w) => {
      if (at < end - 0.05)
        v.forEach((pitch, i) =>
          out.push({
            start: at + (role === 'guitar' ? i * 0.015 : 0),
            dur: Math.min(dur, end - at),
            pitch,
            vel: vel * (i === v.length - 1 ? 1 : 0.9),
            w,
            grp: at,
          }),
        )
    }
    if (style === 'pad' || style === 'swell') stab(ch.start, ch.dur, style === 'swell' ? 0.45 : 0.55, 1)
    else if (style === 'arpeggio') {
      const step = p.density > 0.6 ? 0.5 : 1
      let i = 0
      for (let at = ch.start; at < end - 0.05; at += step) {
        const pat = [0, 2, 1, 3],
          pitch = v[pat[i % 4] % v.length]
        const onBeat = Number.isInteger(at)
        out.push({
          start: onBeat ? at : Math.floor(at) + f.swing,
          dur: Math.min(1.6, end - at),
          pitch,
          vel: i % 4 === 0 ? 0.62 : 0.5,
          w: at === ch.start ? 1 : onBeat ? 0.6 : 0.4,
        })
        i++
      }
    } else if (style === 'strum')
      for (let b = ch.start; b < end; b++) {
        stab(b, 0.9, mod(b, bpb) % 2 ? 0.6 : 0.52, b === ch.start ? 1 : 0.6)
        if (p.density > 0.55) stab(b + f.swing, 0.4, 0.4, 0.3)
      }
    else
      for (let b = ch.start; b < end; b++) {
        const k = mod(b, bpb),
          free = !p.leaveSpace || f.busy[b] < 2
        if (k === 0 && p.density > 0.55) stab(b, 0.7, 0.5, 0.6)
        if (k === 1) stab(free ? b : b + f.swing, 0.55, 0.55, 0.9)
        if (k === 3 && rand() < 0.4 + p.density) stab(b + (rand() < 0.4 ? f.swing : 0), 0.45, 0.48, 0.6)
        if (ch.dur < 2 && b === ch.start && k !== 1) stab(b, 0.6, 0.5, 0.8)
      }
  }
  return out
}

function melody(c) {
  const { chords, p, f, rand, range } = c
  const out = []
  let last = 74
  for (const ch of segments(chords))
    for (let b = ch.start; b < ch.start + ch.dur; b++) {
      if (f.busy[b] > 1 && p.leaveSpace) continue
      if (rand() > 0.25 + p.density) continue
      const pitch = nearest(
        ch.pcs[Math.floor(rand() * ch.pcs.length)],
        last + (rand() - 0.5) * 6,
        Math.max(67, range[0]),
        Math.min(86, range[1]),
      )
      out.push({
        start: b + (rand() < 0.4 ? f.swing : 0),
        dur: 0.8 + rand() * 0.6,
        pitch,
        vel: 0.55,
        w: rand(),
      })
      last = pitch
    }
  return out
}

export function generate({ take, harmony, instrument, params }) {
  const ins = INSTRUMENTS[instrument],
    role = ins.role
  const p = { ...DEFAULTS, ...params }
  const bars = take.bars,
    bpb = take.bpb,
    beats = bars * bpb
  if (p.style && !STYLES[role].includes(p.style)) p.style = null
  const c = {
    chords: harmony.chords,
    bpb,
    bars,
    beats,
    p,
    f: feel(take),
    rand: rng(p.seed * 7919 + role.length * 31),
    role,
    range: ins.range,
  }
  const raw = { bass, drums, guitar: comping, strings: comping, piano: comping, melody }[role](c)
  const a = (p.fromBar - 1) * bpb,
    z = (p.toBar ?? bars) * bpb
  // The band follows how hard the player plays, within reason.
  const level = (0.55 + p.dynamics * 0.8) * (0.85 + 0.3 * c.f.loudness)
  let notes = raw
    .filter((n) => n.start >= a - 1e-6 && n.start < z - 1e-6)
    .map((n) => ({
      start: +n.start.toFixed(4),
      dur: +Math.max(0.05, Math.min(n.dur, z - n.start)).toFixed(4),
      pitch: clamp(Math.round(n.pitch), ins.range[0], ins.range[1]),
      vel: clamp(Math.round(n.vel * level * 127), 8, 120),
      w: +n.w.toFixed(2),
    }))
  notes.sort((x, y) => x.start - y.start || x.pitch - y.pitch)
  return notes.map((n, i) => ({ id: `${role[0]}${p.seed}-${i}`, ...n }))
}

// Fewer notes, same part: in every bar the least important hits go first.
export function thin(notes, factor, bpb) {
  const bars = new Map()
  for (const n of notes) {
    const k = Math.floor(n.start / bpb)
    bars.set(k, [...(bars.get(k) ?? []), n])
  }
  const keep = new Set()
  let owed = 0
  for (const [, list] of [...bars].sort((a, b) => a[0] - b[0])) {
    owed += list.length * factor
    const k = clamp(Math.round(owed), 0, list.length)
    owed -= k
    ;[...list]
      .sort((a, b) => (b.w ?? 0.5) - (a.w ?? 0.5) || a.start - b.start)
      .slice(0, k)
      .forEach((n) => keep.add(n))
  }
  return notes.filter((n) => keep.has(n))
}
export { chordAt }
