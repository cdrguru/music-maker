// Sheet music drawn from a song in lessons.js: the tune, its words, chord names and an easy left hand, in any key.
//   const sheet = score(song, { verse: 0, shift: 0, width: 960 }); box.replaceChildren(sheet.el); sheet.at(12)
// engrave() is pure and returns the picture as text, so it can be tested without a page.
import { melody, chart } from './lessons.js'

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 },
  STEPS = 'CDEFGAB',
  FIFTHS = 'FCGDAEB',
  NATURAL = [0, 2, 4, 5, 7, 9, 11]
const KEYS = [0, -5, 2, -3, 4, -1, -6, 1, -4, 3, -2, 5],
  SHARPS = [38, 35, 39, 36, 33, 37, 34],
  FLATS = [34, 37, 33, 36, 32, 35, 31]
const mod = (a, n) => ((a % n) + n) % n,
  tidy = (x) => Math.round(x * 96) / 96,
  r1 = (x) => Math.round(x * 10) / 10
const esc = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const S = 10 // the space between two staff lines
// Musical signs come from the computer's own symbol font. Each is measured and sized to its place, because fonts disagree.
const SIGNS = {
  treble: ['\u{1D11E}', 71],
  bass: ['\u{1D122}', 32],
  sharp: ['\u266F', 27],
  flat: ['\u266D', 24],
  natural: ['\u266E', 27],
}
export const SIGN_FONT = "'Apple Symbols','Noto Music','Segoe UI Symbol','Noto Sans Symbols2',serif",
  TEXT_FONT = "'Libre Baskerville',Georgia,serif"

