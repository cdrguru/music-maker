// Memories someone kept. A scene is worked out from their words, so what is stored is the words, the scene as it was read, and how they left it. It stays in this browser.
import { MADE } from './make.js'
import { find } from './lessons.js'
import { percent } from './song.js'

const MOST = 40
// How a scene was left: who was sent out, who was turned up or down or asked in, the key and the speed.
export function hands(plan, arr) {
  const there = new Set(arr.tracks.filter((t) => !t.mute).map((t) => t.id)),
    core = ['made-lead', 'made-second', 'made-backing', ...Object.keys(plan.band)],
    levels = {}
  for (const t of arr.tracks)
    if (!t.mute) {
      const p = percent(arr, t)
      if (p !== 100 || !core.includes(t.id)) levels[t.id] = p
    }
  return { out: core.filter((id) => !there.has(id)), levels, shift: arr.shift ?? 0, bpm: arr.bpm }
}
export function pack({ scene, now, plan, arr }, at = Date.now()) {
  const { guess, ...rest } = scene,
    { have, ...g } = guess ?? {}
  return {
    v: 1,
    id: `m${at}`,
    at,
    title: scene.title,
    text: scene.text,
    scene: structuredClone({ ...rest, guess: guess ? { ...g, song: have?.title ?? null } : null }),
    now: { ...now },
    left: plan ? hands(plan, arr) : null,
  }
}
// Null when it cannot be trusted. Then the words are read again.
export function unpack(r) {
  try {
    if (
      r.v !== 1 ||
      !MADE[r.scene.music.style] ||
      !r.scene.look.lights.length ||
      !r.scene.look.parts.length ||
      (r.left && !(Array.isArray(r.left.out) && r.left.bpm >= 50 && r.left.bpm <= 200))
    )
      return null
    const scene = structuredClone(r.scene)
    if (scene.guess) {
      const { song, ...g } = scene.guess
      scene.guess = song ? { ...g, have: find(song) } : g
    }
    return { scene, now: { ...r.now }, left: r.left }
  } catch {
    return null
  }
}
export function add(list, r) {
  const rest = list.filter((x) => x.id !== r.id)
  if (rest.length >= MOST)
    throw Error('That is forty memories, which is all I can hold. Remove one first.')
  return [r, ...rest]
}
const SMALL = new Set(
    'the and our out one that this with from about memory memories open show play back scene kept saved'.split(
      ' ',
    ),
  ),
  words = (t) =>
    String(t ?? '')
      .toLowerCase()
      .replace(/[\u2018\u2019']/g, '')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !SMALL.has(w))
      .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w))
export function findKept(list, text) {
  const want = words(text)
  let best = null,
    top = 0
  for (const r of list) {
    const has = new Set(words(`${r.text} ${r.title}`)),
      n = want.filter((w) => has.has(w)).length
    if (n > top) {
      top = n
      best = r
    }
  }
  return best
}
