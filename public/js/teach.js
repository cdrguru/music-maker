// Lessons: the passage, fingering, what the notes are doing, and how the player's turn compared.
import { degreeOf, noteName, chordAt, mod } from './theory.js'
import { DRUM_NAME, INSTRUMENTS } from './catalog.js'
import { label } from './session.js'

export function passage(arr, { track, chord_number, from_bar, to_bar }) {
  const parts = arr.tracks
  if (!parts.length) throw Error('There is no band part to show yet.')
  const t = track
    ? parts.find((x) => x.id === track)
    : (parts.find((x) => x.role === 'bass') ?? parts.find((x) => x.role !== 'drums') ?? parts[0])
  if (!t) throw Error(`There is no part "${track}". Parts: ${parts.map((x) => x.id).join(', ')}.`)
  let from,
    len,
    chord = null
  const chords = arr.harmony.chords
  if (chord_number !== undefined && chord_number !== null) {
    chord = chords[chord_number - 1]
    if (!Number.isInteger(chord_number) || !chord)
      throw Error(`There are ${chords.length} chords in this take.`)
    from = chord.start
    len = chord.dur
  } else {
    const a = from_bar ?? 1,
      z = to_bar ?? a
    if (![a, z].every(Number.isInteger) || a < 1 || z > arr.bars || z < a)
      throw Error(`Bars run from 1 to ${arr.bars}.`)
    from = (a - 1) * arr.bpb
    len = (z - a + 1) * arr.bpb
  }
  const notes = t.notes.filter((n) => n.start >= from - 0.02 && n.start < from + len - 0.02)
  if (!notes.length) throw Error(`${label(t)} rests there. Pick another chord or part.`)
  return { track: t, from, len, chord: chord ?? chordAt(chords, from), chord_number, notes }
}

// Fingers for one hand: 1 is the thumb. A small search over stretches, crossings and weak fingers.
export function fingering(notes, hand) {
  const groups = []
  for (const n of [...notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch)) {
    const g = groups.at(-1)
    if (g && Math.abs(g[0].start - n.start) < 0.06) g.push(n)
    else groups.push([n])
  }
  const out = new Map(),
    flip = hand === 'left' ? -1 : 1
  if (groups.some((g) => g.length > 1)) {
    for (const g of groups) {
      const sets = { 1: [2], 2: [1, 5], 3: [1, 3, 5], 4: [1, 2, 3, 5], 5: [1, 2, 3, 4, 5] }[
        Math.min(5, g.length)
      ]
      const f = hand === 'left' ? [...sets].reverse() : sets
      g.slice(0, 5).forEach((n, i) => out.set(n.id, f[i]))
    }
    return out
  }
  const seq = groups.map((g) => g[0])
  const step = (a, fa, b, fb) => {
    const d = (b - a) * flip,
      f = fb - fa
    if (d === 0) return fa === fb ? 0 : 3
    if (fa === fb) return 5 + Math.abs(d) * 0.1
    if (Math.sign(d) === Math.sign(f)) {
      const span = Math.abs(d),
        ideal = Math.abs(f) * 2,
        reach = Math.abs(f) * (fa === 1 || fb === 1 ? 3.4 : 2.4)
      return Math.abs(span - ideal) * 0.35 + (span > reach ? (span - reach) * 1.6 : 0)
    }
    return fa === 1 || fb === 1 ? 2.5 + Math.abs(d) * 0.5 : 9 // only the thumb crosses
  }
  let cost = [1, 2, 3, 4, 5].map((f) => (f === 4 ? 0.4 : 0)),
    back = []
  for (let i = 1; i < seq.length; i++) {
    const row = [],
      from = []
    for (let f = 1; f <= 5; f++) {
      let b = Infinity,
        at = 0
      for (let g = 1; g <= 5; g++) {
        const c = cost[g - 1] + step(seq[i - 1].pitch, g, seq[i].pitch, f)
        if (c < b) {
          b = c
          at = g
        }
      }
      row.push(
        b +
          (f === 4 ? 0.25 : 0) +
          (f === 1 && [1, 3, 6, 8, 10].includes(mod(seq[i].pitch, 12)) ? 0.6 : 0),
      )
      from.push(at)
    }
    cost = row
    back.push(from)
  }
  let f = cost.indexOf(Math.min(...cost)) + 1
  for (let i = seq.length - 1; i >= 0; i--) {
    out.set(seq[i].id, f)
    if (i) f = back[i - 1][f - 1]
  }
  return out
}

