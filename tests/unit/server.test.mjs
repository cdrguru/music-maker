// Exercise the shipped HTTP handler with a disposable song store. No provider
// connection is required, even for the cloud consent test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { request } from 'node:http'
import { mkdtemp, rm, symlink } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

test(
  'the loopback server rejects foreign pages, links and unapproved providers',
  { timeout: 15000 },
  async (t) => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'musicmaker-http-'))
    const server = spawn(process.execPath, ['server/server.mjs'], {
      env: {
        ...process.env,
        PORT: '0',
        MUSICMAKER_SESSIONS: dir,
        MUSICMAKER_NO_SPEECH: '1',
        MUSICMAKER_LLM_URL: 'https://example.com/v1',
      },
    })
    t.after(async () => {
      server.kill()
      await rm(dir, { recursive: true, force: true })
    })
    const [line] = await once(server.stdout, 'data')
    const base = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    const status = (url, headers = {}, body) =>
      new Promise((resolve, reject) => {
        const req = request(base + url, { headers, method: body ? 'POST' : 'GET' }, (res) => {
          res.resume()
          resolve(res.statusCode)
        })
        req.on('error', reject)
        req.end(body)
      })
    assert.equal(await status('/'), 200)
    assert.equal(await status('/api/health', { host: 'example.com' }), 403)
    assert.equal(await status('/api/health', { origin: 'https://example.com' }), 403)
    assert.equal(await status('/api/chat', { 'sec-fetch-site': 'cross-site' }, '{}'), 403)
    assert.equal(await status('/api/chat', {}, '{"messages":[]}'), 403)
    assert.equal(await status('/api/partners'), 404)
    assert.equal(await status('/api/partners', {}, '{}'), 403)
    assert.equal(await status('/api/partner', {}, '{}'), 403)
    assert.equal(
      await status('/api/partner', {}, '{"consent":true,"who":"unknown","system":"","prompt":""}'),
      400,
    )
    assert.equal(await status('/..%2fpackage.json'), 403)
    assert.equal(await status('/api/sessions/invalid%2fname'), 400)
    await symlink(os.tmpdir(), path.join(dir, 'link'), process.platform === 'win32' ? 'junction' : 'dir')
    assert.equal(await status('/api/sessions/link'), 403)
  },
)
