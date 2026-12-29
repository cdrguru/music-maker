// The band: Claude, Codex, Gemini and Grok, each through the owner's own command-line sign-in.
// The child inherits only selected variables. Each CLI can still read its own account settings.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const HOME = os.homedir(),
  BIN = [
    path.join(HOME, '.local/bin'),
    path.join(HOME, '.grok/bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
  ]
const find = (n) => BIN.map((d) => path.join(d, n)).find((p) => fs.existsSync(p))
const DENY = JSON.stringify({
  permissions: { allow: [], deny: ['read_file(*)', 'write_file(*)', 'edit_file(*)', 'command(*)'] },
})
const env = () => {
  const e = { PATH: [...BIN, '/usr/bin', '/bin'].join(':') }
  for (const k of ['HOME', 'USER', 'LOGNAME', 'TMPDIR', 'LANG', 'SHELL'])
    if (process.env[k]) e[k] = process.env[k]
  return e
}

export const PARTNERS = {
  claude: {
    name: 'Claude',
    bin: 'claude',
    signIn: 'claude auth login',
    check: ['auth', 'status'],
    ok: (o) => /"loggedIn":\s*true/.test(o),
    args: (sys, _p, o) => [
      '-p',
      '--model',
      o.model ?? 'opus',
      '--effort',
      o.effort ?? 'low',
      '--tools',
      '',
      '--strict-mcp-config',
      '--setting-sources',
      '',
      '--no-session-persistence',
      '--output-format',
      'json',
      '--system-prompt',
      sys,
    ],
    stdin: (_s, p) => p,
    read: (o) => JSON.parse(o).result,
  },
  codex: {
    name: 'Codex',
    bin: 'codex',
    signIn: 'codex login',
    check: ['login', 'status'],
    ok: (o) => /logged in/i.test(o) && !/not logged in/i.test(o),
    args: (_s, _p, o) => [
      'exec',
      '-m',
      o.model ?? 'gpt-6.3-astra',
      '-c',
      `model_reasoning_effort=${o.effort ?? 'low'}`,
      '-c',
      'service_tier=priority',
      '-s',
      'read-only',
      '--skip-git-repo-check',
      '--ephemeral',
      '--ignore-user-config',
      '--ignore-rules',
      '--no-subagents',
      ...[
        'shell_tool',
        'browser_use',
        'computer_use',
        'plugins',
        'apps',
        'view_image',
        'image_generation',
      ].flatMap((f) => ['--disable', f]),
      '-',
    ],
    stdin: (s, p) => `${s}\n\n${p}`,
    read: (o) => o,
  },
  gemini: {
    name: 'Gemini',
    bin: 'agy',
    signIn: 'agy login',
    check: null,
    args: (s, p, o) => [
      '--model',
      o.model ?? 'gemini-4-neon-low',
      '--print-timeout',
      '140s',
      '--output-format',
      'json',
      '--disable-slash-commands',
      '--settings',
      DENY,
      '-p',
      `${s}\n\n${p}`,
    ],
    stdin: () => '',
    read: (o) =>
      JSON.parse(
        o
          .trim()
          .split('\n')
          .filter((l) => l.startsWith('{'))
          .at(-1),
      ).response,
  },
  grok: {
    name: 'Grok',
    bin: 'grok',
    signIn: 'grok login',
    check: ['models'],
    ok: (o) => !/not authenticated|not signed in|not logged in/i.test(o),
    args: (_s, _p, o, dir) => [
      '--prompt-file',
      path.join(dir, 'prompt.txt'),
      '-m',
      o.model ?? 'grok-4.7-build-fast',
      ...(o.effort ? ['--reasoning-effort', o.effort] : []),
      '--no-memory',
      '--no-plan',
      '--no-subagents',
      '--disable-web-search',
      '--tools',
      '',
      '--max-turns',
      '1',
      '--output-format',
      'plain',
    ],
    file: true,
    stdin: () => '',
    read: (o) => o,
  },
}

function run(p, args, { input = '', signal, timeout, cwd }) {
  return new Promise((resolve, reject) => {
    const c = spawn(find(p.bin), args, {
      cwd,
      env: env(),
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: true,
    })
    let out = '',
      err = '',
      why = null
    const kill = (w) => {
      why = w
      try {
        process.kill(-c.pid, 'SIGTERM')
      } catch {}
    }
    const t = setTimeout(() => kill('timeout'), timeout),
      stop = () => kill('stopped')
    if (signal?.aborted) stop()
    signal?.addEventListener('abort', stop, { once: true })
    c.stdout.on('data', (d) => {
      if (out.length < 4e5) out += d
    })
    c.stderr.on('data', (d) => {
      if (err.length < 4e4) err += d
    })
    c.on('error', reject)
    c.stdin.on('error', () => {})
    c.stdin.end(input)
    c.on('close', (code) => {
      clearTimeout(t)
      signal?.removeEventListener('abort', stop)
      resolve({ code, out, err, why })
    })
  })
}
// The first complete JSON object in a reply, whatever is wrapped round it.
export function firstJson(text) {
  for (let i = text.indexOf('{'); i >= 0; i = text.indexOf('{', i + 1)) {
    let depth = 0,
      str = false
    for (let k = i; k < text.length; k++) {
      const ch = text[k]
      if (str) {
        if (ch === '\\') k++
        else if (ch === '"') str = false
      } else if (ch === '"') str = true
      else if (ch === '{') depth++
      else if (ch === '}' && --depth === 0) {
        try {
          const v = JSON.parse(text.slice(i, k + 1))
          if ('reply' in v || 'calls' in v) return v
        } catch {}
        break
      }
    }
  }
  return null
}

// Each partner names these fields a little differently. They mean the same thing.
export const normal = (calls) =>
  (Array.isArray(calls) ? calls : []).slice(0, 6).map((c) => {
    const f = c?.function && typeof c.function === 'object' ? c.function : (c ?? {})
    let args = f.args ?? f.arguments ?? f.parameters ?? f.input
    if (typeof args === 'string')
      try {
        args = JSON.parse(args)
      } catch {
        args = {}
      }
    if (!args || typeof args !== 'object') {
      const { name, tool, type, id, ...rest } = f
      args = rest
    }
    return {
      name: String(f.name ?? f.tool ?? (typeof c?.function === 'string' ? c.function : '')),
      args,
    }
  })
let cache = null
export async function partnerStatus(fresh) {
  if (cache && !fresh && Date.now() - cache.at < 60000) return cache.v
  const v = {}
  await Promise.all(
    Object.entries(PARTNERS).map(async ([id, p]) => {
      if (!find(p.bin))
        return (v[id] = {
          name: p.name,
          state: 'missing',
          note: `${p.name}'s command-line app is not installed.`,
        })
      if (!p.check) return (v[id] = { name: p.name, state: 'ready' })
      try {
        const r = await run(p, p.check, { timeout: 12000, cwd: os.tmpdir() }),
          ok = r.code === 0 && p.ok(r.out + r.err)
        v[id] = ok
          ? { name: p.name, state: 'ready' }
          : {
              name: p.name,
              state: 'signed-out',
              note: `${p.name} needs you to sign in once: run "${p.signIn}" in Terminal.`,
            }
      } catch {
        v[id] = { name: p.name, state: 'missing', note: `${p.name} did not start.` }
      }
    }),
  )
  cache = { at: Date.now(), v }
  return v
}
export async function askPartner(id, system, prompt, { signal, options = {} }) {
  const p = Object.hasOwn(PARTNERS, id) ? PARTNERS[id] : null
  if (!p) throw Object.assign(Error('There is no such partner.'), { status: 400 })
  if (!find(p.bin))
    throw Object.assign(Error(`${p.name}'s command-line app is not installed.`), { status: 503 })
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'musicmaker-band-')) // an empty working directory, not a sandbox
  try {
    if (p.file) fs.writeFileSync(path.join(dir, 'prompt.txt'), `${system}\n\n${prompt}`)
    const t = Date.now(),
      r = await run(p, p.args(system, prompt, options, dir), {
        input: p.stdin(system, prompt),
        signal,
        timeout: 150000,
        cwd: dir,
      })
    if (r.why === 'stopped') throw Object.assign(Error('Stopped.'), { status: 499 })
    if (r.why)
      throw Object.assign(Error(`${p.name} took too long, so nothing was changed.`), { status: 504 })
    if (
      /not signed in|not logged in|please (?:run|log)|authenticat/i.test(r.err + (r.code ? r.out : ''))
    ) {
      cache = null
      throw Object.assign(Error(`${p.name} needs you to sign in once: run "${p.signIn}" in Terminal.`), {
        status: 503,
      })
    }
    let text = ''
    try {
      text = p.read(r.out) ?? ''
    } catch {}
    const answer = firstJson(text)
    if (!answer)
      throw Object.assign(
        Error(
          r.code
            ? `${p.name} could not answer (it may be out of plan allowance).`
            : `${p.name} answered in a form the band could not use.`,
        ),
        { status: 502 },
      )
    console.log(`${p.name} answered in ${((Date.now() - t) / 1000).toFixed(1)} s`)
    return {
      answer: {
        reply: String(answer.reply ?? ''),
        ...(answer.briefs ? { title: String(answer.title ?? ''), briefs: answer.briefs } : {}),
        calls: normal(answer.calls),
      },
      ms: Date.now() - t,
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
