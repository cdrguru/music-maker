// Only in the Mac app: a live Kai on the person's own OpenAI or Azure key. The app keeps the key in the Mac's Keychain and starts each session itself, so this page never sees it.
import { LiveVoice } from '../../live/live.js'
const app = globalThis.webkit?.messageHandlers?.voice,
  where = globalThis.localStorage?.getItem('calliope.voice'),
  waiting = new Map()
let count = 0
globalThis.CALLIOPE_ANSWER = (id, answer) => {
  waiting.get(id)?.(answer)
  waiting.delete(id)
}
const trade = (sdp) =>
  new Promise((ok, no) => {
    const id = ++count,
      late = setTimeout(() => {
        waiting.delete(id)
        no(Error('timeout'))
      }, 60000)
    waiting.set(id, (a) => {
      clearTimeout(late)
      a.sdp ? ok(a.sdp) : no(Object.assign(Error(a.error), { say: a.error }))
    })
    app.postMessage(JSON.stringify({ id, sdp }))
  })
if (app && where) globalThis.CALLIOPE_LIVE = (hooks) => new LiveVoice({ trade, where, ...hooks })
