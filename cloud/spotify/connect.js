// Signs in to Spotify with a code and PKCE, so there is no client secret and no server. It asks for no scopes: search reads public information only.
// Nothing found here may reach Kai or any other model. That is why this page loads none of Calliope's own code. See docs/SPOTIFY.md.
const SIGN_IN = 'https://accounts.spotify.com/authorize',
  TOKEN = 'https://accounts.spotify.com/api/token',
  SEARCH = 'https://api.spotify.com/v1/search'
const KEPT = 'calliope.spotify',
  ASKED = 'calliope.spotify.asked',
  TEN_MINUTES = 600_000
const url64 = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
const random = (n) => url64(crypto.getRandomValues(new Uint8Array(n)))
export const challenge = async (verifier) =>
  url64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
const say = (text, more) => Object.assign(Error(text), more)
const AGAIN = 'Spotify needs you to connect again.',
  AWAY = 'I could not reach Spotify. Try again in a moment.'

// Only a song's name, its artists and its own Spotify address are read. An address anywhere else is dropped.
export const songs = (found) =>
  (found?.tracks?.items ?? []).flatMap((t) => {
    let url
    try {
      url = new URL(t.external_urls.spotify)
    } catch {
      return []
    }
    return t.name && url.origin === 'https://open.spotify.com'
      ? [
          {
            title: String(t.name),
            by: (t.artists ?? [])
              .map((a) => a.name)
              .filter(Boolean)
              .join(', '),
            url: url.href,
          },
        ]
      : []
  })

export class Spotify {
  // `lock` makes two tabs take turns, because Spotify may replace the refresh token each time it is used.
  constructor({ id, redirect, store, fetch, now = Date.now, lock = (go) => go() }) {
    Object.assign(this, { id, redirect, store, fetch, now, lock })
  }
  read(k) {
    try {
      return JSON.parse(this.store.getItem(k))
    } catch {
      return null
    }
  }
  write(k, v) {
    this.store.setItem(k, JSON.stringify(v))
  }
  get connected() {
    return !!this.read(KEPT)?.refresh
  }
  disconnect() {
    this.store.removeItem(KEPT)
    this.store.removeItem(ASKED)
  }

  // The address to go to. What proves the answer is ours stays in this browser for ten minutes.
  async start() {
    const verifier = random(64),
      state = random(24)
    this.write(ASKED, { verifier, state, at: this.now() })
    return `${SIGN_IN}?${new URLSearchParams({ client_id: this.id, response_type: 'code', redirect_uri: this.redirect, state, code_challenge_method: 'S256', code_challenge: await challenge(verifier) })}`
  }
  // What Spotify sent back. It is used once, whether or not it works.
  async finish(query) {
    const q = new URLSearchParams(query),
      asked = this.read(ASKED)
    this.store.removeItem(ASKED)
    if (
      !asked ||
      !q.get('state') ||
      q.get('state') !== asked.state ||
      this.now() - asked.at > TEN_MINUTES
    )
      throw say('That sign-in was too old, or did not start here. Try Connect Spotify again.')
    if (q.get('error'))
      throw say(
        q.get('error') === 'access_denied'
          ? 'Spotify was not connected. Nothing was changed.'
          : 'Spotify could not finish that. Try Connect Spotify again.',
      )
    if (!q.get('code')) throw say('Spotify sent no answer. Try Connect Spotify again.')
    const r = await this.token({
      grant_type: 'authorization_code',
      code: q.get('code'),
      redirect_uri: this.redirect,
      code_verifier: asked.verifier,
    })
    if (!r.ok) throw say('Spotify did not accept that sign-in. Try Connect Spotify again.')
    await this.keep(r)
  }
  async token(more) {
    try {
      return await this.fetch(TOKEN, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: this.id, ...more }),
      })
    } catch {
      throw say(AWAY)
    }
  }
  async keep(r, before) {
    const t = await r.json(),
      refresh = t.refresh_token ?? before
    if (!t.access_token || !refresh) throw say('Spotify gave an answer I do not understand.')
    this.write(KEPT, {
      access: t.access_token,
      refresh,
      until: this.now() + (t.expires_in ?? 3600) * 1000 - 60_000,
    })
    return t.access_token
  }
  // A key that still works. `bad` is one that Spotify has just refused.
  access(bad) {
    return this.lock(async () => {
      const k = this.read(KEPT)
      if (!k?.refresh) throw say(AGAIN, { again: true })
      if (k.access !== bad && this.now() < k.until) return k.access
      const r = await this.token({ grant_type: 'refresh_token', refresh_token: k.refresh })
      if (r.ok) {
        if (this.read(KEPT)?.refresh !== k.refresh) throw say(AGAIN, { again: true })
        return this.keep(r, k.refresh)
      } // disconnected while it was away
      // Only a sign-in that is really over is thrown away. A busy Spotify is not.
      if (r.status === 400 && (await r.json().catch(() => ({}))).error === 'invalid_grant') {
        this.disconnect()
        throw say(AGAIN, { again: true })
      }
      throw say(AWAY)
    })
  }
  async find(text) {
    const q = String(text ?? '')
      .trim()
      .slice(0, 250)
    if (!q) throw say('Type a song or an artist first.')
    const ask = async (key) => {
      try {
        return await this.fetch(`${SEARCH}?${new URLSearchParams({ q, type: 'track', limit: 10 })}`, {
          headers: { authorization: `Bearer ${key}` },
        })
      } catch {
        throw say(AWAY)
      }
    }
    const key = await this.access()
    let r = await ask(key)
    if (r.status === 401) r = await ask(await this.access(key))
    if (r.status === 401) {
      this.disconnect()
      throw say(AGAIN, { again: true })
    }
    if (r.status === 403)
      throw say(
        'Spotify did not allow that. This account may need Premium, or may not be on the list for this app.',
      )
    if (r.status === 429) {
      const s = +r.headers.get('retry-after')
      throw say(
        s > 0
          ? `Spotify is busy. Try again in ${s < 90 ? `${s} seconds` : `${Math.ceil(s / 60)} minutes`}.`
          : 'Spotify is busy. Try again in a little while.',
      )
    }
    if (!r.ok) throw say(AWAY)
    return songs(await r.json())
  }
}
