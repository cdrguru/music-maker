// The audio tests share a real clock. Loading two copies of both speech models
// alongside the browser suite can starve that clock on a cold machine.
import { spawn } from 'node:child_process'
import { ROOT } from './lib.mjs'

const local = [
  ['jam.mjs', 'demo'],
  ['jam.mjs', 'waltz'],
  ['layout.mjs'],
  ['loop.mjs'],
  ['parlor.mjs'],
  ['giftmaker.mjs'],
  ['cleanup.mjs'],
]

function check([file, ...args]) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [`tests/browser/${file}`, ...args], { cwd: ROOT })
    let output = ''
    const collect = (data) => {
      output += data
    }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    const timeout = setTimeout(() => child.kill(), file === 'parlor.mjs' ? 420000 : 240000)
    child.on('close', (code, signal) => {
      clearTimeout(timeout)
      console.log(`\n== ${file} ${args.join(' ')}\n${output}`)
      if (signal) console.error(`${file} interrupted by ${signal}`)
      resolve(code === 0 && !output.includes('NOT RUN:'))
    })
  })
}
const results = await Promise.all(local.map(check))
if (!process.argv.includes('--local')) {
  for (const file of ['speech.mjs', 'kai-speech.mjs']) results.push(await check([file]))
}
process.exitCode = results.every(Boolean) ? 0 : 1
