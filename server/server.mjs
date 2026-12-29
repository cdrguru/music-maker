// MusicMaker's local server. Loopback only, no runtime dependencies.
import { randomUUID } from 'node:crypto'
import http from 'node:http'
import fs from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, execFile } from 'node:child_process'
import os from 'node:os'
import { createInterface } from 'node:readline'
import { askPartner, partnerStatus } from './partners.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC = path.join(ROOT, 'public')
const SESSIONS = process.env.MUSICMAKER_SESSIONS ?? path.join(ROOT, 'sessions')
const read = (f) => JSON.parse(readFileSync(path.join(ROOT, f), 'utf8'))
const base = read('config.example.json'),
  own = existsSync(path.join(ROOT, 'config.json')) ? read('config.json') : {}
const config = {
  ...base,
  ...own,
  llm: { ...base.llm, ...own.llm },
  speech: { ...base.speech, ...own.speech },
  partners: { ...base.partners, ...own.partners },
}
if (process.env.MUSICMAKER_LLM_URL) config.llm.baseUrl = process.env.MUSICMAKER_LLM_URL
const PORT = Number(process.env.PORT ?? config.port)
const BUILD = 'band-1'
const LOOP = new Set(['127.0.0.1', 'localhost', '[::1]'])
const cloud = !LOOP.has(new URL(config.llm.baseUrl).hostname)
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}
const fail = (status, message) => Object.assign(Error(message), { status })

// Speech worker
const speech = { stt: 'off', tts: 'off', detail: {}, wait: new Map(), n: 0, proc: null }
function startSpeech() {
  const py = path.join(ROOT, '.venv/bin/python')
  if (process.env.MUSICMAKER_NO_SPEECH || !existsSync(py)) {
    speech.detail.all = 'Speech is not installed. Run ./setup-speech.command once.'
    return
  }
  speech.stt = speech.tts = 'loading'
  const p = (speech.proc = spawn(
    py,
    [path.join(ROOT, 'server/speech.py'), config.speech.stt, config.speech.ttsVoice],
    { stdio: ['pipe', 'pipe', 'ignore'] },
  ))
  createInterface({ input: p.stdout }).on('line', (l) => {
    let m
    try {
      m = JSON.parse(l)
    } catch {
      return
    }
    if (m.ready) speech[m.ready] = 'ready'
    else if (m.failed) {
      speech[m.failed] = 'failed'
      speech.detail[m.failed] = m.error
    } else {
      const w = speech.wait.get(m.id)
      speech.wait.delete(m.id)
      if (w) m.error ? w.reject(fail(500, m.error)) : w.resolve(m)
    }
  })
  p.on('error', () => {})
  p.stdin.on('error', () => {})
  p.on('exit', () => {
    speech.stt = speech.tts = 'failed'
    speech.detail.all = 'The speech worker stopped. Restart MusicMaker.'
    for (const w of speech.wait.values()) w.reject(fail(503, speech.detail.all))
    speech.wait.clear()
  })
}
function ask(kind, body, limit = 30000) {
  const need = kind === 'rap' ? 'tts' : kind
  if (speech[need] !== 'ready')
    throw fail(
      503,
      speech[need] === 'loading'
        ? 'Speech is still loading. Try again in a few seconds.'
        : (speech.detail[need] ?? speech.detail.all ?? 'Speech is not available.'),
    )
  const id = ++speech.n
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      speech.wait.delete(id)
      reject(fail(504, 'Speech took too long.'))
    }, limit)
    speech.wait.set(id, {
      resolve: (v) => {
        clearTimeout(t)
        resolve(v)
      },
      reject: (e) => {
        clearTimeout(t)
        reject(e)
      },
    })
    speech.proc.stdin.write(JSON.stringify({ id, do: kind, ...body }) + '\n')
  })
}

