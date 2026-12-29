// Puts the hosted files in cloud/dist and Kai's instructions beside the server function. node cloud/build.mjs
import {
  cpSync,
  existsSync,
  mkdirSync,
  rmSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { write } from './profiles.mjs'
const here = new URL('.', import.meta.url),
  root = new URL('../', here),
  path = process.env.CALLIOPE_TEST_PATH,
  appPath = process.env.CALLIOPE_APP_PATH,
  site = process.env.CALLIOPE_SITE ?? '' // The site's own address, such as https://calliope.example
if (!/^c-[0-9a-f]{16}$/.test(appPath ?? '')) throw Error('CALLIOPE_APP_PATH is missing from .env')
if (!/^t-[0-9a-f]{16}$/.test(path ?? '')) throw Error('CALLIOPE_TEST_PATH is missing from .env')
const dist = new URL(`dist/${path}/`, here),
  test = new URL('tests/iphone-listen/', root)
mkdirSync(dist, { recursive: true })
for (const f of ['index.html', 'music.js']) copyFileSync(new URL(f, test), new URL(f, dist))
const from = "'../../public/live/live.js'",
  js = readFileSync(new URL('test.js', test), 'utf8')
if (!js.includes(from)) throw Error('live.js import not found')
writeFileSync(new URL('test.js', dist), js.replace(from, "'./live.js'"))
copyFileSync(new URL('public/live/live.js', root), new URL('live.js', dist))
const howTo = existsSync(new URL('guide/index.html', here))
// The app itself. No names on the page unless CALLIOPE_TITLE and CALLIOPE_MESSAGE say so. The how-to page sits beside it in guide/.
mkdirSync(new URL(`dist/${appPath}/`, here), { recursive: true })
console.log(
  execFileSync(
    'node',
    [
      'gift/build.mjs',
      '--local',
      '.env',
      '--live',
      'live/start.js',
      ...(howTo ? ['--guide', 'guide/'] : []),
      '--out',
      fileURLToPath(new URL(`dist/${appPath}/index.html`, here)),
      '--title',
      process.env.CALLIOPE_TITLE || 'Calliope',
      '--message',
      process.env.CALLIOPE_MESSAGE || 'Pick a song, and the band plays while you sing.',
    ],
    { cwd: fileURLToPath(root), encoding: 'utf8' },
  )
    .trim()
    .replace(appPath, '[private]'),
)
// On an iPhone, Add to Home Screen gives this page an icon, a name and the whole screen. Add it from the open app, so the private link goes with it.
const file = new URL(`dist/${appPath}/index.html`, here),
  plain = readFileSync(file, 'utf8'),
  named = plain.replace(
    '</title>',
    '</title>\n<link rel="apple-touch-icon" href="icon.png">\n<meta name="apple-mobile-web-app-title" content="Calliope">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">',
  )
if (named === plain) throw Error('The app page has no title')
const open = named.replace(/(http-equiv="Content-Security-Policy" content="[^"]*?img-src)/, "$1 'self'")
if (open === named) throw Error('The app page does not say which images it may load')
writeFileSync(file, open)
copyFileSync(new URL('icon.png', here), new URL(`dist/${appPath}/icon.png`, here))
const page = readFileSync(new URL(`dist/${appPath}/index.html`, here), 'utf8'),
  policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(page)?.[1]
if (!policy) throw Error('The app page has no content policy')
for (const f of ['index.html', 'home.js'])
  copyFileSync(new URL(`root/${f}`, here), new URL(`dist/${f}`, here))
// The Mac app, for anyone to download. It is not in Git, so a clean copy needs it put in place, or the page would offer a file that is not there.
const dmg = new URL('desktop-tauri/build/public/Calliope.dmg', root)
if (!existsSync(dmg))
  throw Error('Run desktop-tauri/build-public.sh first, or copy its build/public folder here')
// The app opens on a sign, and a build of your own may carry a name and a message. The public one says neither.
const inside = new URL('desktop-tauri/build/public/Calliope.html', root),
  sign =
    existsSync(inside) &&
    JSON.parse(/globalThis\.PARLOR_GIFT=(\{.*?\});/.exec(readFileSync(inside, 'utf8'))?.[1] ?? 'null')
