# MusicMaker design

Goal: a first session of five steps (play, ask for a band, change it, learn from it, save it) works for any performance, locally, with sound that never waits for the AI.

## Pieces

- `server/server.mjs`: Node, no runtime dependencies, bound to 127.0.0.1. Serves the app, proxies the language model, runs the speech worker, reads and writes `sessions/`. Rejects any Host or Origin that is not loopback.
- `server/speech.py`: one long-lived worker. faster-whisper (medium.en) for speech in, ZONOS3-Mini through mlx-audio for speech out. Both offline.
- `public/js/theory.js`: chords per beat (weighted pitch classes, templates, Viterbi), key estimate with alternatives.
- `public/js/capture.js`: raw MIDI or key events to a take. Keeps original starts, velocities, key lengths and pedal events. Sounding length is derived from the pedal. Quantize is a view over the take, never written into it.
- `public/js/arranger.js`: deterministic, seeded parts for bass, drums, guitar, strings, piano. Reads harmony, accents, swing and the right-hand register from the take.
- `public/js/session.js`: the only place arrangement state changes. Edits are a list of operations validated on a draft, then committed whole or not at all. Each user request is one undo step.
- `public/js/engine.js` and `instrument-worklet.js`: one AudioContext clock. Each track is an AudioWorklet hosting an Ambient Town WASM instrument with a sample-accurate event queue.
- `public/js/tools.js`, `agent.js`, `commands.js`: bounded tools, the model loop, and the local command fallback. Both paths call the same tools.
- `public/js/teach.js`: lesson range, fingering, explanation facts, comparing the turn.
- `public/js/voice.js`: command mic, voice activity detection, push to talk, spoken replies.

- `server/partners.mjs` and `public/js/band.js`: Claude, Codex, Gemini and Grok through their own command-line tools, with tool restrictions and an allowlist of inherited environment variables. Each CLI can still read its own configuration and may incur charges. Answers go through the same bounded tools as every other edit. Off by default. Enabling the band or explicitly checking sign-ins runs external programs. The band setting persists in this browser.
- `/api/rap`: speaks each line locally, finds the words, and stretches them onto the beat. `/api/listen`: measures one recorded pass so a round's leader can mix from facts.
- `arr.form`: a list of sections. Each is one pass of the loop with its own parts, voice and level.

## Rules that keep it honest

1. Clock: beat = anchorBeat + (ctxTime - anchorTime) * bpm / 60 * rate. Scheduler runs from a Worker timer, 120 ms ahead. Live notes bypass it and go straight to the piano worklet.
2. An accepted edit lands at the next bar line that is still beyond the scheduling horizon. The engine keeps a short timeline of arrangements by beat. The queued list in the UI is that timeline.
3. Studio requests carry a session epoch and an abort signal. Stop, undo, a new take, opening a session, or a newer request advances the epoch. A tool call from an old epoch is refused. A newer request also aborts the pending model call.
4. Model prose is untrusted, even if it claims success. The receipt line is written by the engine from the actual change, not by the model.
5. A studio edit batch commits once. Undo groups adjacent commits with the same request ID. Partner rounds, vocal renders and transport actions are separate effects.
6. Loops: notes slightly before the downbeat keep negative starts and sound early on later passes. Notes held past the loop end keep their full length.
7. Lesson mode is an overlay with its own range and rate 0.5. Notes are rescheduled, so pitch does not change. Restore starts the arrangement again at once, from the top.
8. "Half as busy" thins the existing notes by musical weight, so the rest of the part is unchanged.
9. The command mic is off while the assistant speaks (half duplex), and transcripts that match recent speech are dropped. Push to talk, typing, Escape and Stop interrupt speech.
10. Mic loops are separate from the command mic, monitored only on request, and muted if the tempo changes, since they are not time-stretched.
11. Remote chat models need `allowCloud: true` in the config and a tick in the app.

## Verification

Unit tests on the pure modules. Browser tests drive the real app in Chromium with a simulated MIDI port and a synthetic mic file: the demo session, then a different key, tempo and rhythm. Audio is measured per track from the live graph, with onsets compared to scheduled times and silence checked after panic. Run `make verify`.