// Language model
const headers = () => ({
  'content-type': 'application/json',
  ...(config.llm.apiKeyEnv && process.env[config.llm.apiKeyEnv]
    ? { authorization: `Bearer ${process.env[config.llm.apiKeyEnv]}` }
    : {}),
})
let llmCache = { at: 0, v: null }
async function llmStatus() {
  if (Date.now() - llmCache.at < 4000) return llmCache.v
  const v = {
    ok: false,
    model: config.llm.model,
    label: config.llm.label,
    cloud,
    host: new URL(config.llm.baseUrl).host,
  }
  if (cloud && !config.llm.allowCloud)
    v.why = 'The configured AI is not on this Mac and allowCloud is false.'
  else if (cloud) {
    v.ok = !config.llm.apiKeyEnv || !!process.env[config.llm.apiKeyEnv]
    if (!v.ok) v.why = `Set ${config.llm.apiKeyEnv} before starting MusicMaker.`
  } else
    try {
      const r = await fetch(`${config.llm.baseUrl}/models`, {
        redirect: 'error',
        headers: headers(),
        signal: AbortSignal.timeout(1500),
      })
      v.ok = r.ok && (await r.json()).data.some((m) => m.id === config.llm.model)
      if (!v.ok) v.why = `LM Studio is running but does not list ${config.llm.model}.`
    } catch {
      v.why = 'LM Studio is not running. Start its local server, then press Check again.'
    }
  llmCache = { at: Date.now(), v }
  return v
}
async function chat(body, signal) {
  if (cloud && !(config.llm.allowCloud && body.cloudConsent === true))
    throw fail(403, 'Cloud AI is off until you allow it.')
  if (!Array.isArray(body.messages) || body.messages.length > 40) throw fail(400, 'Bad request.')
  const r = await fetch(`${config.llm.baseUrl}/chat/completions`, {
    method: 'POST',
    redirect: 'error',
    headers: headers(),
    signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
    body: JSON.stringify({
      model: config.llm.model,
      messages: body.messages,
      tools: body.tools,
      tool_choice: body.tools ? body.tool_choice : undefined,
      max_tokens: Math.min(1500, body.max_tokens ?? 1200),
      temperature: 0.2,
      ...config.llm.extraBody,
    }),
  }).catch((e) => {
    throw fail(
      502,
      e.name === 'TimeoutError'
        ? 'The AI took too long.'
        : 'The AI is not reachable. The built-in commands still work.',
    )
  })
  if (!r.ok) throw fail(502, `The AI answered with an error (${r.status}).`)
  const m = (await r.json()).choices?.[0]?.message
  if (!m) throw fail(502, 'The AI sent an empty answer.')
  return { message: { content: m.content ?? '', tool_calls: m.tool_calls } }
}

// Sessions: one folder each, written whole and then moved into place.
const ID = /^[a-z0-9-]{3,60}$/
const sessionDir = async (id) => {
  if (!ID.test(id)) throw fail(400, 'Bad session id.')
  const dir = path.join(SESSIONS, id)
  await rejectLink(dir)
  return dir
}
async function rejectLink(file) {
  const stat = await fs.lstat(file).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (stat?.isSymbolicLink()) throw fail(403, 'Links are not allowed here.')
}
async function writeAtomic(f, data) {
  const tmp = `${f}.${randomUUID()}.tmp`
  await fs.writeFile(tmp, data, { flag: 'wx' })
  await fs.rename(tmp, f)
}
async function listSessions() {
  const out = []
  for (const d of await fs.readdir(SESSIONS).catch(() => []))
    try {
      const file = path.join(await sessionDir(d), 'session.json')
      await rejectLink(file)
      const s = JSON.parse(await fs.readFile(file, 'utf8'))
      if (typeof s.savedAt !== 'string') continue
      out.push({
        id: s.id,
        name: s.name,
        savedAt: s.savedAt,
        bpm: s.arr.bpm,
        parts: s.arr.tracks.length,
        round: s.arr.round,
      })
    } catch {}
  return out.sort((a, b) => b.savedAt.localeCompare(a.savedAt))
}

async function bodyOf(req, max) {
  const c = []
  let n = 0
  for await (const b of req) {
    n += b.length
    if (n > max) throw fail(413, 'That is too large.')
    c.push(b)
  }
  return Buffer.concat(c)
}
const jsonOf = async (req, max = 8e6) => {
  try {
    return JSON.parse(await bodyOf(req, max))
  } catch (e) {
    throw e.status ? e : fail(400, 'Bad JSON.')
  }
}

