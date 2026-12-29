// Kai's live voice. GPT-Live talks and listens over WebRTC, and hands requests to a reasoning model that calls the app's tools.
// The page never holds an Azure key: /api/connect trades the browser's offer for an answer. See docs/LIVE-VOICE.md.
const REST_MS = 700,
  QUIET_MS = 90_000,
  LONGEST_MS = 20 * 60_000,
  SAME_MS = 9_000
// One request may take a few steps. After that she is going round, and nothing more is done for it.
const STEPS = 5
// A request that stops at a word like these is not finished: a short pause cut it in two.
const HALF =
    /\b(the|to|a|an|my|our|of|at|and|with|from|for|make|set|turn|put|bring|add|take|take me)[\s,]*$/i,
  HALF_MS = 2500
// A memory, or a number, often has one more word to come. Her words have arrived up to 640 ms apart.
const MORE =
    /\b(take me back to|i remember|remember when|reminds me of|a memory of|a scene (of|from|about))\b|\b(\d+|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)[\s,]*$/i,
  MORE_MS = 800
const BARE_STOP =
  /^\W*(please )?(stop|stop (it|that|now|playing|the music|everything)|be quiet|hush)( (now|please))?\W*$/i
const count = (t) =>
  String(t ?? '')
    .split(/\s+/)
    .filter(Boolean).length
// What phones really hear for Kai. A real iPhone wrote Ty and Hi.
const NAMED = /^\W*(?:(?:hey|hi|ok|okay|so)\W+)?(?:kai|ky|kye|chi|guy|ty|tie|hi|calliope|cali)\b/i

// On a real iPhone this pair kept the music loud and skipped 0.2 s when the microphone opened, against 0.9 s with the usual settings (docs/LIVE-VOICE.md).
const PHONE = /iPhone|iPad|iPod/.test(globalThis.navigator?.userAgent ?? '')
const PHONE_MIC = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
const speaker = (type) => {
  if (PHONE && navigator.audioSession)
    try {
      navigator.audioSession.type = type
    } catch {}
}

export class LiveVoice extends EventTarget {
  constructor({
    url = '/api/connect',
    code = '',
    profile = 'kai',
    act,
    state = () => ({}),
    read = () => null,
    mic = {},
    trade = null,
    where = 'Microsoft',
  }) {
    super()
    Object.assign(this, {
      trade,
      where,
      url,
      code,
      profile,
      act,
      getState: state,
      read,
      mic,
      state: 'off',
      pending: new Map(),
      jobs: new Map(),
      instant: [],
      turn: '',
      began: 0,
      acted: 0,
      loud: 1,
      sound: 0,
      words: 0,
    })
  }
  // A web page cannot set the volume of a call on an iPhone or iPad. The buttons on the side do that.
  get canSetVolume() {
    return !PHONE
  }
  get volume() {
    return this.loud
  }
  set volume(v) {
    this.loud = Math.min(1, Math.max(0, +v || 0))
    if (this.out) this.out.volume = this.loud
  }
  emit(type, detail) {
    this.dispatchEvent(Object.assign(new Event(type), { detail }))
  }
  set(state) {
    if (this.state !== state) {
      this.state = state
      this.emit('state', { state })
    }
  }
  send(o) {
    if (this.dc?.readyState === 'open') this.dc.send(JSON.stringify(o))
  }

