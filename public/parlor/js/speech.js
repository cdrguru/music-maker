// Talking to Kai. With MusicMaker running, speech is read on this computer. Otherwise the browser's own recognition is used, and the app says so first.
import { Voice } from '../../js/voice.js'
const KAI = 'savannah' // One of the voices that come with the speech model on this computer.
const Rec = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition
export class Speech extends EventTarget {
  constructor(room) {
    super()
    this.room = room
    this.on = false
    this.local = false
    this.voiced = false
    this.talking = false
    this.level = 0
  }
  emit(type, detail) {
    this.dispatchEvent(Object.assign(new Event(type), { detail }))
  }
  get kind() {
    return this.local ? 'computer' : Rec ? 'browser' : 'none'
  }
  ears() {
    if (this.voice) return this.voice
    const v = (this.voice = new Voice(this.room.engine, this.room.session))
    v.addEventListener('heard', (e) => {
      this.emit('heard', e.detail)
      if (this.once) this.stop()
    })
    v.addEventListener('problem', (e) => this.emit('problem', e.detail))
    v.addEventListener('state', () => {
      if (this.talking !== v.speaking) {
        this.talking = v.speaking
        this.emit('talking', v.speaking)
      }
    })
    return v
  }
  // Out loud, in a voice made on this computer. The microphone is deaf while she talks. Without MusicMaker running there is no such voice, and her words are only shown.
  async say(text) {
    if (this.voiced && text) await this.ears().speak(text, KAI)
  }
  quiet() {
    this.voice?.interrupt()
  }
  // Once hears one request and stops, for a tap on a phone. Otherwise it keeps listening until it is turned off.
  async start({ once = false } = {}) {
    if (this.on) return
    this.quiet()
    this.once = once
    this.first = true
    if (this.local) {
      await this.ears().setHandsFree(true)
      this.on = true
      return this.emit('state')
    }
    if (!Rec) throw Error('This browser cannot listen. You can type to me instead.')
    const r = (this.rec = new Rec())
    let got = false
    r.continuous = !once
    r.interimResults = true
    r.lang = 'en-US'
    r.onresult = (e) => {
      let part = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim()
        if (e.results[i].isFinal) {
          got = true
          if (t) this.emit('heard', { text: t, epoch: this.room.session.epoch })
        } else part += `${t} `
      }
      this.emit('partial', part.trim())
    }
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return
      this.stop()
      this.emit(
        'problem',
        e.error === 'not-allowed'
          ? 'The microphone is not allowed for this page yet. You can allow it from the address bar, and the buttons all work without it.'
          : e.error === 'network'
            ? 'Listening needs the internet, and I could not reach it. The buttons all work without it.'
            : 'I lost the microphone. Tap and try once more.',
      )
    }
    r.onend = () => {
      if (once) {
        if (this.rec !== r) return
        this.stop()
        if (!got) this.emit('problem', 'I did not hear anything. Tap me and try again.')
        return
      }
      if (this.on && this.rec === r)
        setTimeout(() => {
          if (this.on && this.rec === r)
            try {
              r.start()
            } catch {}
        }, 250)
    }
    r.start()
    this.on = true
    this.emit('state')
  }
  stop() {
    this.on = false
    if (this.voice?.handsFree) this.voice.setHandsFree(false)
    const r = this.rec
    this.rec = null
    try {
      r?.abort()
    } catch {}
    this.emit('partial', '')
    this.emit('state')
  }
}