export function facts(arr, p) {
  const chords = arr.harmony.chords,
    i = chords.indexOf(p.chord),
    next = chords[(i + 1) % chords.length]
  const drums = p.track.role === 'drums',
    flats = arr.harmony.key?.flats ?? true
  return {
    part: INSTRUMENTS[p.track.instrument].name,
    role: p.track.role,
    chord: p.chord?.name ?? null,
    chord_number: i + 1 || null,
    next_chord: next?.name ?? null,
    notes: p.notes.map((n) => {
      const c = chordAt(chords, Math.max(0, n.start)) ?? p.chord
      const beat = +(mod(n.start, arr.bpb) + 1).toFixed(2)
      if (drums) return { note: DRUM_NAME[n.pitch], beat }
      const inChord = c?.pcs.includes(mod(n.pitch, 12))
      const gap = next && next.root !== null ? mod(next.root - n.pitch + 6, 12) - 6 : null
      return {
        note: noteName(n.pitch, flats),
        beat,
        role: inChord
          ? `${degreeOf(n.pitch, c)} of ${c.name}`
          : gap !== null && Math.abs(gap) <= 2 && gap !== 0
            ? `approach note, ${Math.abs(gap) === 1 ? 'a half step' : 'a whole step'} ${gap > 0 ? 'below' : 'above'} the root of ${next.name}`
            : c?.root != null
              ? `${degreeOf(n.pitch, c)} (outside ${c.name})`
              : 'free note',
      }
    }),
  }
}
export function explain(f) {
  if (f.role === 'drums') {
    const names = [...new Set(f.notes.map((n) => n.note))]
    return `That is ${names.join(', ')}. ${names.includes('foot hat') ? 'The foot hat sits on two and four, which is what makes it feel like jazz.' : 'The kick marks the strong beats so you can float over them.'}`
  }
  const n = f.notes,
    name = (x) => x.note.replace(/-?\d+$/, '')
  const say = n.slice(0, 5).map(name).join(', ')
  const ap = n.find((x) => x.role.startsWith('approach'))
  if (ap)
    return `Over ${f.chord} I played ${say}. The ${name(ap)} is the choice to notice: it is ${ap.role.replace('approach note, ', '')}, so your ear expects the next chord.`
  const root = n.find((x) => x.role.startsWith('root')),
    other = n.find((x) => !x.role.startsWith('root'))
  if (root && other)
    return `Over ${f.chord} I played ${say}. ${name(root)} is the root, which tells you where the chord sits, and ${name(other)} is the ${other.role.split(' of ')[0]}, which keeps it moving without crowding you.`
  return `Over ${f.chord ?? 'this passage'} I played ${say}. ${f.role === 'strings' ? 'Each voice moves as little as possible to the next chord, so it sounds smooth.' : 'It stays on the strong note so you have room.'}`
}
// Reject an explanation that names a note the part did not play (chord names and the next root are fine).
export function truthful(text, f) {
  const base = (s) => s.replace(/-?\d+$/, '')
  const flat = { 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb' },
    norm = (s) => {
      const x = s.replace('♯', '#').replace('♭', 'b')
      return flat[x] ?? x
    }
  const ok = new Set([
    ...f.notes.map((n) => norm(base(n.note))),
    ...[f.chord, f.next_chord].filter(Boolean).map((c) => norm(/^[A-G][#b]?/.exec(c)?.[0] ?? '')),
  ])
  const seen = [
    ...text.matchAll(
      /\b([B-G]|A(?=[#b♯♭])|A(?=\s*(?:\d|,|is|to|and|on|then|minor|major|natural|flat|sharp)))([#b♯♭]|[ -](?:flat|sharp)\b)?(?![a-z'])/g,
    ),
  ].map((m) =>
    norm(m[1] + (/(flat|b|♭)/.test(m[2] ?? '') ? 'b' : /(sharp|#|♯)/.test(m[2] ?? '') ? '#' : '')),
  )
  return seen.every((s) => ok.has(s))
}

export function compare(target, played, { from, bpm, anyOctave = true, flats = true }) {
  const secs = (b) => (b * 60) / bpm
  const left = played.map((n) => ({ ...n, used: false })),
    rows = []
  for (const t of target) {
    const at = t.start - from
    let best = null
    for (const p of left)
      if (
        !p.used &&
        (p.pitch === t.pitch || (anyOctave && mod(p.pitch - t.pitch, 12) === 0)) &&
        Math.abs(p.start - at) < 0.75 &&
        (!best || Math.abs(p.start - at) < Math.abs(best.start - at))
      )
        best = p
    if (best) best.used = true
    rows.push({
      id: t.id,
      pitch: t.pitch,
      hit: !!best,
      octave: best ? (best.pitch - t.pitch) / 12 : 0,
      ms: best ? Math.round(secs(best.start - at) * 1000) : null,
    })
  }
  const hits = rows.filter((r) => r.hit),
    extra = left.filter((p) => !p.used)
  const avg = hits.length ? Math.round(hits.reduce((a, r) => a + r.ms, 0) / hits.length) : 0
  let text
  if (!played.length)
    text = 'I did not hear any notes that time. Listen once more, then it is your turn again.'
  else {
    text = `You got ${hits.length} of ${rows.length} notes.`
    const missed = rows.filter((r) => !r.hit)
    if (missed.length)
      text += ` Missing ${missed
        .slice(0, 3)
        .map((r) => noteName(r.pitch, flats).replace(/-?\d+$/, ''))
        .join(', ')}.`
    if (extra.length)
      text += ` ${extra.length} extra: ${[...new Set(extra.slice(0, 3).map((p) => noteName(p.pitch, flats).replace(/-?\d+$/, '')))].join(', ')}.`
    if (hits.length)
      text +=
        Math.abs(avg) < 45
          ? ' Your timing was right with it.'
          : ` You were about ${Math.abs(avg)} milliseconds ${avg > 0 ? 'late' : 'early'}.`
    if (!missed.length && !extra.length && Math.abs(avg) < 90) text += ' That is it.'
  }
  return { hits: hits.length, total: rows.length, extra: extra.length, averageMs: avg, rows, text }
}
