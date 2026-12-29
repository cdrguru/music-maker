// A browser check that breaks, or is stopped from outside, must not leave its server or its temporary songs behind.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { ROOT, checker } from './lib.mjs'
const { ok, done } = checker('cleanup'),
  wait = (ms) => new Promise((r) => setTimeout(r, ms))
const open = (port) =>
  new Promise((r) => {
    const s = net.connect(port, '127.0.0.1', () => {
      s.destroy()
      r(true)
    })
    s.on('error', () => r(false))
  })
const until = async (f, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(100)) if (await f()) return true
  return false
}
await Promise.all(
  [
    ['breaks while loading', 4787, `() => { throw Error('broken on purpose') }`],
    ['is stopped from outside', 4788, `() => false`],
  ].map(async ([what, port, ready]) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'musicmaker-cleanup-'))
    const run = spawn(
      'node',
      [
        '--input-type=module',
        '-e',
        `import { start } from ${JSON.stringify(path.join(ROOT, 'tests/browser/lib.mjs'))}; await start({ port: ${port}, ready: ${ready} })`,
      ],
      { cwd: ROOT, env: { ...process.env, TMPDIR: tmp }, stdio: 'ignore' },
    )
    const ended = new Promise((r) => run.on('exit', r))
    let up = false
    if (port === 4788) {
      up = await until(() => open(port), 20000)
      await wait(1500)
      run.kill()
    } else up = await Promise.race([until(() => open(port), 20000), ended.then(() => false)])
    await ended
    ok(up, `a check that ${what}: its server had started`)
    ok(await until(async () => !(await open(port)), 3000), `a check that ${what}: the server is gone`)
    ok(
      !fs.readdirSync(tmp).some((d) => d.startsWith('musicmaker-test-')),
      `a check that ${what}: the temporary songs are gone`,
    )
    fs.rmSync(tmp, { recursive: true, force: true })
  }),
)
done()
