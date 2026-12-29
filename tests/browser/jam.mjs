// The first session, start to finish, played by a simulated MIDI keyboard. Run twice with different music: node jam.mjs demo | waltz
import { start, events, levels, until, checker, say, arr } from './lib.mjs'
import { demoTake } from '../../public/js/demo.js'
import { waltz } from '../unit/fixtures.mjs'
import { readMidi } from '../../public/js/midifile.js'
import { passage } from '../../public/js/teach.js'
const which = process.argv[2] ?? 'demo',
  T =
    which === 'demo'
      ? { take: demoTake(), chords: ['Cmaj7', 'Am7', 'Dm7', 'G7'], port: 4771 }
      : { take: waltz(), chords: ['Fm7', 'Bbm7', 'Eb7', 'Abmaj7'], port: 4772 }
const { take } = T,
  L = take.bars * take.bpb,
  c = checker(which),
  a = await start({ port: T.port }),
  p = a.page
try {
  await p.click('#own')
  await until(
    p,
    () =>
      musicmaker.engine.running && document.querySelector('#st-midi').innerText.includes('Simulated'),
  )
  if (take.bpb !== 4) await p.selectOption('#bpb', String(take.bpb))
  await p.fill('#bpm', String(take.bpm))
  await p.press('#bpm', 'Enter')
  await p.evaluate(() => {
    document.activeElement.blur()
    musicmaker.engine.trace = []
  })
  await p.click('#record')
  await until(p, () => musicmaker.engine.scheduler.rec)
  await p.evaluate((ev) => sim.play(ev), events(take))
  await p.waitForTimeout(300)
  await until(p, () => musicmaker.engine.active.size > 0)
  const lit = await levels(p, 250, ['live'])
  c.ok(lit.live > 0.005, 'the keyboard sounds while recording', lit)
  await until(p, () => musicmaker.session.arr.take, null, 40000)
  let s = await arr(p)
  const got = s.take.notes,
    want = take.notes
  c.ok(got.length === want.length, 'every note was captured', [got.length, want.length])
  const pair = want.map((w) => [
      w,
      got
        .filter((g) => g.pitch === w.pitch)
        .sort((x, y) => Math.abs(x.start - w.start) - Math.abs(y.start - w.start))[0],
    ]),
    off = pair.map(([w, g]) => (Math.abs(g.start - w.start) * 60000) / take.bpm),
    dur = pair.map(([w, g]) => (Math.abs(g.dur - w.dur) * 60000) / take.bpm)
  c.ok(Math.max(...off) < 45, 'note starts kept, worst error in ms', +Math.max(...off).toFixed(1))
  c.ok(Math.max(...dur) < 60, 'note lengths kept, worst error in ms', +Math.max(...dur).toFixed(1))
  c.ok(
    pair.every(([w, g]) => w.vel === g.vel),
    'velocities kept',
  )
  if (take.pedal.length)
    c.ok(s.take.pedal.length >= take.pedal.length - 1, 'sustain pedal kept', s.take.pedal.length)
  c.ok(
    s.harmony.chords.map((x) => x.name).join() === T.chords.join(),
    'chords',
    s.harmony.chords.map((x) => x.name).join(' '),
  )
  c.ok(s.bpm === take.bpm && s.bpb === take.bpb, 'tempo and meter', [s.bpm, s.bpb])

  if (s.tracks.length) await p.evaluate(() => (musicmaker.direct ? 0 : musicmaker.session.undo()))
  await p.evaluate(() => {
    const m = musicmaker
    if (m.session.arr.tracks.length)
      m.direct(m.session.arr.tracks.map((t) => ({ op: 'remove_part', track: t.id })))
  })
  await p.waitForTimeout((60 / take.bpm) * take.bpb * 1000 + 300)
  await p.evaluate(() => {
    musicmaker.engine.trace = []
  })
  const queued = p.evaluate(
    () =>
      new Promise((ok) => {
        const t = setInterval(() => {
          const x = document.getElementById('now-next').textContent
          if (x !== 'Nothing queued') {
            clearInterval(t)
            ok(x)
          }
        }, 10)
      }),
  )
  await say(p, 'Give me a warm upright bass and a light jazz drummer. Leave space for my right hand.')
  c.ok(/in \d/.test(await queued), 'the queued change was shown', await queued)
  await until(p, () =>
    ['bass', 'drums'].every((r) => musicmaker.engine.trace.some((n) => n.track === r)),
  )
  await p.waitForTimeout(2500)
  const tr = await p.evaluate(() => musicmaker.engine.trace),
    first = (r) => tr.find((n) => n.track === r)
  c.ok(
    ['bass', 'drums'].every((r) => first(r).beat % take.bpb < 1.01) &&
      Math.floor(first('bass').beat / take.bpb) === Math.floor(first('drums').beat / take.bpb),
    'both came in on the same bar',
    [first('bass').beat, first('drums').beat],
  )
  const pn = tr.filter((n) => n.track === 'take').map((n) => n.time),
    gap = Math.max(...pn.slice(1).map((x, i) => x - pn[i])),
    natural = Math.max(
      ...want
        .map((n) => n.start)
        .sort((x, y) => x - y)
        .map((x, i, z) => (((z[i + 1] ?? z[0] + L) - x) * 60) / take.bpm),
    )
  c.ok(gap < natural + 0.06, 'the piano never paused, longest gap in s', [
    +gap.toFixed(2),
    +natural.toFixed(2),
  ])
  const lv = await levels(p, 2500, ['take', 'bass', 'drums', 'master'])
  c.ok(
    Object.values(lv).every((v) => v > 0.01),
    'every track makes sound',
    lv,
  )
  c.ok(lv.master < 0.95, 'the mix does not clip')
  s = await arr(p)
  const bass = JSON.stringify(s.tracks.find((t) => t.id === 'bass').notes),
    nd = s.tracks.find((t) => t.id === 'drums').notes.length
  const m2 = await say(
    p,
    'Keep the bass, make the drums half as busy, and bring in soft strings on the last two bars.',
  )
  s = await arr(p)
  const D = s.tracks.find((t) => t.id === 'drums').notes.length,
    S = s.tracks.find((t) => t.id === 'strings')
  c.ok(JSON.stringify(s.tracks.find((t) => t.id === 'bass').notes) === bass, 'the bass was not touched')
  c.ok(D >= nd * 0.35 && D <= nd * 0.65, 'drums are about half as busy', [nd, D])
  c.ok(
    S.notes.length && S.notes.every((n) => n.start >= L - 2 * take.bpb - 0.01),
    'strings only on the last two bars',
    S.notes.length,
  )
  c.ok(/no AI/.test(m2), 'the reply says no AI was used')
  await until(p, () => musicmaker.engine.trace.some((n) => n.track === 'strings'))
  const ls = await levels(p, 1500, ['strings'])
  c.ok(ls.strings > 0.004, 'the strings make sound', ls)
  await say(p, 'Undo that')
  s = await arr(p)
  c.ok(
    s.tracks.length === 2 && s.tracks.find((t) => t.id === 'drums').notes.length === nd,
    'one undo reversed the whole request',
  )
  await say(p, 'Drop everyone out except me')
  await p.waitForTimeout((60 / take.bpm) * take.bpb * 1000 + 700)
  const solo = await levels(p, 2200, ['take', 'bass', 'drums'])
  c.ok(solo.take > 0.01 && solo.bass < 0.003 && solo.drums < 0.003, 'only the player is left', solo)
  await say(p, 'Bring everyone back in')
  s = await arr(p)
  await p.evaluate(() => {
    musicmaker.engine.trace = []
  })
  const text = await say(p, 'What did you play over the second chord? Show me slowly.'),
    exp = passage(s, { chord_number: 2 }).notes
  await until(
    p,
    (n) => musicmaker.engine.trace.filter((x) => x.track === 'bass').length >= n,
    exp.length,
  )
  const les = (await p.evaluate(() => musicmaker.engine.trace))
    .filter((x) => x.track === 'bass')
    .slice(-exp.length)
  c.ok(
    les.map((n) => n.pitch).join() === exp.map((n) => n.pitch).join(),
    'the lesson plays the real bass notes',
    les.map((n) => n.pitch),
  )
  if (exp.length > 1) {
    const real = les.at(-1).time - les[0].time,
      full = ((exp.at(-1).start - exp[0].start) * 60) / take.bpm
    c.ok(Math.abs(real / full - 2) < 0.03, 'at half speed', +(real / full).toFixed(3))
  }
  const lsn = await p.evaluate(() => musicmaker.controller.lesson.fingers.size)
  c.ok(lsn > 0, 'fingering is shown', lsn)
  c.ok(
    new RegExp(T.chords[1]).test(text) && /root|third|fifth|seventh|passing|chord/.test(text),
    'one choice is explained',
    text.split('\n')[0],
  )
  await until(p, () => musicmaker.controller.lesson?.phase === 'turn', null, 60000)
  const base = exp[0].start
  await p.evaluate(
    ([n, b]) => {
      const e = musicmaker.engine,
        s = e.scheduler,
        ph = s.phaseAt(s.beatAt(e.ctx.currentTime))
      for (const x of n) {
        const on = Math.max(
          0,
          (s.timeAt(ph.start + x.start - musicmaker.controller.lesson.from) +
            e.latency -
            e.ctx.currentTime) *
            1000,
        )
        setTimeout(() => sim.send(0x90, x.pitch, 80), on)
        setTimeout(() => sim.send(0x80, x.pitch, 0), on + 250)
      }
      void b
    },
    [exp, base],
  )
  await until(p, () => musicmaker.controller.lesson?.result, null, 60000)
  const res = await p.evaluate(() => musicmaker.controller.lesson.result.text)
  c.ok(/right|matched|got|all|every/i.test(res), 'your turn is compared', res)
  await p.click('#restore')
  await p.evaluate(() => {
    musicmaker.engine.trace = []
  })
  await until(p, () =>
    ['take', 'bass', 'drums'].every((r) => musicmaker.engine.trace.some((n) => n.track === r)),
  )
  c.ok(true, 'the groove came back')

  // Real audio onsets against the schedule: a kick on 0, 1.5 and the last beat, soloed.
  await p.evaluate(async (bpb) => {
    const m = musicmaker,
      e = m.engine
    m.direct([
      {
        op: 'edit_notes',
        track: 'drums',
        action: 'replace',
        notes: [...Array(m.session.arr.bars).keys()].flatMap((b) =>
          [0, 1.5].map((x) => ({ start: b * bpb + x, dur: 0.2, pitch: 36, vel: 110 })),
        ),
      },
      { op: 'mix', track: 'drums', solo: true },
    ])
    await m.controller.play()
    e.trace = []
    const r = new AudioWorkletNode(e.ctx, 'mm-recorder')
    window.pcm = []
    r.port.onmessage = (x) => pcm.push(x.data.pcm)
    e.master.connect(r)
    const z = e.ctx.createGain()
    z.gain.value = 0
    r.connect(z).connect(e.ctx.destination)
  }, take.bpb)
  await p.waitForTimeout(8200)
  const on = await p.evaluate(() => {
    const n = pcm.reduce((x, y) => x + y.length, 0),
      all = new Float32Array(n),
      sr = musicmaker.engine.ctx.sampleRate,
      out = []
    let at = 0
    for (const b of pcm) {
      all.set(b, at)
      at += b.length
    }
    let peak = 0
    for (const v of all) peak = Math.max(peak, Math.abs(v))
    let quiet = 0
    for (let i = 0; i < n; i++) {
      if (Math.abs(all[i]) > peak * 0.25) {
        if (quiet > sr * 0.12) out.push(i / sr)
        quiet = 0
      } else quiet++
    }
    return {
      on: out,
      want: musicmaker.engine.trace.filter((x) => x.track === 'drums').map((x) => x.time),
    }
  })
  const iv = (z) => z.slice(1).map((x, i) => x - z[i]),
    o = iv(on.on).slice(0, 5),
    w = iv(on.want)
  let best = 9
  for (let k = 0; k < 4; k++)
    best = Math.min(best, Math.max(...o.map((x, i) => Math.abs(x - (w[i + k] ?? 9)))))
  c.ok(
    o.length >= 3 && best < 0.004,
    'measured hits land where they were scheduled, worst error in ms',
    +(best * 1000).toFixed(2),
  )
  await p.evaluate(() => {
    musicmaker.session.undo()
    return musicmaker.controller.play()
  })

  await p.click('#tighten')
  s = await arr(p)
  c.ok(
    s.quantize.on && JSON.stringify(s.take.notes) === JSON.stringify(got),
    'Tighten keeps the original timing',
  )
  await p.click('#tighten')
  const before = await arr(p),
    id = await p.evaluate(() => musicmaker.session.id)
  await p.click('#save')
  await until(p, () => /Saved/.test(document.getElementById('toast').textContent))
  const page2 = await p.context().newPage()
  await page2.goto(a.url)
  await page2.waitForFunction(() => window.musicmaker)
  await page2.evaluate((i) => musicmaker.openSession(i), id)
  const re = await arr(page2)
  await page2.close()
  c.ok(
    ['bpm', 'bpb', 'bars', 'tracks', 'harmony'].every(
      (k) => JSON.stringify(re[k]) === JSON.stringify(before[k]),
    ) && JSON.stringify(re.take.notes) === JSON.stringify(before.take.notes),
    'save and reopen are identical',
  )
  const ex = await p.evaluate(() =>
    musicmaker.exportParts().map((x) => ({ name: x.name, b: [...x.bytes] })),
  )
  c.ok(
    ex.length === 4,
    'separate MIDI parts exported',
    ex.map((x) => x.name),
  )
  const rd = readMidi(new Uint8Array(ex.find((x) => x.name === 'bass.mid').b))
  c.ok(
    rd.tracks.flatMap((t) => t.notes).length === before.tracks.find((t) => t.id === 'bass').notes.length,
    'the bass file reads back whole',
  )

  // A late model reply after Stop. The reply is a stand-in here; the real model is tested in speech.mjs.
  await p.route('**/api/chat', async (r) => {
    await new Promise((x) => setTimeout(x, 900))
    await r
      .fulfill({
        json: {
          message: {
            tool_calls: [
              {
                id: '1',
                function: {
                  name: 'edit_arrangement',
                  arguments: '{"operations":[{"op":"add_part","role":"guitar"}],"reply":"ok"}',
                },
              },
            ],
          },
        },
      })
      .catch(() => {})
  })
  await p.evaluate(() => {
    musicmaker.agent.status = { ...musicmaker.agent.status, llm: { ok: true, label: 'Stand-in' } }
    musicmaker.agent.send('add a guitar')
  })
  await p.waitForTimeout(300)
  await p.click('#stop')
  await p.waitForTimeout(1300)
  c.ok(!(await arr(p)).tracks.some((t) => t.id === 'guitar'), 'a late reply after Stop changed nothing')

  await p.click('#play')
  await p.waitForTimeout(700)
  await p.evaluate(() => sim.send(0x90, 60, 100))
  await p.waitForTimeout(150)
  await p.evaluate(() => sim.unplug())
  await p.waitForTimeout(100)
  c.ok(
    await p.evaluate(() => musicmaker.engine.active.size === 0),
    'unplugging the keyboard releases held notes',
  )
  await p.evaluate(() => {
    sim.plug()
    sim.send(0x90, 64, 100)
  })
  await p.waitForTimeout(150)
  await p.click('#panic')
  await p.waitForTimeout(500)
  const q = await levels(p, 700, ['master', 'live', 'take', 'bass', 'drums'])
  c.ok(
    Object.values(q).every((v) => v < 1e-4),
    'silent after All notes off',
    q,
  )
  c.ok(!a.errors.length, 'no page errors', a.errors)
} catch (e) {
  c.ok(
    false,
    `stopped early: ${e.message.split('\n')[0]} ${e.stack.split('\n').find((l) => l.includes('jam.mjs')) ?? ''}`,
  )
} finally {
  c.done()
  await a.close()
  process.exit()
}
