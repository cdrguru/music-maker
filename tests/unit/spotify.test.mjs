import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Spotify, challenge, songs } from '../../cloud/spotify/connect.js'
// Every song, code and key here is made up. Nothing goes to Spotify.
const box = () => {
  const m = new Map()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    m,
  }
}
const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers })
const make = (answers = []) => {
  const calls = [],
    store = box(),
    clock = { t: 1e12 }
  const s = new Spotify({
    id: 'a'.repeat(32),
    redirect: 'https://calliope.example/spotify/callback',
    store,
    now: () => clock.t,
    fetch: async (url, o = {}) => {
      calls.push({ url: String(url), body: o.body && Object.fromEntries(o.body), headers: o.headers })
      const a = answers.shift()
      if (!a) throw Error('no answer planned')
      if (a instanceof Error) throw a
      return typeof a === 'function' ? a() : a
    },
  })
  return { s, calls, store, clock, answers }
}
const track = (name, url = 'https://open.spotify.com/track/madeup1') => ({
  name,
  artists: [{ name: 'The Placeholders' }],
  external_urls: { spotify: url },
  popularity: 50,
})
const signedIn = async (answers = []) => {
  const x = make([json(200, { access_token: 'one', refresh_token: 'r1', expires_in: 3600 }), ...answers])
  const q = new URL(await x.s.start()).searchParams
  await x.s.finish(`?code=c&state=${q.get('state')}`)
  return x
}

test('the challenge is the one in RFC 7636', async () =>
  assert.equal(
    await challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
    'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
  ))