  // Call this from a finished tap. The audio element is made first, while the tap still counts.
  async open() {
    if (this.state !== 'off') return
    this.set('connecting')
    const run = (this.run = {})
    const out = (this.out = Object.assign(document.createElement('audio'), { autoplay: true }))
    out.volume = this.loud
    out.setAttribute('playsinline', '')
    try {
      speaker('play-and-record')
      const stream = (this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(PHONE ? PHONE_MIC : {}),
          ...this.mic,
        },
      }))
      if (this.run !== run) return stream.getTracks().forEach((t) => t.stop())
      const pc = (this.pc = new RTCPeerConnection())
      pc.ontrack = (e) => {
        this.ear = e.receiver
        out.srcObject = e.streams[0] ?? new MediaStream([e.track])
        out.play().catch(() => {})
      }
      pc.onconnectionstatechange = () => {
        if (['failed', 'closed'].includes(pc.connectionState) && this.pc === pc)
          this.fail('I lost the connection. Tap me to try again.')
      }
      for (const t of stream.getAudioTracks()) pc.addTrack(t, stream)
      const dc = (this.dc = pc.createDataChannel('oai-events'))
      dc.onmessage = (e) => {
        try {
          this.on(JSON.parse(e.data))
        } catch (x) {
          console.error('live', x)
        }
      }
      const ready = new Promise((ok, no) => {
        dc.onopen = ok
        dc.onclose = () => {
          no(Error('closed'))
          if (this.dc === dc) this.close()
        }
        setTimeout(() => no(Error('timeout')), 15000)
      })
      ready.catch(() => {})
      await pc.setLocalDescription(await pc.createOffer())
      const sdp = await (this.trade
        ? this.trade(pc.localDescription.sdp)
        : this.offer(pc.localDescription.sdp))
      if (this.run !== run) return
      await pc.setRemoteDescription({ type: 'answer', sdp })
      await ready
      if (this.run !== run) return
      this.limit = setTimeout(() => this.close(), LONGEST_MS)
      this.stir()
      this.set('listening')
      this.watch()
    } catch (e) {
      if (this.run !== run) return
      this.fail(
        e.say
          ? e.say
          : e.name === 'NotAllowedError'
            ? 'The microphone is not allowed yet. Allow it for this page, then tap me again.'
            : e.status === 401
              ? 'This link is missing its code. Open the full link again.'
              : e.status === 429
                ? 'I need a minute to catch my breath. Try again soon.'
                : 'I could not connect. The buttons still work.',
        e,
      )
      throw e
    }
  }
  // The online copy trades its offer at its own address. The Mac app passes its own way in as trade.
  async offer(sdp) {
    const r = await fetch(this.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-kai-code': this.code },
      body: JSON.stringify({ sdp, profile: this.profile }),
    })
    if (!r.ok) throw Object.assign(Error(`connect ${r.status}`), { status: r.status })
    return (await r.json()).sdp
  }
  fail(text, e) {
    if (e) console.error('live', e)
    this.close()
    this.emit('problem', { text, error: e?.message })
  }
  close() {
    this.send({ type: 'session.close' })
    this.run = null
    clearTimeout(this.quiet)
    clearTimeout(this.limit)
    clearTimeout(this.pause)
    clearTimeout(this.half)
    clearInterval(this.watcher)
    this.ear = null
    const { pc, dc, stream, out } = this
    this.pc = this.dc = this.stream = this.out = null
    stream?.getTracks().forEach((t) => t.stop())
    speaker('playback')
    if (out) {
      out.pause()
      out.srcObject = null
    }
    setTimeout(() => {
      try {
        dc?.close()
        pc?.close()
      } catch {}
    }, 250)
    this.pending.clear()
    this.jobs.clear()
    this.turn = ''
    this.set('off')
  }
  mute(on) {
    this.stream?.getAudioTracks().forEach((t) => (t.enabled = !on))
    this.send({ type: on ? 'session.input_audio.mute' : 'session.input_audio.unmute' })
  }
  // Her words can arrive well before her sound does, so the sound decides when she has finished and the music may come back up.
  watch() {
    clearInterval(this.watcher)
    this.watcher = setInterval(() => {
      const t = performance.now(),
        level = this.ear?.getSynchronizationSources?.()[0]?.audioLevel
      if (level > 0.003) {
        this.sound = t
        if (this.state === 'listening' || this.state === 'thinking') this.set('talking')
      }
      if (
        this.state === 'talking' &&
        t - this.sound > REST_MS &&
        t - this.words > (level === undefined ? 1200 : REST_MS)
      )
        this.set('listening')
    }, 80)
  }
  // Nobody pays for a quiet room: the line closes after a minute and a half without a word.
  stir() {
    clearTimeout(this.quiet)
    this.quiet = setTimeout(() => this.close(), QUIET_MS)
  }

  on(m) {
    switch (m.type) {
      case 'session.input_transcript.delta':
        this.stir()
        if (!this.turn.trim()) this.began = performance.now()
        this.turn += m.delta ?? ''
        this.emit('heard', { text: this.turn.trim() })
        clearTimeout(this.pause)
        clearTimeout(this.half)
        this.pause = setTimeout(() => this.finished(), 450)
        break
      case 'session.output_transcript.delta':
        this.stir()
        this.set('talking')
        this.emit('said', { text: m.delta ?? '' })
        this.words = performance.now()
        break
      case 'session.delegation.created':
        this.set('thinking')
        break
      case 'response.event':
        this.reply(m.event, m.delegation_id)
        break
      case 'session.closed':
        if (this.state !== 'off') this.close()
        break
      case 'error':
        console.error('live', m.error?.code, m.error?.message)
        this.emit('trouble', { code: m.error?.code, text: m.error?.message })
    }
  }
  // Plain requests run at once from the built-in reader, but only when she says the name: an open microphone also hears lyrics.
  async finished(waited = false) {
    const text = this.turn.trim()
    if (NAMED.test(text) && !/\w/.test(text.replace(NAMED, ''))) return // only her name so far: wait for the rest
    const more = HALF.test(text) ? HALF_MS : MORE.test(text) ? MORE_MS : 0
    if (!waited && NAMED.test(text) && more) {
      this.half = setTimeout(() => this.finished(true), more)
      return
    }
    this.turn = ''
    if (!NAMED.test(text) || (waited && this.acted > this.began)) return // the model was quicker
    const asked = text.replace(NAMED, '').replace(/^[\s,.!]+/, '')
    if (BARE_STOP.test(asked)) this.cut()
    for (const c of this.read(asked) ?? [])
      if (c.name !== 'say') {
        const done = this.do(c.name, c.args ?? {})
        this.instant.push({ name: c.name, args: c.args ?? {}, at: performance.now(), done })
      }
  }
  // Stop, said or tapped: whatever she was still doing for an earlier request is over.
  cut() {
    for (const job of this.jobs.values()) job.over = true
  }
  async do(name, args) {
    const t0 = performance.now()
    let result
    try {
      result = { ok: true, ...(await this.act(name, args)) }
    } catch (e) {
      result = { ok: false, error: e.message }
    }
    this.emit('tool', { name, args, result, ms: Math.round(performance.now() - t0) })
    return result
  }
  reply(e, key) {
    const list = this.pending.get(key) ?? []
    if (!this.jobs.has(key)) this.jobs.set(key, { steps: 0, over: false })
    const job = this.jobs.get(key)
    if (e.type === 'response.output_item.done' && e.item?.type === 'function_call') {
      let args = {}
      try {
        args = JSON.parse(e.item.arguments || '{}')
      } catch {}
      const i = this.instant.findIndex(
        (x) =>
          x.name === e.item.name &&
          performance.now() - x.at < SAME_MS &&
          (x.name !== 'scene' || count(args.memory) <= count(x.args.memory)),
      )
      const no = job.over
        ? 'They said stop. Do nothing more for the earlier request.'
        : job.steps >= STEPS
          ? 'That is enough for one request. Say what changed, and stop there.'
          : ''
      const done =
        i >= 0
          ? this.instant.splice(i, 1)[0].done
          : no
            ? { ok: false, error: no }
            : ((this.acted = performance.now()), this.do(e.item.name, args))
      this.pending.set(key, [...list, { id: e.item.call_id, done }])
    } else if (e.type === 'response.completed' && list.length) {
      this.pending.delete(key)
      job.steps++
      this.answer(list, job.steps <= STEPS + 1)
      if (job.steps > STEPS + 1) {
        this.jobs.set(key, { ...job, over: true })
        if (this.state === 'thinking') this.set('listening')
      }
    } else if (/^response\.(completed|failed|incomplete)$/.test(e.type)) {
      this.pending.delete(key)
      this.jobs.delete(key)
      if (this.state === 'thinking') this.set('listening')
    }
  }
  // Every call gets its result, then the reply continues once.
  async answer(list, more = true) {
    for (const { id, done } of list)
      this.send({
        type: 'response.item.create',
        item: {
          type: 'function_call_output',
          call_id: id,
          output: JSON.stringify({ ...(await done), now: this.getState() }),
        },
      })
    if (more) this.send({ type: 'response.create' })
  }
}
