// The Gift Maker: a card with words, a picture or a video, and music, made in four short steps.
// Drafts stay in this browser. Nothing leaves it until the person presses Save or Share.
// The words are put together from the lines below. They say what the person chose to say, and never claim to know anything about who the card is for.
import { carolTime } from './lessons.js'

const OCCASIONS = [
  ['christmas', 'Christmas', 'Merry Christmas', 'christmas'],
  ['birthday', 'Birthday', 'Happy Birthday', 'upbeat'],
  ['anniversary', 'Anniversary', 'Happy Anniversary', 'waltz'],
  ['thanks', 'Thank you', 'Thank You', 'cozy'],
  ['thinking', 'Thinking of you', 'Thinking of You', 'folk'],
  ['because', 'Just because', 'Just Because', 'cozy'],
]
const FEELINGS = [
  ['love', 'I love you'],
  ['thankful', 'I am thankful'],
  ['proud', 'I am proud of you'],
  ['miss', 'I miss you'],
  ['fun', 'Make them laugh'],
]
const KINDS = [
  ['poem', 'A poem'],
  ['song', 'Song words'],
  ['own', 'My own words'],
]
const MUSIC = [
  ['christmas', 'Christmas'],
  ['cozy', 'Cozy'],
  ['upbeat', 'Cheerful'],
  ['waltz', 'A waltz'],
  ['jazzy', 'Jazzy'],
  ['lullaby', 'Gentle'],
]
export const CHOICES = {
  occasions: OCCASIONS.map((o) => o[0]),
  feelings: FEELINGS.map((f) => f[0]),
  kinds: KINDS.map((k) => k[0]),
}
const occasion = (id) => OCCASIONS.find((o) => o[0] === id) ?? OCCASIONS[5]

const OPEN = {
  christmas: [
    [
      'The lights are low, the night is still,',
      'A candle on the windowsill.',
      'Of all the gifts beneath the tree,',
      'This one is small, and comes from me.',
    ],
    [
      'The year is nearly at its end,',
      'And here is something I can send:',
      'A little music, warm and bright,',
      'To keep you company tonight.',
    ],
  ],
  birthday: [
    [
      'Another candle, one more year,',
      'A good excuse to gather near.',
      'So close your eyes and make it good,',
      'And wish for everything you should.',
    ],
    [
      'Today the calendar got it right',
      'And put your name up in the light.',
      'So here is music, here is cake,',
      'And here is one more wish to make.',
    ],
  ],
  anniversary: [
    [
      'Some years go quickly, some go slow.',
      'They leave a light on as they go.',
      'So here is a toast, in ink and rhyme,',
      'To all that two can build with time.',
    ],
    [
      'A day to pour a glass and say',
      'How good it is, this ordinary day.',
      'The years go round, the band plays on,',
      'And here you are, still singing along.',
    ],
  ],
  thanks: [
    [
      'I looked for words the whole day through,',
      'And most of them came back to you.',
      'The plainest ones still say it best:',
      'Thank you. And thank you for the rest.',
    ],
    [
      'Some things are easy to forget.',
      'This is not one of those, not yet.',
      'So here it is, in black and white:',
      'A thank you, and I meant to write.',
    ],
  ],
  thinking: [
    [
      'No special date, no grand event,',
      'Just something that I should have sent.',
      'You crossed my mind, the way you do,',
      'And so I wrote it down for you.',
    ],
    [
      'A tune came on, a quiet one,',
      'Around the setting of the sun.',
      'I thought of you, and thought it through,',
      'And here it is, from me to you.',
    ],
  ],
  because: [
    [
      'There is no reason on the card.',
      'The reason is not very hard.',
      'I had a minute and a pen,',
      'And thought of you, and then again.',
    ],
    [
      'It is not a day for cards, I know.',
      'I liked this one, and told it so.',
      'It wanted somewhere good to be,',
      'So here it is, to you from me.',
    ],
  ],
}
const HEART = {
  love: [
    [
      'For all the days, the loud, the small,',
      'I would choose you first among them all.',
      'And if you wonder, now you know:',
      'I love you, {name}. I told you so.',
    ],
    [
      'The world is wide and turning fast,',
      'But love is the part that is built to last.',
      'So keep this, {name}, where you can see,',
      'With all the love there is in me.',
    ],
  ],
  thankful: [
    [
      'For every kindness, big or small,',
      'I have not thanked you for them all.',
      'So take this, {name}, and know it is true:',
      'I am very glad that there is you.',
    ],
    [
      'A thank you is a little thing',
      'To carry all I meant to bring.',
      'But here it is, and through and through,',
      'I am grateful, {name}, to have you.',
    ],
  ],
  proud: [
    [
      'Wherever you are headed next,',
      'Let this be underlined in the text:',
      'I am proud of you, {name}, it is true,',
      'Of all you are and all you do.',
    ],
    [
      'If I could put it up in lights,',
      'I would leave them on for several nights:',
      'So proud of you, {name}. There, it is said.',
      'Now let it go straight to your head.',
    ],
  ],
  miss: [
    [
      'The day goes by, I hum a tune,',
      'And hope that I will see you soon.',
      'Until I do, {name}, keep this near:',
      'A little bit of me is here.',
    ],
    [
      'If songs could travel, this one would.',
      'I would send myself, too, if I could.',
      'Until then, {name}, press Play and see:',
      'It is nearly like a visit from me.',
    ],
  ],
  fun: [
    [
      'This card has music, words and cheer,',
      'But sadly no dessert in here.',
      'So laugh out loud and dance off key,',
      'And save a slice of cake for me.',
    ],
    [
      'I rhymed this, {name}, all on my own.',
      'The neighbors asked me to use the phone.',
      'So if it makes you laugh or groan,',
      'It worked, and you were not alone.',
    ],
  ],
}
const CHORUS = {
  love: [
    'Oh {name}, this one is for you,',
    'Every single word is true.',
    'Sing it high or sing it low,',
    'I love you, and I want you to know.',
  ],
  thankful: [
    'Thank you, {name}, thank you still,',
    'I always have, I always will.',
    'Sing it soft or sing it strong,',
    'Thank you is the whole of the song.',
  ],
  proud: [
    'Hey now, {name}, take a bow,',
    'I am as proud as I know how.',
    'Hear the band and hear the bell,',
    'Take a bow, and take it well.',
  ],
  miss: [
    'Oh {name}, sing along with me,',
    'Wherever you may chance to be.',
    'Same old moon and same old tune,',
    'And I will see you, see you soon.',
  ],
  fun: [
    'Oh {name}, clap along in time,',
    'Never mind about the rhyme.',
    'If you do not know the words,',
    'La la la, just like the birds.',
  ],
}
const named = (lines, name) => lines.join('\n').replaceAll('{name}', name || 'my dear')
// The same choices and the same number always give the same words. The next number gives the next ones.
export function write({ occasion: o, feeling, kind, to }, n = 0) {
  if (kind === 'own') return ''
  const open = OPEN[o] ?? OPEN.because,
    heart = HEART[feeling] ?? HEART.love,
    name = (to ?? '').trim(),
    a = named(open[n % open.length], name),
    b = named(heart[Math.floor(n / 2 + n) % heart.length], name)
  if (kind !== 'song') return `${a}\n\n${b}`
  const chorus = `Chorus\n${named(CHORUS[feeling] ?? CHORUS.love, name)}`
  return `${a}\n\n${chorus}\n\n${b}\n\n${chorus}`
}

