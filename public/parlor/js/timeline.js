// The song scrolling under a fixed line. Notes ahead wear their part's color, sounding notes are white, past ones fade.
import { fit } from './orb.js'
import { audible } from '../../js/session.js'
import { PARTS, LAYER_COLORS } from './parts.js'
import { isLayer } from './song.js'
export const colorFor = (t) =>
  isLayer(t) ? LAYER_COLORS[(t.number - 1) % LAYER_COLORS.length] : PARTS[t.id].color
const LANE = { 36: 0, 35: 0, 38: 1, 37: 1, 39: 1, 42: 2, 44: 2, 46: 2, 51: 3, 49: 3 }
export class Timeline {
  constructor(canvas) {
    this.canvas = canvas
  }
  draw({ arr, beat, origin, live, now }) {
    const [g, w, h] = fit(this.canvas),
      bpb = arr.bpb,
      px = Math.max(26, w / (bpb * 4)),
      mid = Math.round(w * 0.5),
      L = arr.bars * bpb,
      x = (b) => mid + (b - beat) * px,
      from = Math.max(beat - mid / px, now === null ? 0 : -Infinity),
      to = beat + (w - mid) / px
    const top = 18,
      low = h - 20,
      y = (p) => low - 3 - ((Math.max(33, Math.min(93, p)) - 33) / 60) * (low - top - 6)
    g.font = '600 12px "DM Sans", sans-serif'
    g.textBaseline = 'top'
    for (let b = Math.ceil(from); b <= to; b++) {
      const k = (((b - origin) % bpb) + bpb) % bpb,
        X = Math.round(x(b)) + 0.5
      if (b < origin && now === null) continue
      g.strokeStyle = k ? 'rgba(255,240,225,.06)' : 'rgba(255,240,225,.2)'
      const bar = Math.floor((b - origin) / bpb),
        n = ((bar % arr.bars) + arr.bars) % arr.bars
      if (!k && !n) g.strokeStyle = 'rgba(255,240,225,.55)'
      g.beginPath()
      g.moveTo(X, k ? 14 : 0)
      g.lineTo(X, h)
      g.stroke()
      if (!k && b >= origin) {
        g.fillStyle = n ? '#b3a698' : '#f3ece2'
        g.fillText(n + 1, X + 5, 3)
      }
    }
    const on = new Set(audible(arr).tracks.map((t) => t.id))
    for (let k = Math.max(0, Math.floor((from - origin) / L) - 1); origin + k * L < to; k++) {
      const sec = arr.form?.length ? arr.form[k % arr.form.length] : null
      if (arr.song && k >= arr.form.length) break
      for (const t of arr.tracks) {
        const playing = on.has(t.id) && (!sec || sec.parts.includes(t.id)),
          color = colorFor(t),
          drums = t.role === 'drums'
        for (const n of t.notes) {
          const s = origin + k * L + n.start,
            e = s + n.dur
          if (e < from || s > to) continue
          const past = e < beat,
            hot = now !== null && playing && s <= beat && e > beat
          g.globalAlpha = !playing ? 0.16 : past ? 0.32 : hot ? 1 : 0.85
          g.fillStyle = !playing
            ? '#cfc4b8'
            : hot || (drums && Math.abs(s - beat) < 0.12)
              ? '#fff'
              : color
          if (drums) {
            const lane = LANE[n.pitch] ?? 1
            g.fillRect(x(s), h - 5 - lane * 4.5, 3, 3)
          } else g.fillRect(x(s), y(n.pitch), Math.max(2, n.dur * px - 1.5), 3)
        }
      }
    }
    for (const n of live) {
      const e = n.end ?? beat
      if (e < from || n.start > to) continue
      g.globalAlpha = n.end === null ? 1 : 0.5
      g.fillStyle = '#fff4e2'
      g.fillRect(x(n.start), y(n.pitch) - 1, Math.max(3, (e - n.start) * px), 4)
    }
    g.globalAlpha = 1
    g.fillStyle = '#fff'
    g.fillRect(mid - 1, 0, 2, h)
  }
}
