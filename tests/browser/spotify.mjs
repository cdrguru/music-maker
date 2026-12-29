// The Spotify page, from the real build, behind Microsoft's local copy of Static Web Apps, in Chrome's and Safari's engines. node tests/browser/spotify.mjs
// Spotify is a stand-in and every song is made up. The browser sees the page at its real address, but nothing leaves this Mac. Needs the swa command.
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { chromium, webkit } from 'playwright'
import { silent, chromePath, checker, OUT, ROOT } from './lib.mjs'
const SITE = 'https://calliope.example',
  PORT = 4791,
  LOCAL = `http://127.0.0.1:${PORT}`,
  ID = 'a'.repeat(32),
  APP = 'c-' + '0'.repeat(16),
  c = checker('spotify'),
  dist = path.join(ROOT, 'cloud/dist')
// This builds into cloud/dist with made-up settings, so it must never run where a real build is waiting to be published.
if (
  fs.existsSync(dist) &&
  fs
    .readdirSync(dist)
    .some(
      (f) => !/^([ct]-0{16}|download|spotify|index\.html|home\.js|staticwebapp\.config\.json)$/.test(f),
    )
) {
  console.log('NOT RUN: cloud/dist holds a real build. Use a separate copy.')
  process.exit(1)
}
const build = (id) =>
  execFileSync('node', ['cloud/build.mjs'], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      CALLIOPE_SITE: SITE,
      CALLIOPE_APP_PATH: APP,
      CALLIOPE_TEST_PATH: 't-' + '0'.repeat(16),
      ...(id ? { CALLIOPE_SPOTIFY_CLIENT_ID: id } : {}),
    },
  })
const config = () => JSON.parse(fs.readFileSync(path.join(dist, 'staticwebapp.config.json')))
build()
const off = config()
c.ok(
  !fs.existsSync(path.join(dist, 'spotify')) && !JSON.stringify(off).includes('spotify'),
  'without a Client ID, nothing about Spotify is published',
)
let odd = false
try {
  build('not-an-id')
} catch {
  odd = true
}
c.ok(odd, 'a Client ID of the wrong shape stops the build')
build(ID)
const on = config()
c.ok(
  JSON.stringify({ ...on, routes: on.routes.filter((r) => !r.route.startsWith('/spotify')) }) ===
    JSON.stringify(off),
  'with one, every other route and header is as it was',
)
fs.mkdirSync(OUT, { recursive: true })
const swa = spawn('swa', ['start', dist, '--port', String(PORT), '--host', '127.0.0.1'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  }),
  stop = () => {
    try {
      process.kill(-swa.pid)
    } catch {}
  }
process.on('exit', stop)
let log = ''
for (const o of [swa.stdout, swa.stderr]) o.on('data', (d) => (log += d))
for (let i = 0; ; i++) {
  try {
    if ((await fetch(`${LOCAL}/spotify`)).ok) break
  } catch {}
  if (i > 60) {
    console.log(log.slice(-1500))
    throw Error('The local Static Web Apps did not start')
  }
  await new Promise((r) => setTimeout(r, 500))
}
for (const at of ['/spotify', '/spotify/', '/spotify/callback?code=x&state=y']) {
  const r = await fetch(LOCAL + at, { redirect: 'manual' }),
    t = await r.text()
  c.ok(
    r.status === 200 &&
      t.includes('Connect Spotify') &&
      /connect-src https:\/\/accounts\.spotify\.com https:\/\/api\.spotify\.com;/.test(
        r.headers.get('content-security-policy') ?? '',
      ) &&
      r.headers.get('cache-control') === 'no-store' &&
      r.headers.get('referrer-policy') === 'no-referrer',
    `${at.split('?')[0]} is served, with its own policy`,
    r.status,
  )
}
{
  const r = await fetch(`${LOCAL}/${APP}/`)
  c.ok(
    r.ok && !(r.headers.get('content-security-policy') ?? '').includes('spotify'),
    'the app page still may not reach Spotify',
  )
}