test('sign-in asks for no scopes and no secret, and the code is traded with its verifier', async () => {
  const x = make([json(200, { access_token: 'one', refresh_token: 'r1', expires_in: 3600 })]),
    u = new URL(await x.s.start()),
    q = u.searchParams
  assert.equal(u.origin + u.pathname, 'https://accounts.spotify.com/authorize')
  assert.deepEqual([...q.keys()].sort(), [
    'client_id',
    'code_challenge',
    'code_challenge_method',
    'redirect_uri',
    'response_type',
    'state',
  ])
  assert.equal(q.get('redirect_uri'), 'https://calliope.example/spotify/callback')
  assert.equal(q.get('code_challenge_method'), 'S256')
  await x.s.finish(`?code=c1&state=${q.get('state')}`)
  const { url, body } = x.calls[0]
  assert.equal(url, 'https://accounts.spotify.com/api/token')
  assert.deepEqual(Object.keys(body).sort(), [
    'client_id',
    'code',
    'code_verifier',
    'grant_type',
    'redirect_uri',
  ])
  assert.match(body.code_verifier, /^[\w.~-]{43,128}$/)
  assert.equal(await challenge(body.code_verifier), q.get('code_challenge'))
  assert.ok(x.s.connected)
})
test('an answer that is not ours, is old, is used twice or was refused connects nothing', async () => {
  const x = make(),
    state = async () => new URL(await x.s.start()).searchParams.get('state')
  await assert.rejects(x.s.finish('?code=c&state=x'), /did not start here/)
  await state()
  await assert.rejects(x.s.finish('?code=c&state=wrong'), /did not start here/)
  await state()
  await assert.rejects(x.s.finish('?code=c'), /did not start here/)
  let st = await state()
  x.clock.t += 11 * 60_000
  await assert.rejects(x.s.finish(`?code=c&state=${st}`), /too old/)
  st = await state()
  await assert.rejects(x.s.finish(`?error=access_denied&state=${st}`), /Nothing was changed/)
  await assert.rejects(x.s.finish(`?code=c&state=${st}`), /did not start here/)
  assert.equal(x.calls.length, 0)
  assert.ok(!x.s.connected)
})
test('search asks for ten songs and reads only the name, the artists and a Spotify address', async () => {
  const x = await signedIn([
    json(200, {
      tracks: {
        items: [
          track('Made Up Song'),
          track('Elsewhere', 'https://example.com/x'),
          track('Script', 'javascript:alert(1)'),
          { name: 'No address' },
        ],
      },
    }),
  ])
  assert.deepEqual(await x.s.find('  made up & more '), [
    { title: 'Made Up Song', by: 'The Placeholders', url: 'https://open.spotify.com/track/madeup1' },
  ])
  const u = new URL(x.calls[1].url)
  assert.equal(u.origin + u.pathname, 'https://api.spotify.com/v1/search')
  assert.deepEqual(Object.fromEntries(u.searchParams), {
    q: 'made up & more',
    type: 'track',
    limit: '10',
  })
  assert.equal(x.calls[1].headers.authorization, 'Bearer one')
  assert.ok(![...x.store.m.values()].join().includes('Made Up Song'), 'nothing found is kept')
  assert.deepEqual(songs({}), [])
  await assert.rejects(x.s.find(' '), /Type a song/)
})
test('an old key is renewed, and a replaced refresh token is kept', async () => {
  const x = await signedIn([
    json(200, { access_token: 'two', refresh_token: 'r2' }),
    json(200, {}),
    json(200, { access_token: 'three' }),
    json(200, {}),
  ])
  x.clock.t += 3600_000
  await x.s.find('a')
  assert.deepEqual(x.calls[1].body, {
    client_id: 'a'.repeat(32),
    grant_type: 'refresh_token',
    refresh_token: 'r1',
  })
  x.clock.t += 3600_000
  await x.s.find('b')
  assert.equal(x.calls[3].body.refresh_token, 'r2')
  assert.equal(JSON.parse(x.store.getItem('calliope.spotify')).refresh, 'r2')
})
test('a refused key is renewed once, and then the person is asked to connect again', async () => {
  const x = await signedIn([
    json(401, {}),
    json(200, { access_token: 'two' }),
    json(200, { tracks: { items: [track('A')] } }),
  ])
  assert.equal((await x.s.find('a')).length, 1)
  const y = await signedIn([json(401, {}), json(200, { access_token: 'two' }), json(401, {})])
  await assert.rejects(y.s.find('a'), (e) => e.again)
  assert.ok(!y.s.connected)
})
test('only a sign-in that is over is thrown away', async () => {
  for (const a of [json(500, {}), json(429, {}), Error('offline')]) {
    const x = await signedIn([a])
    x.clock.t += 3600_000
    await assert.rejects(x.s.find('a'), /could not reach/)
    assert.ok(x.s.connected)
  }
  const x = await signedIn([json(400, { error: 'invalid_grant' })])
  x.clock.t += 3600_000
  await assert.rejects(x.s.find('a'), (e) => e.again)
  assert.ok(!x.s.connected)
})
test('limits are said plainly', async () => {
  const x = await signedIn([
    json(429, {}, { 'retry-after': '30' }),
    json(429, {}, { 'retry-after': '600' }),
    json(403, {}),
  ])
  await assert.rejects(x.s.find('a'), /30 seconds/)
  await assert.rejects(x.s.find('a'), /10 minutes/)
  await assert.rejects(x.s.find('a'), /Premium/)
  assert.ok(x.s.connected)
})
test('disconnecting while a key is being renewed stays disconnected', async () => {
  const x = await signedIn()
  x.clock.t += 3600_000
  x.answers.push(() => {
    x.s.disconnect()
    return json(200, { access_token: 'two', refresh_token: 'r2' })
  })
  await assert.rejects(x.s.find('a'), (e) => e.again)
  assert.ok(!x.s.connected)
})
test('the page loads nothing of Calliope, so what Spotify finds cannot reach Kai', () => {
  const dir = new URL('../../cloud/spotify/', import.meta.url),
    from = fs
      .readdirSync(dir)
      .flatMap((f) =>
        [
          ...fs
            .readFileSync(new URL(f, dir), 'utf8')
            .matchAll(/(?:from|import|src=)\s*\(?['"]([^'"]+)['"]/g),
        ].map((m) => m[1]),
      )
  assert.deepEqual(from.sort(), ['./connect.js', './setup.js', '/spotify/logo.svg', '/spotify/page.js'])
  assert.ok(
    !/api\/connect|openai|LiveVoice/i.test(
      fs
        .readdirSync(dir)
        .map((f) => fs.readFileSync(new URL(f, dir), 'utf8'))
        .join(),
    ),
  )
})
