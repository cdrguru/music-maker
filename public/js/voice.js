// The command mic: hands-free or push to talk, local transcription, spoken replies that can be cut off.
export class Voice extends EventTarget {
  constructor(engine, session) {
    super()
    Object.assign(this, {
      engine,
      session,
      handsFree: false,
      ptt: false,
      speaking: false,
      state: 'off',
      deviceId: null,
      stream: null,
      buf: [],
      pre: [],
      noise: 0.004,
      spoken: [],
      muted: false,
      sttJobs: 0,
    })
  }
  emit(type, detail) {
    this.dispatchEvent(Object.assign(new Event(type), { detail }))
  }
  set(state) {
    if (state !== this.state) {
      this.state = state
      this.emit('state', state)
    }
  }
  settle() {
    this.set(
      this.speaking
        ? 'speaking'
        : this.sttJobs
          ? 'transcribing'
          : this.utter || this.ptt
            ? 'hearing'
            : this.handsFree
              ? 'listening'
              : 'off',
    )
  }

  async open() {
    if (this.stream) return
    await this.engine.startAudio()
    const ctx = this.engine.ctx
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: this.deviceId ? { exact: this.deviceId } : undefined,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    })
    this.src = ctx.createMediaStreamSource(this.stream)
    this.rec = new AudioWorkletNode(ctx, 'mm-recorder')
    this.rec.port.onmessage = (e) => this.frame(e.data.pcm)
    const sinkless = ctx.createGain()
    sinkless.gain.value = 0
    this.src.connect(this.rec).connect(sinkless).connect(ctx.destination)
    this.stream.getAudioTracks()[0].onended = () => {
      this.close()
      this.emit('problem', 'The command mic was unplugged. Listening is off.')
    }
  }
  close() {
    this.stream?.getTracks().forEach((t) => t.stop())
    this.src?.disconnect()
    this.rec?.disconnect()
    this.stream = this.src = this.rec = null
    this.utter = null
    this.pre = []
    this.handsFree = this.ptt = false
    this.settle()
  }

  async setHandsFree(on) {
    if (on) {
      await this.open()
      this.handsFree = true
    } else {
      this.handsFree = false
      this.utter = null
      if (!this.ptt) this.close()
    }
    this.settle()
  }
  async pushStart() {
    this.interrupt()
    this.ptt = true
    this.settle()
    try {
      await this.open()
    } catch (e) {
      this.ptt = false
      this.settle()
      throw e
    }
    if (this.ptt) this.utter = { chunks: [...this.pre], epoch: this.session.epoch, ptt: true }
    this.settle()
  }
  pushEnd() {
    if (!this.ptt) return
    this.ptt = false
    const u = this.utter
    this.utter = null
    if (u) this.finish(u)
    if (!this.handsFree) this.close()
    this.settle()
  }

  // Voice activity by level over a moving noise floor. While the assistant speaks nothing is kept, so it cannot hear itself.
  frame(pcm) {
    const level = Math.sqrt(pcm.reduce((a, v) => a + v * v, 0) / pcm.length)
    this.level = level
    if (this.speaking || performance.now() < (this.deafUntil ?? 0)) {
      this.pre = []
      if (!this.ptt) this.utter = null
      return
    }
    if (this.ptt) {
      this.utter?.chunks.push(pcm)
      return
    }
    if (!this.handsFree) return
    const loud = level > Math.max(0.01, this.noise * 3)
    if (!loud) this.noise = this.noise * 0.97 + level * 0.03
    const dt = pcm.length / this.engine.ctx.sampleRate
    if (!this.utter) {
      this.pre.push(pcm)
      if (this.pre.length > 8) this.pre.shift()
      this.run = loud ? (this.run ?? 0) + 1 : 0
      if (this.run >= 3) {
        this.utter = { chunks: [...this.pre], epoch: this.session.epoch, quiet: 0, len: 0 }
        this.pre = []
        this.settle()
      }
      return
    }
    const u = this.utter
    u.chunks.push(pcm)
    u.len += dt
    u.quiet = loud ? 0 : u.quiet + dt
    if (u.quiet > 0.8 || u.len > 14) {
      this.utter = null
      this.run = 0
      this.finish(u)
      this.settle()
    }
  }
  async finish(u) {
    const n = u.chunks.reduce((a, c) => a + c.length, 0),
      rate = this.engine.ctx.sampleRate
    if (n / rate < 0.35) return
    const all = new Float32Array(n)
    let at = 0
    for (const c of u.chunks) {
      all.set(c, at)
      at += c.length
    }
    this.sttJobs++
    this.settle()
    try {
      const r = await fetch('/api/stt', {
        method: 'POST',
        headers: { 'content-type': 'audio/wav' },
        body: wav(all, rate),
      })
      const j = await r.json()
      if (!r.ok) throw Error(j.error)
      if (u.epoch !== this.session.epoch) {
        this.emit('dropped', 'You stopped or undid while I was listening, so I let that one go.')
        return
      }
      if (j.text) this.emit('heard', { text: j.text, epoch: u.epoch })
      else if (u.ptt) this.emit('problem', 'I did not catch any words. Hold the button while you speak.')
    } catch (e) {
      this.emit('problem', e.message)
    } finally {
      this.sttJobs--
      this.settle()
    }
  }

  async speak(text, voice) {
    this.interrupt()
    if (this.muted || !text) return
    const token = (this.token = {}),
      ctrl = (this.ttsAbort = new AbortController())
    try {
      const r = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, voice }),
        signal: ctrl.signal,
      })
      if (!r.ok) throw Error((await r.json()).error)
      const ctx = this.engine.ctx
      if (!ctx) return
      const audio = await ctx.decodeAudioData(await r.arrayBuffer())
      if (this.token !== token || this.utter || this.ptt) return // the player got there first
      const s = ctx.createBufferSource()
      s.buffer = audio
      s.connect(this.engine.voiceGain)
      this.speaking = true
      this.source = s
      this.settle()
      s.onended = () => {
        if (this.source === s) this.hush()
      }
      s.start()
      this.emit('spoke', { text, seconds: audio.duration })
    } catch (e) {
      if (e.name !== 'AbortError') this.emit('problem', `No spoken reply: ${e.message}`)
    }
  }
  hush() {
    this.speaking = false
    this.source = null
    this.deafUntil = performance.now() + 350
    this.settle()
  }
  interrupt() {
    this.token = null
    this.ttsAbort?.abort()
    const s = this.source
    if (s) {
      s.onended = null
      try {
        s.stop()
      } catch {}
      this.hush()
    }
  }
}

export function wav(pcm, rate) {
  const b = new DataView(new ArrayBuffer(44 + pcm.length * 2)),
    s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)))
  s(0, 'RIFF')
  b.setUint32(4, 36 + pcm.length * 2, true)
  s(8, 'WAVEfmt ')
  b.setUint32(16, 16, true)
  b.setUint16(20, 1, true)
  b.setUint16(22, 1, true)
  b.setUint32(24, rate, true)
  b.setUint32(28, rate * 2, true)
  b.setUint16(32, 2, true)
  b.setUint16(34, 16, true)
  s(36, 'data')
  b.setUint32(40, pcm.length * 2, true)
  for (let i = 0; i < pcm.length; i++)
    b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true)
  return b.buffer
}
