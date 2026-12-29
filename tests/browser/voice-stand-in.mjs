// A stand-in for OpenAI's and Azure's live voice, on this Mac only and free, for the Mac app's own check:
//   node tests/browser/voice-stand-in.mjs desktop-tauri/build/Calliope.dmg <folder>
// It opens the disk image, runs the app's --check from it, answers the app's connection with a real one that hums, and asks for the drums.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import { chromium } from 'playwright'
import { silent, chromePath } from './lib.mjs'
const [dmg, folder] = process.argv.slice(2).map((x) => path.resolve(x)),
  disk = path.join(folder, 'disk')
fs.mkdirSync(disk, { recursive: true })
const b = await silent(
    chromium.launch({
      executablePath: chromePath(),
      args: [
        '--mute-audio',
        '--disable-features=WebRtcHideLocalIpsWithMdns',
        '--autoplay-policy=no-user-gesture-required',
      ],
    }),
  ),
  page = await (await b.newContext()).newPage(),
  seen = [],
  wrong = []
const answer = (sdp) =>
  page.evaluate(async (sdp) => {
    const pc = (window.pc = new RTCPeerConnection()),
      c = new AudioContext(),
      o = c.createOscillator(),
      d = c.createMediaStreamDestination()
    o.connect(d)
    o.start()
    pc.addTrack(d.stream.getAudioTracks()[0], d.stream)
    pc.ondatachannel = ({ channel }) => {
      window.got = []
      channel.onmessage = (e) => got.push(JSON.parse(e.data))
      const go = () => {
        const say = (event) =>
          channel.send(JSON.stringify({ type: 'response.event', delegation_id: 'd1', event }))
        say({
          type: 'response.output_item.done',
          item: {
            type: 'function_call',
            name: 'band',
            call_id: 'c1',
            arguments: JSON.stringify({ part: 'drums', action: 'on' }),
          },
        })
        say({ type: 'response.completed' })
      }
      channel.readyState === 'open' ? setTimeout(go, 500) : (channel.onopen = () => setTimeout(go, 500))
    }
    await pc.setRemoteDescription({ type: 'offer', sdp })
    await pc.setLocalDescription(await pc.createAnswer())
    if (pc.iceGatheringState !== 'complete')
      await new Promise((r) => {
        pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && r()
      })
    return pc.localDescription.sdp
  }, sdp)
const server = http
  .createServer(async (q, r) => {
    let text = ''
    for await (const x of q) text += x
    seen.push(`${q.method} ${q.url}`)
    const end = (s, o) => {
      r.writeHead(s, { 'content-type': 'application/json' })
      r.end(JSON.stringify(o))
    }
    if (q.headers['api-key'] !== 'right-key') return end(401, { error: 'key' })
    if (q.url === '/openai/v1/models') return end(200, { data: [] })
    if (q.method !== 'POST' || q.url !== '/openai/v1/live/sessions') return end(404, {})
    const m = JSON.parse(text),
      s = m.session,
      d = s.delegation.responses
    for (const [what, ok] of Object.entries({
      voice: s.model === 'talks',
      mind: d.model === 'thinks',
      tools: d.tools.length > 20,
      words: s.instructions.includes('Kai') && d.instructions.length > 500,
      offer: m.transport.sdp.startsWith('v=0'),
    }))
      if (!ok) wrong.push(what)
    end(201, {
      session: { id: 'live_1' },
      transport: { type: 'webrtc', sdp: await answer(m.transport.sdp) },
    })
  })
  .listen(0, '127.0.0.1')
await new Promise((r) => server.once('listening', r))
execFileSync('hdiutil', [
  'attach',
  '-quiet',
  '-readonly',
  '-nobrowse',
  '-noautoopen',
  '-mountpoint',
  disk,
  dmg,
])
let code = 1
try {
  execFileSync('codesign', ['--verify', '--deep', '--strict', `${disk}/Calliope.app`])
  const run = spawn(`${disk}/Calliope.app/Contents/MacOS/Calliope`, ['--check', folder], {
    stdio: 'inherit',
    env: { ...process.env, CALLIOPE_VOICE_STAND_IN: `http://127.0.0.1:${server.address().port}` },
  })
  code = await new Promise((r) => run.on('close', r))
  const got = await page.evaluate(() => window.got ?? [])
  if (!got.some((m) => m.type === 'response.item.create' && /"ok":true/.test(m.item.output)))
    wrong.push('the drums, reported back')
} finally {
  for (let i = 0; ; i++)
    try {
      execFileSync('hdiutil', ['detach', '-quiet', disk])
      break
    } catch (e) {
      if (i > 8) throw e
      await new Promise((r) => setTimeout(r, 1000))
    } // The disk can stay busy for a moment after the app quits.
  await b.close()
  server.close()
}
console.log('asked for:', seen.join(', '))
for (const w of wrong) console.log('FAIL', w)
console.log(
  code === 0 && !wrong.length ? 'voice stand-in: passed' : `voice stand-in: FAILED (app ${code})`,
)
process.exit(code || wrong.length ? 1 : 0)