if (sign?.title !== 'Calliope' || sign.message !== 'Pick a song, and the band plays while you sing.')
  throw Error(
    'This Mac app has a sign of its own. For the download, build it with desktop-tauri/build-public.sh',
  )
mkdirSync(new URL('dist/download/', here), { recursive: true })
copyFileSync(new URL('root/download/index.html', here), new URL('dist/download/index.html', here))
copyFileSync(dmg, new URL('dist/download/Calliope.dmg', here))
if (howTo) {
  const guide = new URL(`dist/${appPath}/guide/`, here),
    film = existsSync(new URL('guide/kai.mp4', here))
  cpSync(new URL('guide/', here), guide, { recursive: true })
  for (const f of ['shots.mjs', '.gitignore']) rmSync(new URL(f, guide), { force: true })
  for (const f of ['DMSans.woff2', 'LibreBaskerville.woff2', 'Limelight.woff2'])
    copyFileSync(new URL(`public/parlor/fonts/${f}`, root), new URL(f, guide))
  if (!film)
    writeFileSync(
      new URL('index.html', guide),
      readFileSync(new URL('index.html', guide), 'utf8').replace(
        /<!-- film -->[\s\S]*?<!-- \/film -->/,
        '',
      ),
    )
  console.log('guide:', film ? 'with its film' : 'pictures only, no film yet')
}
// Finding songs on Spotify, a page of its own that loads nothing of Calliope's. It is published only when .env has a Spotify Client ID, which is not a secret. See docs/SPOTIFY.md.
const spotify = process.env.CALLIOPE_SPOTIFY_CLIENT_ID ?? ''
if (spotify && !/^[0-9a-f]{32}$/.test(spotify))
  throw Error('CALLIOPE_SPOTIFY_CLIENT_ID does not look like a Client ID')
if (spotify && !/^https:\/\/[\w.-]+$/.test(site))
  throw Error('CALLIOPE_SITE is missing from .env. Spotify sends people back to one address only')
if (spotify && !existsSync(new URL('spotify/logo.svg', here)))
  throw Error(
    "Put Spotify's black logo at cloud/spotify/logo.svg first. It comes from developer.spotify.com/documentation/design, and Spotify asks for it beside its results",
  )
rmSync(new URL('dist/spotify/', here), { recursive: true, force: true })
const spotifyHeaders = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; connect-src https://accounts.spotify.com https://api.spotify.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
}
if (spotify) {
  cpSync(new URL('spotify/', here), new URL('dist/spotify/', here), { recursive: true })
  writeFileSync(
    new URL('dist/spotify/setup.js', here),
    `export const ID = '${spotify}', SITE = '${site}'\n`,
  )
  console.log('spotify: its page is in')
}
const spotifyRoutes = spotify
  ? [
      ...['/spotify', '/spotify/callback'].map((route) => ({
        route,
        rewrite: '/spotify/index.html',
        headers: spotifyHeaders,
      })),
      { route: '/spotify/*', headers: spotifyHeaders },
    ]
  : []
writeFileSync(
  new URL('dist/staticwebapp.config.json', here),
  JSON.stringify(
    {
      platform: { apiRuntime: 'node:22' },
      mimeTypes: { '.dmg': 'application/x-apple-diskimage' },
      routes: [
        { route: '/studio', rewrite: '/index.html' },
        ...spotifyRoutes,
        {
          route: `/${appPath}/guide/*`,
          headers: {
            'Content-Security-Policy':
              "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; media-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
            'Cache-Control': 'no-cache',
          },
        },
        {
          route: `/${appPath}/*`,
          headers: {
            'Content-Security-Policy': `${policy}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
            'Cache-Control': 'no-cache',
          },
        },
      ],
      globalHeaders: {
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob: mediastream:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      },
    },
    null,
    1,
  ),
)
console.log('built, tools for Kai:', await write(new URL('api/src/profiles.json', here)))
