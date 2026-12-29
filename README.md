# Music Maker

Play four bars in your browser. Ask for upright bass and a jazz drummer. Keep playing while the band joins on the next available bar.

[![Watch the studio arrange a take and Calliope transpose a song](docs/media/music-maker.gif)](docs/media/music-maker.mp4)

[Open the demo with sound](docs/media/music-maker.mp4) (MP4, recorded with a local model)

I set the direction and made the decisions. AI agents wrote the code. This is an export from a private development repository.

## Play it

Use Node 22 or newer and Chrome or Edge. The app needs no packages or model after cloning.

```sh
git clone https://github.com/cdrguru/music-maker.git
cd music-maker
npm start
```

Open <http://127.0.0.1:4747>, press **Play the demo jam** and type `Add upright bass and a jazz drummer`. Try `Drop everyone out except me`, then `Restore the groove`. These work offline through built-in commands. If a model is already running, choose **Use built-in commands only** in Devices to try them.

For singing, open [Calliope](http://127.0.0.1:4747/parlor/). Pick a song, follow the words and tap **Lower** to change key. [More controls](FEATURE_MAP.md)

## How a request becomes sound

![A studio edit goes through validation and the scheduler. Live keys go straight to the instruments.](docs/media/architecture.png)

The [scheduler](public/js/scheduler.js) works 120 ms ahead. Live notes bypass it. A slow model can miss a bar without holding up your keys.

- The [controller](public/js/tools.js) rejects unknown tools and internal operations. [Session](public/js/session.js) tries a batch of arrangement edits on a draft. One bad operation discards the batch. One undo reverses a committed batch.
- The [agent](public/js/agent.js) cancels superseded requests. Stop and undo invalidate pending edits. The receipt comes from accepted changes. Model prose can still be wrong.
- These guarantees cover studio arrangement edits. Playback, vocal rendering, partner rounds and [Calliope](docs/PARLOR.md) actions can have separate effects. [Regression tests](tests/unit/session.test.mjs)

## How often did the model get it right?

**38 of 40 (95%)** with `qwen/qwen4-35b-a3b` locally on December 29, 2026. Both solo requests previewed the right instrument but left its mixer solo flag off. The test required a persistent edit. One flute request succeeded after a rejected call.

The [first run](eval/first-run.json) scored **37 of 40 (92.5%)**. Asked to silence a nonexistent fifth bar, the model dropped the band across the whole loop. That was a valid edit and the wrong musical decision. The final harness also records temporary playback, rejected calls and errors. The 40 expectations stayed the same.

[Run the evaluation](eval/bandmate.mjs) with `npm run eval` and that model loaded in LM Studio at `127.0.0.1:1234`. Each request goes to the model with the same four-bar take, bass and drums. The score compares song state, including parts that should stay unchanged. It measures neither sound quality nor conversation. [All requests and results](eval/results.json)

The [local server](server/server.mjs) listens on loopback. Remote chat needs `allowCloud` and in-app consent. Optional command-line partners send song context to providers. Check each CLI's permissions and billing before enabling Band. Calliope's browser speech recognition may also use the network. [Design](docs/DESIGN.md) and [live voice](docs/LIVE-VOICE.md)

## Checks

```sh
npm test
npm ci
npx playwright install chromium webkit
make verify-local
```

Mac, Node 22, December 29, 2026. **219 unit tests and 638 browser checks** (108 across the studio, gift cards and cleanup, plus 530 in Calliope). Tests use simulated MIDI and microphone input. A physical keyboard and a full session on a real phone still need hands-on testing.

[MIT](LICENSE) for the project code. The WebAssembly instruments come from [Ambient Town](https://github.com/kieranklaassen/ambient-town). See [credits and licenses](CREDITS.md) for the sounds, fonts and songs.