async function api(req, url, signal) {
  const p = url.pathname,
    m = req.method
  if (m === 'GET' && p === '/api/health')
    return {
      app: 'musicmaker',
      build: BUILD,
      llm: await llmStatus(),
      stt: { state: speech.stt, detail: speech.detail.stt ?? speech.detail.all },
      tts: {
        state: speech.tts,
        detail: speech.detail.tts ?? speech.detail.all,
        voice: config.speech.ttsVoice,
      },
    }
  if (m === 'POST' && p === '/api/chat') return chat(await jsonOf(req), signal)
  // A sign-in check starts external CLIs, so a simple page load must not trigger it.
  if (m === 'POST' && p === '/api/partners') {
    const body = await jsonOf(req, 1024)
    if (body?.consent !== true) throw fail(403, 'Check sign-ins in the Band panel first.')
    return partnerStatus(body.fresh === true)
  }
  if (m === 'POST' && p === '/api/partner') {
    const b = await jsonOf(req, 4e5)
    if (b.consent !== true) throw fail(403, 'Turn on the band under Partners first.')
    if (typeof b.system !== 'string' || typeof b.prompt !== 'string') throw fail(400, 'Bad request.')
    return askPartner(b.who, b.system, b.prompt, { signal, options: config.partners[b.who] })
  }
  if (m === 'POST' && p === '/api/rap') {
    const b = await jsonOf(req, 1e5),
      n = (v, lo, hi) => {
        if (!(typeof v === 'number' && v >= lo && v <= hi)) throw fail(400, 'Bad rap timing.')
        return v
      }
    if (
      !Array.isArray(b.lines) ||
      !b.lines.length ||
      b.lines.length > 16 ||
      b.lines.some((l) => typeof l !== 'string' || l.length > 140)
    )
      throw fail(400, 'A verse is 1 to 16 short lines.')
    const r = await ask(
      'rap',
      {
        lines: b.lines,
        bpm: n(b.bpm, 30, 260),
        bpb: n(b.bpb, 2, 7),
        barsPerLine: n(b.barsPerLine, 1, 4),
        voice: config.speech[{ hook: 'hookVoice', dj: 'djVoice' }[b.kind] ?? 'rapVoice'],
      },
      90000,
    )
    return { rate: r.rate, onsets: r.onsets, pcm: r.pcm }
  }
  if (m === 'POST' && p === '/api/listen') {
    // one recorded pass: a JSON line, then the raw channels in the same order
    const b = await bodyOf(req, 2e8),
      nl = b.indexOf(10),
      meta = JSON.parse(b.subarray(0, nl)),
      size = Math.round(meta.duration * meta.rate) * 4
    if (
      !Array.isArray(meta.tracks) ||
      meta.tracks.length > 16 ||
      b.length !== nl + 1 + size * meta.tracks.length
    )
      throw fail(400, 'Bad recording.')
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'musicmaker-listen-'))
    try {
      await Promise.all([
        fs.writeFile(path.join(dir, 'capture.json'), JSON.stringify(meta)),
        ...meta.tracks.map((_, i) =>
          fs.writeFile(
            path.join(dir, `${i}.f32`),
            b.subarray(nl + 1 + i * size, nl + 1 + (i + 1) * size),
          ),
        ),
      ])
      return await new Promise((ok, no) =>
        execFile(
          path.join(ROOT, '.venv/bin/python'),
          [path.join(ROOT, 'server/listen.py'), dir],
          { timeout: 30000, maxBuffer: 1e6 },
          (e, out) => {
            try {
              if (e) throw e
              ok(JSON.parse(out))
            } catch {
              no(fail(503, 'The listening check did not run.'))
            }
          },
        ),
      )
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  }
  if (m === 'POST' && p === '/api/stt')
    return { text: (await ask('stt', { wav: (await bodyOf(req, 8e6)).toString('base64') })).text }
  if (m === 'POST' && p === '/api/tts') {
    const j = await jsonOf(req, 1e5),
      t = String(j.text ?? '').slice(0, 600),
      voice = /^[a-z]{2,20}$/.test(j.voice ?? '') ? j.voice : undefined
    if (!t) throw fail(400, 'Nothing to say.')
    return Buffer.from((await ask('tts', { text: t, voice })).wav, 'base64')
  }
  if (m === 'GET' && p === '/api/sessions') return listSessions()
  const s = /^\/api\/sessions\/([^/]+)(?:\/audio\/([^/]+))?$/.exec(p)
  if (s) {
    const dir = await sessionDir(s[1])
    await rejectLink(path.join(dir, 'session.json'))
    if (s[2]) {
      if (!ID.test(s[2])) throw fail(400, 'Bad audio id.')
      const f = path.join(dir, `${s[2]}.f32`)
      await rejectLink(f)
      if (m === 'PUT') {
        const b = await bodyOf(req, 2e8)
        await fs.mkdir(dir, { recursive: true })
        await writeAtomic(f, b)
        return { ok: true }
      }
      if (m === 'GET')
        return fs.readFile(f).catch(() => {
          throw fail(404, 'That mic loop is missing.')
        })
    } else {
      if (m === 'PUT') {
        const d = await jsonOf(req, 3e7)
        if (d.format !== 'musicmaker-session' || d.id !== s[1])
          throw fail(400, 'Not a MusicMaker session.')
        await fs.mkdir(dir, { recursive: true })
        await writeAtomic(path.join(dir, 'session.json'), JSON.stringify(d, null, 1))
        return { ok: true, savedAt: d.savedAt }
      }
      if (m === 'GET')
        return JSON.parse(
          await fs.readFile(path.join(dir, 'session.json'), 'utf8').catch(() => {
            throw fail(404, 'That session is not on this Mac.')
          }),
        )
    }
  }
  throw fail(404, 'Not found.')
}

