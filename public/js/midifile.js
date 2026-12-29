// Standard MIDI files, one per part (or all parts as a format 1 file).
const PPQ = 480
const vlq = (n) => {
  const b = [n & 127]
  while ((n >>= 7)) b.unshift((n & 127) | 128)
  return b
}
const str = (s) => [...new TextEncoder().encode(s)]
const chunk = (id, d) => [
  ...str(id),
  (d.length >>> 24) & 255,
  (d.length >>> 16) & 255,
  (d.length >>> 8) & 255,
  d.length & 255,
  ...d,
]
const PROGRAM = {
  piano: 0,
  electric_piano: 4,
  upright_bass: 32,
  electric_bass: 33,
  fretless_bass: 35,
  nylon_guitar: 24,
  steel_guitar: 25,
  strings: 48,
  organ: 19,
  flute: 73,
  clarinet: 71,
}

function track(events, name) {
  const all = [{ t: 0, o: -1, d: [255, 3, ...vlq(str(name).length), ...str(name)] }, ...events].sort(
    (a, b) => a.t - b.t || a.o - b.o,
  )
  const out = []
  let last = 0
  for (const e of all) {
    out.push(...vlq(e.t - last), ...e.d)
    last = e.t
  }
  return chunk('MTrk', [...out, 0, 255, 47, 0])
}
const head = (bpm, bpb) => {
  const u = Math.round(6e7 / bpm)
  return [
    { t: 0, o: 0, d: [255, 81, 3, (u >> 16) & 255, (u >> 8) & 255, u & 255] },
    { t: 0, o: 0, d: [255, 88, 4, bpb, 2, 24, 8] },
  ]
}

export function partEvents(part, ch) {
  const ev = []
  if (PROGRAM[part.instrument] !== undefined)
    ev.push({ t: 0, o: 0, d: [0xc0 | ch, PROGRAM[part.instrument]] })
  for (const p of part.pedal ?? [])
    ev.push({ t: Math.max(0, Math.round(p.beat * PPQ)), o: 1, d: [0xb0 | ch, 64, p.down ? 127 : 0] })
  for (const n of part.notes) {
    const a = Math.max(0, Math.round(n.start * PPQ)),
      z = Math.max(a + 1, Math.round((n.start + n.dur) * PPQ))
    const pitch = part.drums && n.pitch === 40 ? 38 : n.pitch
    ev.push({ t: a, o: 3, d: [0x90 | ch, pitch, n.vel] }, { t: z, o: 2, d: [0x80 | ch, pitch, 0] })
  }
  return ev
}
export function writeMidi(parts, { bpm, bpb }) {
  const body = parts.map((p, i) => {
    const ch = p.drums ? 9 : i >= 9 ? i + 1 : i
    return track(partEvents(p, ch), p.name)
  })
  const tempo = track(head(bpm, bpb), 'Tempo')
  return new Uint8Array([
    ...chunk('MThd', [0, 1, 0, body.length + 1, PPQ >> 8, PPQ & 255]),
    ...tempo,
    ...body.flat(),
  ])
}
// Enough of a reader to check exports.
export function readMidi(bytes) {
  let i = 0
  const u32 = () => ((bytes[i++] << 24) | (bytes[i++] << 16) | (bytes[i++] << 8) | bytes[i++]) >>> 0
  const tag = () => String.fromCharCode(bytes[i++], bytes[i++], bytes[i++], bytes[i++])
  if (tag() !== 'MThd') throw Error('not midi')
  u32()
  i += 2
  const n = (bytes[i++] << 8) | bytes[i++],
    ppq = (bytes[i++] << 8) | bytes[i++]
  const out = { ppq, bpm: null, tracks: [] }
  for (let k = 0; k < n; k++) {
    if (tag() !== 'MTrk') throw Error('bad track')
    const end = u32() + i,
      tr = { name: '', notes: [], pedal: [], channel: null },
      open = new Map()
    let t = 0
    const v = () => {
      let x = 0,
        b
      do {
        b = bytes[i++]
        x = (x << 7) | (b & 127)
      } while (b & 128)
      return x
    }
    while (i < end) {
      t += v()
      const s = bytes[i++]
      if (s === 255) {
        const ty = bytes[i++],
          len = v(),
          d = bytes.slice(i, i + len)
        i += len
        if (ty === 3) tr.name = new TextDecoder().decode(d)
        if (ty === 81) out.bpm = 6e7 / ((d[0] << 16) | (d[1] << 8) | d[2])
      } else {
        const c = s >> 4,
          a = bytes[i++],
          b = c === 12 ? 0 : bytes[i++]
        tr.channel = s & 15
        if (c === 9 && b) open.set(a, { start: t / ppq, pitch: a, vel: b })
        else if (c === 8 || c === 9) {
          const o = open.get(a)
          if (o) {
            tr.notes.push({ ...o, dur: t / ppq - o.start })
            open.delete(a)
          }
        } else if (c === 11 && a === 64) tr.pedal.push({ beat: t / ppq, down: b >= 64 })
      }
    }
    out.tracks.push(tr)
  }
  return out
}