async function go(name, b) {
  const x = await b.newContext({
      viewport: { width: 390, height: 664 },
      isMobile: true,
      hasTouch: true,
    }),
    p = await x.newPage(),
    strays = [],
    errors = [],
    api = [],
    tokens = [],
    opened = []
  let challenge,
    answer = 'yes',
    busy = 0,
    refuse = false,
    slow = 0
  p.setDefaultTimeout(10000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => /content security/i.test(m.text()) && errors.push(m.text()))
  const cors = {
      'access-control-allow-origin': SITE,
      'access-control-allow-headers': 'authorization, content-type',
    },
    reply = (r, status, body, more = {}) =>
      r.fulfill({
        status,
        contentType: 'application/json',
        headers: { ...cors, 'access-control-expose-headers': 'Retry-After', ...more },
        body: JSON.stringify(body),
      })
  const songs = [
    ['Paper Lanterns', 'The Placeholders'],
    ['<img src=x onerror=alert(1)>', 'A & B'],
  ]
  await x.route('**/*', async (r) => {
    const q = r.request(),
      u = new URL(q.url())
    if (u.origin === SITE) {
      const f = await fetch(LOCAL + u.pathname + u.search, { redirect: 'manual' })
      return r.fulfill({
        status: f.status,
        headers: Object.fromEntries(
          [...f.headers].filter(([k]) => !/encoding|length|connection|transfer/.test(k)),
        ),
        body: Buffer.from(await f.arrayBuffer()),
      })
    }
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
    if (u.origin + u.pathname === 'https://accounts.spotify.com/authorize') {
      api.push(u)
      challenge = u.searchParams.get('code_challenge')
      const to = new URL(u.searchParams.get('redirect_uri'))
      to.search = new URLSearchParams({
        ...(answer === 'yes' ? { code: 'made-up-code' } : { error: 'access_denied' }),
        state: answer === 'forged' ? 'forged' : u.searchParams.get('state'),
      })
      return r.fulfill({
        contentType: 'text/html',
        body: `<script>location.replace(${JSON.stringify(to.href)})</script>`,
      })
    }
    if (u.href === 'https://accounts.spotify.com/api/token') {
      const d = Object.fromEntries(new URLSearchParams(q.postData()))
      tokens.push(d)
      const good =
        d.client_id === ID &&
        !d.client_secret &&
        (d.grant_type === 'refresh_token' ||
          (d.code === 'made-up-code' &&
            d.redirect_uri === SITE + '/spotify/callback' &&
            createHash('sha256').update(d.code_verifier).digest('base64url') === challenge))
      return good && !refuse
        ? reply(r, 200, {
            access_token: `key-${tokens.length}`,
            token_type: 'Bearer',
            expires_in: 3600,
            refresh_token: `refresh-${tokens.length}`,
          })
        : reply(r, 400, { error: 'invalid_grant' })
    }
    if (u.origin + u.pathname === 'https://api.spotify.com/v1/search') {
      api.push(u)
      if (slow) await new Promise((z) => setTimeout(z, slow))
      if (busy) return reply(r, busy, {}, { 'retry-after': '20' })
      const t = u.searchParams.get('q')
      return reply(r, 200, {
        tracks: {
          items:
            t === 'nothing'
              ? []
              : [...songs, [t, 'Echo']].map(([n, a], i) => ({
                  name: n,
                  artists: [{ name: a }],
                  external_urls: { spotify: `https://open.spotify.com/track/madeup${i}` },
                })),
        },
      })
    }
    if (u.origin === 'https://open.spotify.com') {
      opened.push(u.href)
      return r.fulfill({ contentType: 'text/html', body: 'Spotify' })
    }
    strays.push(u.origin)
    return r.abort()
  })
  const said = (re) =>
      p.waitForFunction((s) => new RegExp(s).test(document.getElementById('said')?.textContent), re),
    ready = () => p.waitForSelector('html[data-ready]', { state: 'attached' }),
    find = async (t) => {
      await p.fill('#q', t)
      await p.tap('#form button')
    },
    kept = () => p.evaluate(() => JSON.stringify({ ...localStorage }))
  await p.goto(`${SITE}/spotify`)
  await ready()
  c.ok(
    (await p.isVisible('#connect')) && !(await p.isVisible('#form')),
    `${name}: it starts with Connect Spotify`,
  )
  await p.screenshot({ path: `${OUT}/spotify-${name}-off.png` })
  answer = 'no'
  await p.tap('#connect')
  await said('not connected')
  c.ok(
    new URL(p.url()).href === `${SITE}/spotify` && tokens.length === 0,
    `${name}: saying no to Spotify changes nothing`,
    p.url(),
  )
  answer = 'forged'
  await p.tap('#connect')
  await said('did not start here')
  c.ok(tokens.length === 0, `${name}: an answer that is not ours is refused`)
  answer = 'yes'
  await p.tap('#connect')
  await said('is connected')
  const u = api.at(-1)
  c.ok(
    !u.searchParams.has('scope') && u.searchParams.get('redirect_uri') === `${SITE}/spotify/callback`,
    `${name}: it asks for no scopes, and comes back to the callback`,
    u.searchParams.get('redirect_uri'),
  )
  c.ok(
    p.url() === `${SITE}/spotify` && tokens.length === 1,
    `${name}: connected, and the code has left the address bar`,
    p.url(),
  )
  await p.goto(`${SITE}/spotify/callback?code=made-up-code&state=again`)
  await said('did not start here')
  c.ok(
    tokens.length === 1 && (await p.isVisible('#form')),
    `${name}: an old answer opened again does nothing, and the connection stays`,
  )
  await p.reload()
  await ready()
  c.ok(await p.isVisible('#form'), `${name}: it is still connected after a reload`)
  await find('lanterns')
  await said('3 songs from Spotify')
  const list = await p.locator('#list b').allTextContents()
  c.ok(
    list[0] === 'Paper Lanterns' &&
      list[1].startsWith('<img') &&
      (await p.locator('#list img').count()) === 0,
    `${name}: songs are listed, and a name is only ever text`,
    list,
  )
  await p.screenshot({ path: `${OUT}/spotify-${name}-found.png` })
  c.ok(
    await p.evaluate(() => {
      const i = document.querySelector('#logo img')
      return i.complete && i.naturalWidth > 0 && i.getBoundingClientRect().width >= 70
    }),
    `${name}: Spotify's logo is above its songs`,
  )
  c.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    `${name}: it fits a phone`,
  )
  const [tab] = await Promise.all([x.waitForEvent('page'), p.tap('#list li:first-child a')])
  await tab.waitForLoadState()
  c.ok(
    opened[0] === 'https://open.spotify.com/track/madeup0' &&
      (await tab.evaluate(() => opener === null && document.referrer === '')),
    `${name}: a song opens in Spotify, in its own tab`,
    opened[0],
  )
  await tab.close()
  c.ok(
    !/Paper Lanterns|lanterns/.test(await kept()),
    `${name}: neither the search nor what was found is kept`,
  )
  await find('nothing')
  await said('found no songs')
  c.ok(true, `${name}: finding nothing is said plainly`)
  slow = 700
  await find('first')
  slow = 0
  await p.waitForTimeout(100)
  await find('second')
  await p.waitForFunction(
    () => document.querySelector('#list li:last-child b')?.textContent === 'second',
  )
  await p.waitForTimeout(900)
  c.ok(
    (await p.locator('#list li:last-child b').textContent()) === 'second',
    `${name}: a slow older search does not replace a newer one`,
  )
  busy = 429
  await find('a')
  await said('20 seconds')
  busy = 0
  c.ok(await p.isVisible('#form'), `${name}: a busy Spotify is said plainly, and stays connected`)
  await p.evaluate(() => {
    const k = JSON.parse(localStorage['calliope.spotify'])
    k.until = 0
    localStorage['calliope.spotify'] = JSON.stringify(k)
  })
  const n = tokens.length
  await find('later')
  await said('3 songs')
  c.ok(
    tokens.length === n + 1 && tokens.at(-1).grant_type === 'refresh_token',
    `${name}: after an hour it renews by itself`,
  )
  await p.tap('#disconnect')
  await said('Disconnected')
  c.ok(
    (await p.isVisible('#connect')) &&
      !(await kept()).includes('calliope.spotify') &&
      (await p.locator('#list li').count()) === 0,
    `${name}: Disconnect forgets everything here`,
  )
  await p.tap('#connect')
  await said('is connected')
  refuse = true
  await p.evaluate(() => {
    const k = JSON.parse(localStorage['calliope.spotify'])
    k.until = 0
    localStorage['calliope.spotify'] = JSON.stringify(k)
  })
  await find('a')
  await said('connect again')
  c.ok(await p.isVisible('#connect'), `${name}: a sign-in that has run out asks to connect again`)
  c.ok(!strays.length, `${name}: nothing else was contacted`, strays)
  c.ok(!errors.length, `${name}: no page errors, and nothing broke the policy`, errors)
  await x.close()
}
const each = async (name, launch) => {
  let b
  try {
    b = await silent(launch())
    await go(name, b)
  } catch (e) {
    c.ok(false, `${name}: stopped`, e.message.split('\n')[0])
  } finally {
    await b?.close()
  }
}
await Promise.all([
  each('chrome', () => chromium.launch({ executablePath: chromePath(), args: ['--mute-audio'] })),
  each('safari', () => webkit.launch()),
])
stop()
c.done()
process.exit(process.exitCode ?? 0)