// The card itself. The preview and the saved file are built by the same function, so what is previewed is what is sent.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const ART = {
  christmas:
    '<path d="M32 6l5.200 15.200 16 .3-12.800 9.700 4.700 15.300L32 37.300l-13.100 9.200 4.700-15.300-12.800-9.700 16-.3z"/><path d="M32 52v6M22 54l-2 4M42 54l2 4"/>',
  birthday:
    '<path d="M32 5c4 5 4.500 7.500 0 11-4.500-3.500-4-6 0-11zM32 16v8M14 58V36a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v22M9 58h46M14 43c4.500 4 7.500 4 12 0 4.500 4 7.500 4 12 0 4.500 4 7.500 4 12 0M28 24h8v8h-8z"/>',
  anniversary:
    '<circle cx="24" cy="36" r="14"/><circle cx="40" cy="36" r="14"/><path d="M36 12l4 6 4-6-2.500-4h-3z"/>',
  thanks:
    '<path d="M32 54C12 40 9 30 12 22c3.500-8.500 15-9 20 1 5-10 16.500-9.500 20-1 3 8 0 18-20 32z"/>',
  thinking:
    '<path d="M42 44A21 21 0 1 1 27 10a17 17 0 0 0 22 25 21 21 0 0 1-7 9z"/><path d="M48 12v8M44 16h8"/>',
  because: '<path d="M24 48V16l24-6v32"/><circle cx="18" cy="48" r="6"/><circle cx="42" cy="42" r="6"/>',
}
export const CARD_CSS = `
.g-stage { box-sizing: border-box; min-height: 100%; padding: 26px 14px 34px; display: grid; justify-items: center; align-items: start; background: radial-gradient(ellipse 100% 60% at 50% 0, #a02a36 0, #4c121c 46%, #17080a 100%); color: #2b0d12; font: 18px/1.62 Georgia, 'Times New Roman', serif }
.g-card { box-sizing: border-box; width: 100%; max-width: 580px; padding: 18px; border-radius: 10px; box-shadow: 0 0 80px #ffcf7a4d, 0 20px 44px #000b; --bulb: radial-gradient(circle, #fff3cf 0 2.500px, #f0b552 3.500px, #f0b55200 6px); background: var(--bulb) 0 0 / 22px 18px round no-repeat, var(--bulb) 0 100% / 22px 18px round no-repeat, var(--bulb) 0 0 / 18px 22px no-repeat round, var(--bulb) 100% 0 / 18px 22px no-repeat round, #7d1020 }
.g-in { background: #f6e8c9 radial-gradient(ellipse at 50% 0, #fff6df 0, #f6e8c900 62%); border: 1px solid #b8862f; outline: 1px solid #b8862f; outline-offset: -7px; border-radius: 4px; padding: 28px 24px 26px; text-align: center }
.g-art { width: 54px; height: 54px; fill: none; stroke: #b07a22; stroke-width: 2.200; stroke-linecap: round; stroke-linejoin: round; display: block; margin: 0 auto 6px }
.g-in h1 { margin: 0; font: 400 clamp(32px, 8.500vw, 48px)/1.12 Limelight, 'Libre Baskerville', Georgia, serif; color: #9c1428; overflow-wrap: anywhere }
.g-in .g-to { margin: 6px 0 0; font-size: 21px; font-style: italic; color: #6b3a26; overflow-wrap: anywhere }
.g-in img, .g-in video { display: block; box-sizing: border-box; max-width: 100%; max-height: 460px; margin: 22px auto 0; border: 6px solid #fffaf0; outline: 1px solid #c79b4a; box-shadow: 0 8px 22px #2b0d1259 } .g-in video { width: 100%; background: #17080a }
.g-in .g-words { margin: 22px 0 0; white-space: pre-line; overflow-wrap: anywhere }
.g-in .g-from { margin: 20px 0 0; font-size: 21px; font-style: italic; color: #6b3a26; overflow-wrap: anywhere }
.g-in .g-music { margin: 22px 0 0; padding-top: 16px; border-top: 1px solid #d3b06a; font-size: 15px; color: #6b3a26 } .g-in audio { display: block; width: 100%; height: 48px; margin-top: 8px }
@media (max-width: 480px) { .g-stage { padding: 14px 8px 22px; font-size: 17px } .g-card { padding: 16px } .g-in { padding: 24px 16px 22px } }`
export function cardBody(g, media = {}) {
  const [id, , title] = occasion(g.occasion),
    music = media.music && g.music
  return `<div class="g-stage"><main class="g-card"><div class="g-in"><svg class="g-art" viewBox="0 0 64 64" aria-hidden="true">${ART[id]}</svg><h1>${esc(title)}</h1>${g.to?.trim() ? `<p class="g-to">for ${esc(g.to.trim())}</p>` : ''}${music ? `<div class="g-music">${esc(g.music.by === 'kai' ? `${g.music.title}, a piece Calliope made up for this card` : 'Press Play')}<audio controls preload="metadata" src="${esc(media.music)}"></audio></div>` : ''}${media.picture ? `<img alt="" src="${esc(media.picture)}">` : ''}${media.video ? `<video controls playsinline preload="metadata" src="${esc(media.video)}"></video>` : ''}${g.words?.trim() ? `<p class="g-words">${esc(g.words.trim())}</p>` : ''}${g.from?.trim() ? `<p class="g-from">${esc(g.from.trim())}</p>` : ''}</div></main></div>`
}
// One file with everything in it. It has no scripts and may load nothing from anywhere.
export function cardFile(g, media = {}, font = '') {
  const face = /^url\((['"]?)data:[\w/+.;=,-]+\1\)/.test(font)
    ? `@font-face { font-family: Limelight; src: ${font.match(/^url\([^)]*\)/)[0]} format('woff2') }`
    : ''
  return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(occasion(g.occasion)[2])}${g.to?.trim() ? `, ${esc(g.to.trim())}` : ''}</title><style>${face} html, body { height: 100%; margin: 0; background: #17080a }${CARD_CSS}</style></head><body>${cardBody(g, media)}</body></html>`
}
export const fileName = (g) =>
  `${`Card for ${g.to?.trim() || 'you'}`
    .replace(/[^\p{L}\p{N} '&]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)}.html`

// Drafts, kept in this browser. Pictures, video and music are kept as bytes, which every browser can store.
const drafts = {
  async run(mode, f) {
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open('calliope-gifts', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('drafts', { keyPath: 'id' })
      r.onsuccess = () => ok(r.result)
      r.onerror = () => no(r.error)
    })
    try {
      return await new Promise((ok, no) => {
        const t = db.transaction('drafts', mode),
          r = f(t.objectStore('drafts'))
        t.oncomplete = () => ok(r.result)
        t.onerror = t.onabort = () => no(t.error ?? Error('The draft was not kept.'))
      })
    } finally {
      db.close()
    }
  },
  all() {
    return this.run('readonly', (s) => s.getAll()).then((x) => x.sort((a, b) => b.updated - a.updated))
  },
  put(g) {
    return this.run('readwrite', (s) => s.put(g))
  },
  remove(id) {
    return this.run('readwrite', (s) => s.delete(id))
  },
}

const MB = 1e6,
  VIDEO_MAX = 60 * MB,
  MUSIC_MAX = 25 * MB,
  KIND = /^(audio|video|image)\/[\w.+-]+$/
const el = (tag, props = {}, ...kids) => {
  const { style, ...rest } = props,
    e = Object.assign(document.createElement(tag), rest)
  if (style) e.style.cssText = style
  e.append(...kids.filter((k) => k !== null && k !== undefined && k !== false))
  return e
}
const reading = (blob) =>
  new Promise((ok, no) => {
    const r = new FileReader()
    r.onload = () => ok(r.result)
    r.onerror = () => no(Error('That file could not be read.'))
    r.readAsDataURL(blob)
  })
const kindOf = (type, fallback) => {
  const t = String(type).split(';')[0].trim().toLowerCase()
  return KIND.test(t) ? t : fallback
}
const blobOf = (m) => new Blob([m.data], { type: m.type })
// A smaller copy of the picture. Drawing it again also leaves behind where and when it was taken.
async function smaller(file) {
  const img = new Image()
  img.src = await reading(file)
  try {
    await img.decode()
  } catch {
    throw Error('That picture could not be opened. Try a JPEG or a PNG.')
  }
  const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)),
    c = el('canvas', {
      width: Math.max(1, Math.round(img.naturalWidth * k)),
      height: Math.max(1, Math.round(img.naturalHeight * k)),
    }),
    x = c.getContext('2d')
  x.fillStyle = '#fffaf0'
  x.fillRect(0, 0, c.width, c.height)
  x.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.86)
}
// The card's lettering, copied out of this page, so the saved file looks the same.
async function lettering() {
  try {
    for (const sheet of document.styleSheets)
      for (const r of sheet.cssRules)
        if (r instanceof CSSFontFaceRule && /Limelight/.test(r.style.getPropertyValue('font-family'))) {
          const src = r.style.getPropertyValue('src'),
            inside = src.match(/url\((['"]?)(data:[^)'"]+)\1\)/)
          if (inside) return `url(${inside[2]})`
          const at = src.match(/url\((['"]?)([^)'"]+)\1\)/)
          if (at)
            return `url(${(await reading(await (await fetch(new URL(at[2], sheet.href ?? location.href))).blob())).replace(/^data:[^;,]*/, 'data:font/woff2')})`
        }
  } catch {}
  return ''
}

const CSS = `
#gift-maker { width: min(700px, 96vw); max-width: none; height: min(740px, 94dvh); max-height: none; padding: 0; border: 1px solid #d9a550; border-radius: 10px; overflow: hidden; background: #24090e; color: #f6e8c9; font: 500 16px/1.45 'DM Sans', system-ui, sans-serif }
#gift-maker[open] { display: flex; flex-direction: column }
#gift-maker header { flex: none; display: flex; align-items: center; gap: 12px; padding: 10px 14px; background: linear-gradient(#7d1020, #4c0c18); border-bottom: 3px solid #d9a550 } #gift-maker header h2 { flex: 1; margin: 0; font: 400 23px/1.2 Limelight, 'Libre Baskerville', Georgia, serif; letter-spacing: 0; text-transform: none; color: #ffe2a8 }
#gift-maker .g-dots { display: flex; gap: 7px } #gift-maker .g-dots i { width: 9px; height: 9px; border-radius: 50%; background: #d9a55055 } #gift-maker .g-dots i.on { background: #ffd98a; box-shadow: 0 0 8px #ffd98a }
#gift-maker .g-body { flex: 1; min-height: 0; overflow: hidden auto; padding: 18px 18px 22px; display: flex; flex-direction: column; gap: 18px; -webkit-overflow-scrolling: touch } #gift-maker .g-body.show { padding: 0; gap: 0 } #gift-maker .g-body > * { flex: none }
#gift-maker footer { flex: none; display: flex; gap: 10px; padding: 10px 14px max(12px, env(safe-area-inset-bottom)); border-top: 1px solid #75423a; background: #1b070b }
#gift-maker h3 { margin: 0 0 10px; font: 700 20px/1.3 'Libre Baskerville', Georgia, serif; color: #f6e8c9 } #gift-maker p { margin: 0; color: #d9c4b0; font-size: 15px }
#gift-maker button { min-height: 46px; padding: 6px 16px; border: 1px solid #8a5a3c; border-radius: 10px; background: #3a1318; color: #f6e8c9; font-size: 16px; font-weight: 600; white-space: normal } #gift-maker button:hover { background: #4c1a20 } #gift-maker button.on { background: #f6e8c9; border-color: #f0c069; color: #2b0d12; box-shadow: 0 0 0 2px #f0c069 } #gift-maker button.go { background: #f0c069; border-color: #f0c069; color: #2b0d12; font-weight: 700 } #gift-maker footer button { flex: 1; min-height: 52px } #gift-maker button:disabled { opacity: .45 }
#gift-maker .g-pick { display: grid; grid-template-columns: repeat(auto-fit, minmax(138px, 1fr)); gap: 9px } #gift-maker .g-row { display: flex; flex-wrap: wrap; gap: 9px; align-items: center } #gift-maker .g-row .g-wide { flex: 1; min-width: 150px; text-align: left }
#gift-maker label.g-field { display: block; font-weight: 600 } #gift-maker label.g-field span { display: block; margin-bottom: 6px }
#gift-maker input[type=text], #gift-maker textarea { box-sizing: border-box; width: 100%; min-height: 52px; padding: 11px 14px; border: 2px solid #c79b4a; border-radius: 10px; background: #f6e8c9; color: #2b0d12; font: 500 18px/1.45 'DM Sans', system-ui, sans-serif; user-select: text; -webkit-user-select: text } #gift-maker textarea { min-height: 250px; resize: vertical; font-family: Georgia, serif } #gift-maker ::placeholder { color: #8d6f5c; opacity: 1 }
#gift-maker .g-bar { height: 8px; border-radius: 4px; background: #5a2a2a; overflow: hidden; margin-top: 10px } #gift-maker .g-bar i { display: block; height: 100%; width: 0; background: #f0c069 }
#gift-maker .g-thumb { max-width: 160px; max-height: 120px; border: 4px solid #fffaf0; display: block } #gift-maker .g-note { padding: 10px 18px; background: #1b070b; border-bottom: 1px solid #75423a } #gift-maker .g-oops { color: #ffc9b8; font-weight: 600 }
@media (min-width: 700px) { #gift-maker .g-pick { grid-template-columns: repeat(3, 1fr) } }
@media (max-width: 699px) { #gift-maker { width: 100vw; height: 100dvh; border: 0; border-radius: 0 } #gift-maker header { padding-top: max(10px, env(safe-area-inset-top)) } #gift-maker textarea { min-height: 210px } }`

let dialog = null
export async function openGiftMaker(room, { guard } = {}) {
  if (dialog?.open) return
  if (!document.getElementById('gift-maker-style'))
    document.head.append(el('style', { id: 'gift-maker-style', textContent: CSS }))
  const d = (dialog = el('dialog', { id: 'gift-maker', ariaLabel: 'Make a gift' })),
    head = el('header'),
    oops = el('p', { className: 'g-oops', role: 'alert', hidden: true }),
    body = el('div', { className: 'g-body' }),
    foot = el('footer')
  d.append(head, body, foot)
  document.body.append(d)
  const { engine } = room,
    urls = new Set()
  let g = null,
    step = 0,
    job = null,
    ready = null,
    timer = null,
    turn = 0
  const link = (blob) => {
      const u = URL.createObjectURL(blob)
      urls.add(u)
      return u
    },
    free = () => {
      for (const u of urls) URL.revokeObjectURL(u)
      urls.clear()
    }
  const problem = (e) => {
      oops.textContent = e.message
      oops.hidden = false
      if (!oops.isConnected) body.prepend(oops)
      body.scrollTop = 0
    },
    tries =
      (f) =>
      async (...a) => {
        oops.hidden = true
        try {
          await f(...a)
        } catch (e) {
          problem(e)
        }
      }
  const fresh = () => ({
    id: `gift-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    to: '',
    from: '',
    occasion: carolTime() ? 'christmas' : 'birthday',
    feeling: 'love',
    kind: 'poem',
    words: '',
    wrote: '',
    n: 0,
    picture: null,
    video: null,
    music: null,
    updated: Date.now(),
  })
  const keep = async () => {
      clearTimeout(timer)
      timer = null
      if (g && (g.to.trim() || g.words.trim() || g.picture || g.video || g.music)) {
        g.updated = Date.now()
        await drafts.put(g)
      }
    },
    soon = () => {
      ready = null
      clearTimeout(timer)
      timer = setTimeout(() => keep().catch(problem), 400)
    }
  const pick = (list, key, then) => {
    const box = el('div', { className: 'g-pick' }),
      paint = () => {
        for (const b of box.children) {
          const on = b.dataset.v === g[key]
          b.classList.toggle('on', on)
          b.setAttribute('aria-pressed', on)
        }
      }
    for (const [id, name] of list) {
      const b = el('button', {
        type: 'button',
        textContent: name,
        onclick: () => {
          g[key] = id
          paint()
          soon()
          then?.()
        },
      })
      b.dataset.v = id
      box.append(b)
    }
    paint()
    return box
  }
  const field = (label, key, hint) =>
    el(
      'label',
      { className: 'g-field' },
      el('span', { textContent: label }),
      el('input', {
        type: 'text',
        value: g[key],
        placeholder: hint,
        maxLength: 60,
        autocomplete: 'off',
        oninput: (e) => {
          g[key] = e.target.value
          soon()
        },
        onkeydown: (e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.target.blur()
          }
        },
      }),
    )
  const buttons = (...list) =>
    foot.replaceChildren(
      ...list.map(([text, go, main, off]) =>
        el('button', {
          type: 'button',
          textContent: text,
          className: main ? 'go' : '',
          disabled: !!off,
          onclick: tries(go),
        }),
      ),
    )
  const file = (accept, take) => {
    const i = el('input', { type: 'file', accept, hidden: true })
    i.onchange = tries(async () => {
      const f = i.files[0]
      i.value = ''
      if (f) {
        await take(f)
        await keep()
        draw()
      }
    })
    return i
  }

  // Kai's piece is recorded while it plays, so she can go on with the card in the meantime. Whatever was in the room before is put back afterwards.
  async function cut(save) {
    const j = job
    if (!j) return
    job = null
    clearInterval(j.clock)
    const tape = engine.tape === j.tape ? await engine.stopTape() : null
    if (room.playing) room.stop()
    if (j.level !== undefined) engine.setMusic(j.level)
    if (room.arr.made && room.arr === j.arr) room.session.undo()
    if (save && tape?.blob.size) {
      g.music = {
        by: 'kai',
        title: j.title,
        style: j.style,
        type: kindOf(tape.blob.type, 'audio/mp4'),
        data: await tape.blob.arrayBuffer(),
      }
      ready = null
      await keep()
    }
  }
  async function compose(style) {
    await cut(false)
    if (engine.tape) throw Error('The Studio is recording. Stop that first, then come back.')
    await room.wake()
    if (room.playing) {
      room.stop()
      await new Promise((r) => setTimeout(r, 300))
    }
    const j = (job = { style, title: '' }),
      at = 100 * (engine.musicLevel ?? 1) ** (1 / 1.6)
    if (at < 45) {
      j.level = at
      engine.setMusic(70)
    }
    engine.startTape()
    j.tape = engine.tape
    try {
      j.title = (await room.make({ style })).title
    } catch (e) {
      await cut(false)
      throw e
    }
    j.arr = room.arr
    const from = engine.ctx.currentTime,
      long = Math.min(36, (16 * room.arr.bpb * 60) / room.arr.bpm)
    let fading = false
    j.clock = setInterval(() => {
      if (job !== j) return clearInterval(j.clock)
      const t = engine.ctx.currentTime - from,
        bar = d.querySelector('.g-bar i'),
        left = Math.max(0, Math.ceil(long + 3 - t))
      if (bar) bar.style.width = `${Math.min(100, (t / (long + 3)) * 100)}%`
      for (const s of d.querySelectorAll('.g-left'))
        s.textContent = `${j.title} is playing. ${left} seconds to go.`
      if (!room.playing || room.arr !== j.arr) return cut(false).then(draw)
      if (t > long && !fading) {
        fading = true
        engine.fadeBand(2.6)
      }
      if (t > long + 3) cut(true).then(draw, problem)
    }, 120)
    draw()
  }

  const STEPS = [
    () => {
      body.append(
        field('Who is it for?', 'to', 'A name'),
        el('div', {}, el('h3', { textContent: 'What is the occasion?' }), pick(OCCASIONS, 'occasion')),
        el('div', {}, el('h3', { textContent: 'What do you want to say?' }), pick(FEELINGS, 'feeling')),
      )
      buttons(['Next', () => go(1), true])
    },
    () => {
      const box = el('textarea', {
        value: g.words,
        maxLength: 4000,
        placeholder: 'Write it here, in your own words.',
        ariaLabel: 'The words on the card',
        oninput: () => {
          g.words = box.value
          back.hidden = true
          soon()
        },
      })
      let was = null
      const put = (n) => {
        was = g.words !== g.wrote && g.words.trim() ? g.words : null
        g.n = n
        g.words = g.wrote = write(g, n)
        box.value = g.words
        back.hidden = !was
        another.hidden = g.kind === 'own'
        soon()
      }
      const another = el('button', {
          type: 'button',
          textContent: 'Try another',
          hidden: g.kind === 'own',
          onclick: () => put(g.n + 1),
        }),
        back = el('button', {
          type: 'button',
          textContent: 'Bring mine back',
          hidden: true,
          onclick: () => {
            g.words = box.value = was
            back.hidden = true
            soon()
          },
        })
      body.append(
        el(
          'div',
          {},
          el('h3', { textContent: 'The words' }),
          pick(KINDS, 'kind', () => {
            if (g.kind === 'own') {
              another.hidden = true
              if (g.words === g.wrote) {
                g.words = g.wrote = box.value = ''
              }
              box.focus()
            } else put(0)
          }),
        ),
        box,
        el('div', { className: 'g-row' }, another, back),
        el('p', { textContent: 'Change anything you like. Use words you wrote yourself.' }),
        field('Who is it from?', 'from', 'Your name'),
      )
      if (g.kind !== 'own' && g.words === g.wrote) {
        const fits = write(g, g.n)
        if (fits !== g.words) {
          g.words = g.wrote = box.value = fits
          soon()
        }
      }
      buttons(['Back', () => go(0)], ['Next', () => go(2), true])
    },
    () => {
      const photo = file('image/*', async (f) => {
          g.picture = await smaller(f)
          g.video = null
        }),
        clip = file('video/*', async (f) => {
          if (f.size > VIDEO_MAX)
            throw Error('That video is too long for a card. Try one under a minute.')
          g.video = { type: kindOf(f.type, 'video/mp4'), data: await f.arrayBuffer() }
          g.picture = null
        })
      const own = file('audio/*,.m4a,.mp3,.wav', async (f) => {
        if (f.size > MUSIC_MAX)
          throw Error('That recording is too long for a card. Try one under ten minutes.')
        await cut(false)
        g.music = {
          by: 'own',
          title: f.name,
          type: kindOf(f.type, 'audio/mpeg'),
          data: await f.arrayBuffer(),
        }
      })
      const seen = g.picture
        ? el('img', { className: 'g-thumb', alt: 'Your picture', src: g.picture })
        : g.video
          ? el('p', { textContent: 'Your video is on the card.' })
          : null
      body.append(
        el(
          'div',
          {},
          el('h3', { textContent: 'A picture or a video' }),
          el(
            'div',
            { className: 'g-row' },
            seen,
            el('button', {
              type: 'button',
              textContent: g.picture ? 'Another picture' : 'Add a picture',
              onclick: () => photo.click(),
            }),
            el('button', {
              type: 'button',
              textContent: g.video ? 'Another video' : 'Add a video',
              onclick: () => clip.click(),
            }),
            seen &&
              el('button', {
                type: 'button',
                textContent: 'Take it off',
                onclick: tries(async () => {
                  g.picture = g.video = null
                  ready = null
                  await keep()
                  draw()
                }),
              }),
          ),
          photo,
          clip,
        ),
      )
      const music = el('div', {}, el('h3', { textContent: 'Music, if you like' }))
      if (job)
        music.append(
          el('p', { className: 'g-left', textContent: 'The band is starting.' }),
          el('div', { className: 'g-bar' }, el('i')),
          el(
            'div',
            { className: 'g-row', style: 'margin-top:12px' },
            el('button', {
              type: 'button',
              textContent: 'Stop',
              onclick: tries(async () => {
                await cut(false)
                draw()
              }),
            }),
          ),
          el('p', { style: 'margin-top:10px', textContent: 'You can go on while it plays.' }),
        )
      else {
        if (g.music)
          music.append(
            el('p', {
              style: 'margin-bottom:10px',
              textContent:
                g.music.by === 'kai'
                  ? `${g.music.title} is on the card.`
                  : `Your music is on the card: ${g.music.title}`,
            }),
            el('audio', {
              controls: true,
              src: link(blobOf(g.music)),
              style: 'width:100%;height:46px;margin-bottom:12px',
            }),
          )
        const styles = el('div', { className: 'g-pick' }),
          first = occasion(g.occasion)[3]
        for (const [id, name] of [...MUSIC].sort((a, b) => (b[0] === first) - (a[0] === first)))
          styles.append(
            el('button', { type: 'button', textContent: name, onclick: tries(() => compose(id)) }),
          )
        music.append(
          el('p', {
            style: 'margin-bottom:10px',
            textContent: g.music
              ? 'Or have Kai make up a different one:'
              : 'Kai makes up a new piece for this card. Pick a kind:',
          }),
          styles,
          el(
            'div',
            { className: 'g-row', style: 'margin-top:12px' },
            el('button', {
              type: 'button',
              textContent: 'Use my own recording',
              onclick: () => own.click(),
            }),
            g.music &&
              el('button', {
                type: 'button',
                textContent: 'No music',
                onclick: tries(async () => {
                  g.music = null
                  ready = null
                  await keep()
                  draw()
                }),
              }),
          ),
          el('p', {
            style: 'margin-top:10px',
            textContent: 'Only use music, pictures and video that are yours to share.',
          }),
          own,
        )
      }
      body.append(music)
      buttons(['Back', () => go(1)], ['See the card', () => go(3), true])
    },
    () => {
      body.classList.add('show')
      const host = el('div', { style: 'flex:1 0 auto' }),
        root = host.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>:host { display: block } .g-stage { min-height: 100% }${CARD_CSS}</style>${cardBody(g, { picture: g.picture, video: g.video && link(blobOf(g.video)), music: g.music && link(blobOf(g.music)) })}`
      body.append(
        el('p', {
          className: 'g-note',
          textContent: job
            ? 'The music is still playing in. It joins the card in a moment.'
            : 'Kept on this device. Nothing has been sent.',
        }),
        host,
      )
      card = root
      const wait = !!job
      buttons(['Back', () => go(2)], ['Save the card', save, true, wait])
      if (wait) return
      // The file is built now, so that Share can open at once when it is pressed.
      const mine = g
      build(g)
        .then((f) => {
          if (g !== mine || step !== 3) return
          ready = f
          if (navigator.canShare?.({ files: [f] }))
            buttons(['Back', () => go(2)], ['Share', share], ['Save the card', save, true])
        })
        .catch(problem)
    },
  ]
  let card = null
  async function build(g) {
    const face = await lettering(),
      html = cardFile(
        g,
        {
          picture: g.picture,
          video: g.video && (await reading(blobOf(g.video))),
          music: g.music && (await reading(blobOf(g.music))),
        },
        face,
      )
    return new File([html], fileName(g), { type: 'text/html' })
  }
  async function save() {
    await keep()
    const f = ready ?? (await build(g)),
      a = el('a', { href: URL.createObjectURL(f), download: f.name })
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 20000)
    body.querySelector('.g-note').textContent =
      `Saved as ${f.name}. It is one file: attach it to an email or a message, or open it with a double-click.`
  }
  async function share() {
    try {
      await navigator.share({ files: [ready], title: occasion(g.occasion)[2] })
    } catch (e) {
      if (e.name !== 'AbortError')
        throw Error('Sharing did not open here. Use Save the card, then attach the file to a message.')
    }
  }
  function go(n) {
    document.activeElement?.blur()
    keep().catch(problem)
    step = n
    draw()
    body.scrollTop = 0
  }
  function draw() {
    if (!d.open || !g) return
    const at = body.scrollTop,
      on = turn === step
    turn = step
    free()
    body.className = 'g-body'
    body.replaceChildren()
    if (!oops.hidden) body.append(oops)
    head.replaceChildren(
      el('h2', { textContent: 'Make a gift' }),
      el(
        'div',
        { className: 'g-dots', role: 'img', ariaLabel: `Step ${step + 1} of 4` },
        ...STEPS.map((_, i) => el('i', { className: i <= step ? 'on' : '' })),
      ),
      el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() }),
    )
    STEPS[step]()
    if (on) body.scrollTop = at
  }
  function shelf(list) {
    g = null
    body.className = 'g-body'
    head.replaceChildren(
      el('h2', { textContent: 'Make a gift' }),
      el('button', { type: 'button', textContent: 'Close', onclick: () => d.close() }),
    )
    buttons([
      'Start a new card',
      () => {
        g = fresh()
        go(0)
      },
      true,
    ])
    body.replaceChildren(
      el('h3', { textContent: 'Your cards' }),
      ...list.map((x) => {
        const row = el(
          'div',
          { className: 'g-row' },
          el('button', {
            type: 'button',
            className: 'g-wide',
            textContent: `${occasion(x.occasion)[1]}${x.to.trim() ? `, for ${x.to.trim()}` : ''}`,
            onclick: () => {
              g = x
              go(3)
            },
          }),
          el('button', {
            type: 'button',
            textContent: 'Remove',
            onclick: tries(async (e) => {
              if (e.target.textContent === 'Remove') {
                e.target.textContent = 'Sure?'
                return
              }
              await drafts.remove(x.id)
              row.remove()
              if (!body.querySelector('.g-row')) {
                g = fresh()
                go(0)
              }
            }),
          }),
        )
        return row
      }),
      el('p', { textContent: 'Cards are kept in this browser, on this device.' }),
    )
  }
  d.addEventListener('close', () => {
    cut(false)
      .then(() => keep())
      .catch(
        guard
          ? guard((e) => {
              throw e
            })
          : () => {},
      )
      .finally(() => {
        free()
        d.remove()
        if (dialog === d) dialog = null
      })
  })
  d.showModal()
  let list = []
  try {
    list = await drafts.all()
  } catch {} // a private window may not keep drafts
  if (list.length) shelf(list)
  else {
    g = fresh()
    go(0)
  }
  return {
    get gift() {
      return g
    },
    get card() {
      return card
    },
    get recording() {
      return !!job
    },
    drafts,
  }
}