const server = http.createServer(async (req, res) => {
  const send = (status, type, data) => {
    res.writeHead(status, {
      'content-type': type,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'cross-origin-resource-policy': 'same-origin',
      'referrer-policy': 'no-referrer',
      'content-security-policy':
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'",
    })
    res.end(data)
  }
  const ctrl = new AbortController()
  res.on('close', () => {
    if (!res.writableEnded) ctrl.abort()
  })
  try {
    // Only this Mac, and only this page: a web page elsewhere cannot reach the API through the browser.
    const host = String(req.headers.host ?? '').replace(/:\d+$/, '')
    if (!LOOP.has(host)) throw fail(403, 'Local use only.')
    if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`)
      throw fail(403, 'Local use only.')
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname.startsWith('/api/')) {
      if (
        !['GET', 'HEAD'].includes(req.method) &&
        req.headers['sec-fetch-site'] &&
        req.headers['sec-fetch-site'] !== 'same-origin'
      )
        throw fail(403, 'Local use only.')
      const out = await api(req, url, ctrl.signal)
      return Buffer.isBuffer(out)
        ? send(200, url.pathname === '/api/tts' ? 'audio/wav' : 'application/octet-stream', out)
        : send(200, 'application/json', JSON.stringify(out))
    }
    if (url.pathname === '/parlor') {
      res.writeHead(302, { location: '/parlor/' })
      return res.end()
    }
    const f = path.normalize(
      path.join(
        PUBLIC,
        decodeURIComponent(url.pathname) + (url.pathname.endsWith('/') ? 'index.html' : ''),
      ),
    )
    if (!f.startsWith(PUBLIC + path.sep)) throw fail(403, 'No.')
    const real = await fs.realpath(f).catch(() => {
      throw fail(404, 'Not found.')
    })
    if (!real.startsWith((await fs.realpath(PUBLIC)) + path.sep)) throw fail(403, 'Local files only.')
    const data = await fs.readFile(real).catch(() => {
      throw fail(404, 'Not found.')
    })
    send(200, TYPES[path.extname(f)] ?? 'application/octet-stream', data)
  } catch (e) {
    if (!e.status) console.error(e.message)
    if (!res.headersSent)
      send(
        e.status ?? 500,
        'application/json',
        JSON.stringify({ error: e.status ? e.message : 'Something went wrong in the local server.' }),
      )
  }
})
server.on('error', (e) => {
  console.error(
    e.code === 'EADDRINUSE'
      ? `Port ${PORT} is already in use. MusicMaker may already be open at http://127.0.0.1:${PORT}`
      : e.message,
  )
  process.exit(1)
})
server.listen(PORT, '127.0.0.1', () => {
  console.log(`MusicMaker is ready at http://127.0.0.1:${server.address().port}`)
  startSpeech()
})
const bye = () => {
  speech.proc?.kill()
  process.exit(0)
}
process.on('SIGINT', bye)
process.on('SIGTERM', bye)