// Spelling. A place on the line of fifths is a letter and its sharps or flats: C is 0, G is 1, F is -1.
const place = (pc, key) => {
  for (let p = key - 3; p <= key + 8; p++) if (mod(p * 7, 12) === mod(pc, 12)) return p
}
const letter = (p) => ({ l: FIFTHS[mod(p + 1, 7)], acc: Math.floor((p + 1) / 7) })
const named = (p) => {
  const { l, acc } = letter(p)
  return l + (acc > 0 ? '\u266F'.repeat(acc) : '\u266D'.repeat(-acc))
}
export function readChord(name, shift, key) {
  const [, l, a, kind] = /^([A-G])([b#]?)(.*)$/.exec(name),
    q = place(PC[l] + (a === 'b' ? -1 : a === '#' ? 1 : 0) + shift, key),
    dim = /^dim/.test(kind),
    minor = /^m(?!aj)/.test(kind)
  // The chord on the flat sixth is E flat in G, not D sharp. Only a diminished chord climbs there by a sharp.
  const p = q === key + 8 && q >= 6 && !dim ? q - 12 : q,
    tones = [
      p,
      p + (minor || dim ? -3 : /sus4/.test(kind) ? -1 : 4),
      p + (dim || /b5/.test(kind) ? -6 : /^aug/.test(kind) ? 8 : 1),
    ]
  if (/maj7/.test(kind)) tones.push(p + 5)
  else if (/^dim7/.test(kind)) tones.push(p - 9)
  else if (/7/.test(kind)) tones.push(p - 2)
  return {
    name: named(p) + kind.replace('dim7', '\u00B07').replace('m7b5', '\u00F87'),
    tones,
    pcs: tones.map((t) => mod(t * 7, 12)),
  }
}
export function spell(pitch, key, chord) {
  const i = chord ? chord.pcs.indexOf(mod(pitch, 12)) : -1
  let q = i >= 0 ? chord.tones[i] : place(pitch, key)
  while (letter(q).acc > 1) q -= 12
  while (letter(q).acc < -1) q += 12 // never a double sharp or flat
  const { l, acc } = letter(q),
    n = pitch - acc
  return { l, acc, step: (Math.floor(n / 12) - 1) * 7 + STEPS.indexOf(l) }
}
export const keyOf = (song, shift = 0) => {
  const last = chart(song).at(-1).name,
    root = PC[last[0]] + (last[1] === 'b' ? -1 : last[1] === '#' ? 1 : 0)
  return KEYS[mod(root + shift + (/^[A-G][b#]?m(?!aj)/.test(last) ? 3 : 0), 12)]
}

// One of three notes sung in the space of two beats. It is drawn as a quarter note, under a bracket with a 3.
const THIRD = 2 / 3,
  three = (n) => Math.abs(n.dur - THIRD) < 0.01,
  tailed = (n) => n.dur < 1 && !three(n)
// Lengths in quarter notes. A length no single note can show becomes several, tied, broken where a beat begins.
export function split(at, dur, bar, compound) {
  const whole = compound ? [6, 3, 1.5, 1, 0.75, 0.5, 0.25] : [4, 3, 2, 1.5, 1, 0.75, THIRD, 0.5, 0.25],
    beat = compound ? 1.5 : 1,
    out = []
  while (dur > 0.01) {
    const room = tidy(bar - mod(at, bar)) || bar,
      now = Math.min(dur, room)
    let d = whole.find((w) => Math.abs(w - now) < 0.01)
    if (!d) {
      const inside = mod(at, beat),
        top = inside > 0.01 ? tidy(beat - inside) : Math.floor(now / beat + 0.01) * beat
      d = whole.find((w) => w <= Math.min(now, top || now) + 0.01) ?? now
    }
    out.push({ at: tidy(at), dur: d })
    at = tidy(at + d)
    dur = tidy(dur - d)
  }
  return out
}

export function plan(song, { verse = 0, shift = 0, left = true } = {}) {
  const compound = !!song.triplet,
    k = compound ? 1.5 : 1,
    bar = song.bpb * k,
    key = keyOf(song, shift),
    pick = (song.pickup || 0) * k,
    chords = []
  let t = 0
  for (const c of chart(song)) {
    chords.push({ ...readChord(c.name, shift, key), at: tidy(t * k), dur: c.beats * k })
    t += c.beats
  }
  const under = (at) => chords.findLast((c) => c.at <= at + 0.01) ?? null,
    notes = melody(song, verse, shift),
    tune = []
  let end = -pick
  const rest = (to) => {
    if (to - end > 0.02)
      for (const p of split(end + bar, to - end, bar, compound))
        tune.push({ at: tidy(p.at - bar), dur: p.dur, rest: true })
  }
  notes.forEach((n, i) => {
    const at = tidy(n.start * k),
      dur = tidy(n.dur * k),
      parts = split(at + bar, dur, bar, compound)
    rest(at)
    parts.forEach((p, j) =>
      tune.push({
        at: tidy(p.at - bar),
        dur: p.dur,
        i,
        ...spell(n.pitch, key, under(p.at - bar)),
        word: j ? '' : n.word,
        tie: j < parts.length - 1,
      }),
    )
    end = tidy(at + dur)
  })
  const total = Math.max(end, chords.length ? chords.at(-1).at + chords.at(-1).dur : 0),
    count = Math.ceil(total / bar - 0.01),
    hand = []
  if (left)
    for (const c of chords)
      for (const p of split(c.at, c.dur, bar, compound)) {
        const root = 43 + mod(mod(c.tones[0] * 7, 12) - 43, 12),
          tones = c.tones.length > 3 ? [c.tones[0], c.tones[1], c.tones[3]] : c.tones
        hand.push({
          ...p,
          tie: p.at + p.dur < c.at + c.dur - 0.01,
          notes: tones.map((q) => {
            const pitch = root + mod(q * 7 - root, 12),
              { l, acc } = letter(q),
              n = pitch - acc
            return { l, acc, step: (Math.floor(n / 12) - 1) * 7 + STEPS.indexOf(l) }
          }),
        })
      }
  const bars = []
  for (let b = pick ? -1 : 0; b < count; b++) {
    const a = b * bar,
      z = a + bar,
      inside = (e) => e.at >= a - 0.01 && e.at < z - 0.01
    bars.push({
      from: b < 0 ? -pick : a,
      to: z,
      pickup: b < 0,
      tune: tune.filter(inside),
      hand: hand.filter(inside),
      chords: chords.filter(inside),
    })
  }
  return {
    bars,
    key,
    bar,
    compound,
    left,
    time: compound ? [song.bpb * 3, 8] : [song.bpb, 4],
    beat: k,
    count: notes.length,
  }
}

const guess = {
  width: (text, size) => text.length * size * 0.56,
  sign: (ch, h) => ({ size: h, dx: 0, dy: 0, w: h * 0.4 }),
}
export function engrave(song, o = {}, ink = guess) {
  const p = plan(song, o),
    W = Math.max(420, o.width ?? 960),
    pad = 14,
    out = [],
    put = (s) => out.push(s),
    where = [],
    WORD = 17,
    lowest = Math.min(28, ...p.bars.flatMap((b) => b.tune.filter((n) => !n.rest).map((n) => n.step))),
    drop = (28 - lowest) * 5,
    lyricY = 78 + drop,
    bassY = p.left ? 118 + drop : 0,
    tall = (p.left ? 178 : 100) + 42 + drop
  const line = (x1, y1, x2, y2, w = 1.1) =>
    `<path d="M${r1(x1)} ${r1(y1)}L${r1(x2)} ${r1(y2)}" stroke-width="${w}"/>`
  const sign = (name, x, y) => {
    const [ch, h] = SIGNS[name],
      g = ink.sign(ch, h)
    return `<text class="sign" x="${r1(x + g.dx)}" y="${r1(y + g.dy)}" font-size="${r1(g.size)}">${ch}</text>`
  }
  const text = (s, x, y, size, more = '') =>
    `<text x="${r1(x)}" y="${r1(y)}" font-size="${size}" ${more}>${esc(s)}</text>`
  const lead = 46 + Math.abs(p.key) * 9.5,
    first = 34

  // Room for each bar: every moment gets space for its length, its word and its sharps or flats.
  const fixed = Object.fromEntries(
    (p.key > 0 ? FIFTHS.slice(0, p.key).split('') : FIFTHS.split('').reverse().slice(0, -p.key)).map(
      (l) => [l, Math.sign(p.key)],
    ),
  )
  for (const b of p.bars) {
    const seen = {},
      mark = (n, staff) => {
        const id = staff + n.step,
          was = seen[id] ?? fixed[n.l] ?? 0
        seen[id] = n.acc
        return was === n.acc ? null : n.acc > 0 ? 'sharp' : n.acc < 0 ? 'flat' : 'natural'
      }
    const held = (n) => b.tune[0] === n && p.bars[p.bars.indexOf(b) - 1]?.tune.at(-1)?.tie
    b.tune.forEach((n) => {
      if (!n.rest) n.mark = held(n) ? null : mark(n, 't')
    })
    b.hand.forEach((h) =>
      h.notes.forEach((n) => {
        n.mark = mark(n, 'b')
      }),
    )
    const times = [...new Set([...b.tune, ...b.hand, ...b.chords].map((e) => e.at))].sort(
      (x, y) => x - y,
    )
    b.slots = times.map((at, i) => {
      const n = b.tune.find((e) => e.at === at),
        h = b.hand.find((e) => e.at === at),
        dur = (times[i + 1] ?? b.to) - at,
        marks = n?.mark || h?.notes.some((x) => x.mark)
      return {
        at,
        before: 9 + (marks ? 13 : 0),
        size: 15 + 19 * Math.sqrt(dur),
        word: n?.word ? ink.width(n.word.replace(/-$/, ''), WORD) + (/-$/.test(n.word) ? 13 : 7) : 0,
        chord: b.chords.some((c) => c.at === at) ? 34 : 0,
      }
    })
    // A word is centered on its note, so neighbours share the space between them.
    b.slots.forEach((s, i) => {
      let j = i + 1,
        reach = 0
      while (b.slots[j] && !b.slots[j].word) reach += b.slots[j].before + b.slots[j++].size
      const need = s.word / 2 + (b.slots[j]?.word ?? 0) / 2 - reach
      s.size = Math.max(
        s.size,
        need - (b.slots[i + 1]?.before ?? 0),
        s.chord && i === b.slots.length - 1 ? 24 : 0,
      )
    })
    if (b.slots[0]) b.slots[0].before = Math.max(b.slots[0].before + 5, b.slots[0].word / 2 + 3)
    b.width = b.slots.reduce((a, s) => a + s.before + s.size, 0) + 4
  }
  const rows = [[]]
  let used = lead + first
  for (const b of p.bars) {
    if (rows.at(-1).length && used + b.width > W - pad * 2) {
      rows.push([])
      used = lead
    }
    rows.at(-1).push(b)
    used += b.width
  }
  if (rows.length > 1 && rows.at(-1).length === 1 && rows.at(-2).length > 2)
    rows.at(-1).unshift(rows.at(-2).pop())

  const top = o.title === false ? 34 : 102,
    H = top + rows.length * tall
  let told = ''
  if (o.title !== false)
    put(
      `<g class="head">${text(song.title.split(' (')[0], W / 2, 34, 25, 'text-anchor="middle" font-weight="700"')}${text(song.by, W - pad, 60, 13, 'text-anchor="end"')}${song.verses.length > 1 ? text(`Verse ${(o.verse ?? 0) + 1}`, pad, 60, 13) : ''}</g>`,
    )
  rows.forEach((row, ri) => {
    const y0 = top + ri * tall,
      x0 = pad,
      front = lead + (ri ? 0 : first),
      free = W - pad * 2 - front,
      natural = row.reduce((a, b) => a + b.width, 0),
      last = ri === rows.length - 1,
      grow = last && natural < free * 0.72 ? Math.min(1.25, free / natural) : free / natural,
      x1 = x0 + front + natural * grow,
      lines = []
    const Y = (step) => y0 + 20 - ((step - 34) * S) / 2,
      B = (step) => y0 + bassY + 20 - ((step - 22) * S) / 2
    for (let i = 0; i < 5; i++) {
      lines.push(line(x0, y0 + i * S, x1, y0 + i * S, 0.9))
      if (p.left) lines.push(line(x0, y0 + bassY + i * S, x1, y0 + bassY + i * S, 0.9))
    }
    const foot = p.left ? y0 + bassY + 40 : y0 + 40
    put(
      `<g class="row" data-row="${ri}"><rect class="wash" x="${x0 - 6}" y="${r1(y0 - 34)}" width="${r1(x1 - x0 + 12)}" height="${tall - 10}" rx="8"/><g class="staff">${lines.join('')}${line(x0, y0, x0, foot, 1.4)}</g>`,
    )
    put(sign('treble', x0 + 7, y0 + 57))
    if (p.left) put(sign('bass', x0 + 8, y0 + bassY + 33))
    for (let i = 0; i < Math.abs(p.key); i++) {
      const st = (p.key > 0 ? SHARPS : FLATS)[i],
        n = p.key > 0 ? 'sharp' : 'flat',
        low = p.key > 0 ? 13.5 : 6
      put(sign(n, x0 + 40 + i * 9.5, Y(st) + low))
      if (p.left) put(sign(n, x0 + 40 + i * 9.5, B(st - 14) + low))
    }
    if (!ri)
      for (const y of p.left ? [y0, y0 + bassY] : [y0])
        put(
          p.time
            .map((n, i) =>
              text(
                String(n),
                x0 + front - 17,
                y + 18.5 + i * 20,
                25,
                'text-anchor="middle" font-weight="700" class="time"',
              ),
            )
            .join(''),
        )
    let x = x0 + front,
      prev = null
    for (const b of row) {
      const start = x,
        xs = new Map()
      for (const s of b.slots) {
        x += s.before * grow
        xs.set(s.at, x)
        x += s.size * grow
      }
      x = start + b.width * grow
      for (const c of b.chords)
        if (c.name !== told || c === row[0].chords[0]) {
          told = c.name
          put(
            text(
              c.name,
              xs.get(c.at) - 5,
              y0 - 16,
              16,
              'class="chord" font-weight="700" letter-spacing="-0.3"',
            ),
          )
        }
      // Notes with tails join into beams inside one beat.
      const groups = []
      for (const n of b.tune) {
        const beat = Math.floor(
            (n.at - b.from + (b.pickup ? p.bar - (b.to - b.from) : 0)) / p.beat + 0.01,
          ),
          g = groups.at(-1)
        if (!n.rest && tailed(n) && g?.beam && g.beat === beat) g.notes.push(n)
        else groups.push({ beat, beam: !n.rest && tailed(n), notes: [n] })
      }
      for (const g of groups) {
        const up = g.notes.reduce((a, n) => a + (n.step ?? 34), 0) / g.notes.length < 34,
          joined = g.notes.length > 1,
          edge = joined
            ? up
              ? Math.min(...g.notes.map((n) => Y(n.step))) - 32
              : Math.max(...g.notes.map((n) => Y(n.step))) + 32
            : null,
          beams = []
        g.notes.forEach((n, gi) => {
          const nx = xs.get(n.at)
          if (n.rest) return put(restAt(n, nx, y0))
          const y = Y(n.step),
            sx = nx + (up ? 5.6 : -5.6),
            tip = edge ?? (up ? Math.min(y - 34, Y(34)) : Math.max(y + 34, Y(34)))
          n.x = nx
          n.y = y
          n.up = up
          n.low = up ? y + 5 : tip
          put(
            `<g class="n" data-i="${n.i}">${n.mark ? sign(n.mark, nx - 18, y + (n.mark === 'flat' ? 6 : 13.5)) : ''}${ledger(n.step, 28, 40, nx, Y)}${head(nx, y, n.dur)}${dotted(n.dur) ? dot(nx + 11, y - (mod(n.step, 2) ? 0 : 5)) : ''}${n.dur < 4 ? line(sx, y + (up ? -1.5 : 1.5), sx, tip, 1.5) : ''}${!joined && tailed(n) ? flags(sx, tip, up, n.dur < 0.5 ? 2 : 1) : ''}${n.word ? text(n.word.replace(/-$/, ''), nx, y0 + lyricY, WORD, 'text-anchor="middle" class="word"') : ''}</g>`,
          )
          if (n.word) {
            if (prev?.dash && nx - prev.x > 0) {
              const a = prev.x + prev.w / 2,
                z = nx - ink.width(n.word.replace(/-$/, ''), WORD) / 2
              if (z - a > 5)
                put(text('-', (a + z) / 2, y0 + lyricY, WORD, 'text-anchor="middle" class="word"'))
            }
            prev = { x: nx, w: ink.width(n.word.replace(/-$/, ''), WORD), dash: /-$/.test(n.word) }
          }
          if (joined && gi) {
            const q = g.notes[gi - 1],
              qx = xs.get(q.at) + (up ? 5.6 : -5.6),
              s = up ? 1 : -1
            beams.push(bar4(qx, sx, tip, s))
            if (q.dur < 0.5 && n.dur < 0.5) beams.push(bar4(qx, sx, tip + 7 * s, s))
            else if (n.dur < 0.5 && !(g.notes[gi + 1]?.dur < 0.5))
              beams.push(bar4(sx - 9, sx, tip + 7 * s, s))
            else if (q.dur < 0.5 && !(g.notes[gi - 2]?.dur < 0.5))
              beams.push(bar4(qx, qx + 9, tip + 7 * s, s))
          }
          where[n.i] ??= ri
        })
        put(beams.join(''))
      }
      const threes = b.tune.filter(three)
      for (let i = 0; i + 2 < threes.length; i += 3) put(bracket(threes.slice(i, i + 3)))
      b.tune.forEach((n, i) => {
        if (!n.tie) return
        const m = b.tune[i + 1]
        put(tie(n.x + 5, m ? xs.get(m.at) - 5 : x + 6, n.y, !n.up))
      })
      const back = p.bars[p.bars.indexOf(b) - 1]
      if (back && b === row[0] && back.tune.at(-1)?.tie && b.tune[0])
        put(tie(b.tune[0].x - 20, b.tune[0].x - 5, b.tune[0].y, !b.tune[0].up))
      for (const h of b.hand) {
        const hx = xs.get(h.at),
          ys = h.notes.map((n) => B(n.step)),
          high = Math.min(...ys),
          low = Math.max(...ys),
          up = (high + low) / 2 > B(22),
          sx = hx + (up ? 5.6 : -5.6)
        put(
          `<g class="hand">${h.notes.map((n, i) => `${n.mark ? sign(n.mark, hx - 18, ys[i] + (n.mark === 'flat' ? 6 : 13.5)) : ''}${ledger(n.step, 16, 28, hx, B)}${head(hx, ys[i], h.dur)}${dotted(h.dur) ? dot(hx + 11, ys[i] - (mod(n.step, 2) ? 0 : 5)) : ''}`).join('')}${h.dur < 4 ? line(sx, up ? low : high, sx, up ? high - 30 : low + 30, 1.5) : ''}${h.dur < 1 ? flags(sx, up ? high - 30 : low + 30, up, 1) : ''}</g>`,
        )
      }
      const fin = b === p.bars.at(-1),
        stop = (bx, w) => line(bx, y0, bx, foot, w)
      put(`<g class="staff">${fin ? stop(x - 6, 1.1) + stop(x - 1.5, 3.4) : stop(x, 1.1)}</g>`)
    }
    put('</g>')
  })

  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" class="sheet" viewBox="0 0 ${W} ${r1(H)}" role="img" aria-label="Sheet music for ${esc(song.title)}">${out.join('')}</svg>`,
    width: W,
    height: H,
    rows: rows.length,
    where,
    plan: p,
  }

  function restAt(n, x, y) {
    if (n.dur >= 4) return `<rect x="${r1(x - 6)}" y="${y + 10}" width="12" height="5"/>`
    if (n.dur >= 2)
      return `<rect x="${r1(x - 6)}" y="${y + 15}" width="12" height="5"/>${dotted(n.dur) ? dot(x + 11, y + 15) : ''}`
    return restSign(x - 4, y, n.dur) + (dotted(n.dur) ? dot(x + 9, y + 15) : '')
  }
}
// Rests shorter than a half are drawn by hand: Apple's symbol font has no sign for them.
const restSign = (x, y, d) =>
  d >= 1
    ? `<path class="fill rest" d="M${r1(x + 1)} ${y + 5}l8 9.500c-4.600 4.400-4 7 2.200 13.200c-6-1.800-9 1.800-3.600 7.800c-10-4-9.600-13.200-1-12l-7.200-8.600c5.200-4.200 5-6.600 1.600-9.900z"/>`
    : Array.from(
        { length: d >= 0.5 ? 1 : 2 },
        (_, i) =>
          `<path class="fill rest" d="M${r1(x + 1 - i * 2.4)} ${y + 13.5 + i * 10}a2.600 2.600 0 1 1 5 .8c2 .2 3.600-.9 4.600-2.900l1.300 .5l-4.800 ${17 - i * 6}h-1.700l3.700-13.200c-3 1.800-7.600 1.300-8.100-2.200z"/>`,
      ).join('')
const dotted = (d) => [6, 3, 1.5, 0.75].includes(d),
  dot = (x, y) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="1.9"/>`
const head = (x, y, d) =>
  d >= 4
    ? `<ellipse class="open" cx="${r1(x)}" cy="${r1(y)}" rx="7.2" ry="4.3" stroke-width="2.6"/>`
    : d >= 2
      ? `<ellipse class="open" cx="${r1(x)}" cy="${r1(y)}" rx="5.4" ry="3.7" stroke-width="2" transform="rotate(-22 ${r1(x)} ${r1(y)})"/>`
      : `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="6.3" ry="4.5" transform="rotate(-22 ${r1(x)} ${r1(y)})"/>`
const ledger = (step, low, high, x, Y) => {
  let s = ''
  for (let k = low; k >= step; k -= 2)
    s += `<path d="M${r1(x - 10.5)} ${r1(Y(k))}h21" stroke-width="1.1"/>`
  for (let k = high; k <= step; k += 2)
    s += `<path d="M${r1(x - 10.5)} ${r1(Y(k))}h21" stroke-width="1.1"/>`
  return s
}
const flags = (x, y, up, n) =>
  Array.from({ length: n }, (_, i) => {
    const s = up ? 1 : -1,
      a = y + i * 8 * s
    return `<path class="fill" d="M${r1(x)} ${r1(a)}c1 ${7 * s} 9 ${9 * s} 7 ${22 * s}c-0.500 ${-8 * s} -4 ${-11 * s} -7 ${-12 * s}z"/>`
  }).join('')
const bar4 = (a, z, y, s) =>
  `<path class="fill" d="M${r1(a - 0.7)} ${r1(y)}H${r1(z + 0.7)}v${4.6 * s}H${r1(a - 0.7)}z"/>`
const bracket = (g) => {
  const a = g[0].x - 7,
    z = g[2].x + 7,
    m = (a + z) / 2,
    y = Math.max(...g.map((n) => n.low)) + 7
  return `<path d="M${r1(a)} ${r1(y - 4)}V${r1(y)}H${r1(m - 7)}M${r1(m + 7)} ${r1(y)}H${r1(z)}V${r1(y - 4)}" stroke-width="1"/><text class="three" x="${r1(m)}" y="${r1(y + 4)}" font-size="11" font-style="italic" text-anchor="middle">3</text>`
}
const tie = (a, z, y, over) => {
  const s = over ? -1 : 1,
    m = (a + z) / 2,
    h = Math.min(11, 5 + (z - a) / 12)
  return `<path class="fill" d="M${r1(a)} ${r1(y + 7 * s)}Q${r1(m)} ${r1(y + (7 + h) * s)} ${r1(z)} ${r1(y + 7 * s)}Q${r1(m)} ${r1(y + (5 + h) * s)} ${r1(a)} ${r1(y + 7 * s)}z"/>`
}

// On a page: measure with the real fonts, then draw. at(i) lights note i of the tune and keeps its line in view.
export const STYLE = `.sheet{display:block;width:100%;height:auto;background:#fffaf0;color:#23110f;fill:currentColor;font-family:${TEXT_FONT}}.sheet path{stroke:currentColor;fill:none}.sheet .fill{fill:currentColor;stroke:none}.sheet .open{fill:none;stroke:currentColor}.sheet .sign{font-family:${SIGN_FONT}}.sheet .staff{color:#6d5a50}.sheet .chord{fill:#8a1325}.sheet .wash{fill:transparent}.sheet .row.now .wash{fill:#f0c06933}.sheet .n.now{color:#c01830;fill:#c01830}.sheet .n.now .word{font-weight:700}`
let brush = null
const real = {
  width(text, size) {
    brush ??= document.createElement('canvas').getContext('2d')
    brush.font = `${size}px ${TEXT_FONT}`
    return brush.measureText(text).width
  },
  sign(ch, h) {
    brush ??= document.createElement('canvas').getContext('2d')
    brush.font = `100px ${SIGN_FONT}`
    const m = brush.measureText(ch),
      tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || 100,
      size = (100 * h) / tall
    return {
      size,
      dx: (m.actualBoundingBoxLeft * size) / 100,
      dy: (-m.actualBoundingBoxDescent * size) / 100,
    }
  },
}
export function score(song, o = {}) {
  const made = engrave(song, o, real),
    el = document.createElement('div')
  el.className = 'sheet-box'
  el.innerHTML = `<style>${STYLE}</style>${made.svg}`
  let lit = -1,
    row = -1
  return {
    el,
    rows: made.rows,
    at(i) {
      if (i === lit) return
      lit = i
      el.querySelectorAll('.n.now').forEach((x) => x.classList.remove('now'))
      if (i < 0) return
      el.querySelectorAll(`.n[data-i="${i}"]`).forEach((x) => x.classList.add('now'))
      const r = made.where[i]
      if (r === undefined || r === row) return
      row = r
      el.querySelectorAll('.row').forEach((x) => x.classList.toggle('now', +x.dataset.row === r))
      el.querySelector(`.row[data-row="${r}"]`)?.scrollIntoView({
        block: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      })
    },
  }
}
