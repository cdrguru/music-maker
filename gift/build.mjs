// Builds Calliope as one HTML file that opens with a double-click, on Mac or Windows, with no server and no internet.
//   node gift/build.mjs [--above "Tonight, starring"] [--title "Robin"] [--message "..."] [--story yes|no] [--guide guide/] [--out gift/Calliope.html] [--live live/start.js] [--local .env]
// With nothing asked for, the sign carries no names. --local reads CALLIOPE_TITLE and CALLIOPE_MESSAGE from a file of your own that is not in Git. What is typed here wins over it.
// A recorded story may greet someone by name, so it goes in only with --story yes, or when the local file has CALLIOPE_STORY=yes and the sign carries its title.
// A finished gift may be the only copy of itself. So without --out, a file with someone's name on its sign is never written over.
// --guide is the address of a how-to page beside this one. With it, the first screen has a Show me how button.
// --live is for the copy that is put online: it adds the live voice module under public/ and lets the page talk to its own address. Without it the page can reach nothing.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { local } from './local.mjs'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  PUB = path.join(ROOT, 'public')
const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`)
  return i > 0 ? process.argv[i + 1] : d
}
const mine = local(arg('local', '') && path.resolve(ROOT, arg('local', '')), [
  'CALLIOPE_TITLE',
  'CALLIOPE_MESSAGE',
  'CALLIOPE_STORY',
])
const out = path.resolve(ROOT, arg('out', 'gift/Calliope.html')),
  gift = {
    above: arg('above', 'Tonight, starring'),
    title: arg('title', mine.CALLIOPE_TITLE || 'Calliope'),
    message: arg('message', mine.CALLIOPE_MESSAGE || 'Pick a song, and the band plays while you sing.'),
    guide: arg('guide', ''),
  },
  live = arg('live', '')
const story =
  arg('story', mine.CALLIOPE_STORY === 'yes' && gift.title === mine.CALLIOPE_TITLE ? 'yes' : 'no') ===
  'yes'
if (!arg('out') && fs.existsSync(out)) {
  const was = JSON.parse(
    /globalThis\.PARLOR_GIFT=(\{.*?\});/.exec(fs.readFileSync(out, 'utf8'))?.[1] ?? 'null',
  )
  if (was?.title !== 'Calliope') {
    console.error(
      `${path.relative(process.cwd(), out)} is somebody's gift, so it was left alone. Move it, or name a new file with --out.`,
    )
    process.exit(1)
  }
}
const read = (f) => fs.readFileSync(path.join(PUB, f)),
  b64 = (x) => Buffer.from(x).toString('base64'),
  safe = (s) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')

// Every module, with its imports renamed so the page's import map can find them.
const modules = new Map(),
  IMPORT = /(\bfrom\s*|\bimport\s*)(['"])(\.{1,2}\/[^'"]+)\2/g
const add = (f) => {
  if (modules.has(f)) return
  modules.set(f, null)
  modules.set(
    f,
    read(f)
      .toString()
      .replace(IMPORT, (_, k, q, to) => {
        const g = path.posix.join(path.posix.dirname(f), to)
        add(g)
        return `${k}${q}app/${g}${q}`
      }),
  )
}
if (live) add(live)
add('parlor/js/app.js')
for (const [f, src] of modules)
  if (/\bimport\s*\(|\bimport\.meta\b|(from|import)\s*['"]\.{1,2}\//.test(src))
    throw Error(`${f} still loads something by its place on disk.`)

await import(pathToFileURL(path.join(PUB, 'parlor/js/packs.js')))
const { INSTRUMENTS } = await import(pathToFileURL(path.join(PUB, 'js/catalog.js'))),
  { BANK } = await import(pathToFileURL(path.join(PUB, 'parlor/js/sampler.js'))),
  { FILES } = await import(pathToFileURL(path.join(PUB, 'parlor/js/animals.js')))
const files = [
  'js/instrument-worklet.js',
  'parlor/js/voices-worklet.js',
  ...new Set(
    [
      ...Object.values(INSTRUMENTS)
        .map((i) => i.wasm)
        .filter(Boolean),
      'hall-reverb',
    ].map((f) => `vendor/ambient-town/${f}.wasm`),
  ),
  ...BANK.map((n) => `parlor/piano/${n}.mp3`),
  ...FILES,
  ...['live/story.m4a'].filter((f) => story && fs.existsSync(path.join(PUB, f))),
]
const assets = Object.fromEntries(files.map((f) => [f, b64(read(f))]))

const css = read('parlor/styles.css')
  .toString()
  .replace(/url\((fonts\/[^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${b64(read(`parlor/${f}`))})`)
const licences = [
  ['Ambient Town (MIT)', fs.readFileSync(path.join(PUB, 'vendor/ambient-town/LICENSE'), 'utf8')],
  ['Salamander Grand Piano', read('parlor/piano/README.md').toString()],
  ['Animal recordings', read('parlor/animals/README.md').toString()],
  ['DM Sans', read('parlor/fonts/DMSans-OFL.txt').toString()],
  ['Libre Baskerville', read('parlor/fonts/LibreBaskerville-OFL.txt').toString()],
  ['Limelight', read('parlor/fonts/Limelight-OFL.txt').toString()],
]
  .map(([n, t]) => `${n}\n\n${t.trim()}`)
  .join('\n\n\n')
// The page may load nothing from anywhere: what is not inside this file is refused.
const csp =
  "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' data: blob:; worker-src blob:; style-src 'unsafe-inline'; font-src data:; img-src data:; media-src blob:" +
  (live ? " mediastream:; connect-src 'self'" : '')
let html = read('parlor/index.html').toString()
const swap = (a, b) => {
  if (html.split(a).length !== 2) throw Error(`Expected one ${a}`)
  html = html.replace(a, () => b)
}
swap(
  '<meta charset="utf-8">',
  `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`,
)
swap('<link rel="stylesheet" href="styles.css">', `<style>${css}</style>`)
swap(
  '<script type="module" src="js/app.js"></script>',
  [
    `<script type="text/plain" id="licences">${safe(licences)}</script>`,
    `<script>globalThis.PARLOR_GIFT=${safe(JSON.stringify(gift))};globalThis.PARLOR_ASSETS=${JSON.stringify(assets)}</script>`,
    `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries([...modules].map(([f, s]) => [`app/${f}`, `data:text/javascript;charset=utf-8;base64,${b64(s)}`])) })}</script>`,
    `<script type="module">${live ? `import 'app/${live}'\n` : ''}import 'app/parlor/js/app.js'</script>`,
  ].join('\n'),
)
fs.writeFileSync(out, html)
console.log(
  `${path.relative(process.cwd(), out)}: ${(html.length / 1e6).toFixed(1)} MB, ${modules.size} modules, ${files.length} sounds and engines`,
)
