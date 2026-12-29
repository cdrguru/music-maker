# How the live voice works

Kai can hold a spoken conversation while the band plays. This is optional: the built-in command reader can run offline. This page explains the design. The scripts that publish one particular copy are not in the repo, because they are tied to one cloud account.

## The path of one request

```mermaid
sequenceDiagram
    participant P as Page (live.js)
    participant S as Your server (connect.js)
    participant V as Live voice model
    participant M as Reasoning model
    P->>S: connection offer, and the code from the link
    S->>V: the same offer, plus the key, instructions and tool list
    V-->>P: answer, then sound both ways over WebRTC
    P->>V: "Kai, a little lower"
    V->>M: the request
    M->>P: tool call: key, down
    P->>P: checks it, changes the song at the next bar line
    P-->>M: what really changed, and the state now
    M-->>V: one short sentence
    V-->>P: Kai says it
```

1. A tap on Kai opens the microphone. `public/live/live.js` sends an offer to `/api/connect`.
2. `cloud/api/src/connect.js` checks the code, adds the key, Kai's instructions and the tools, and starts the session. **The page never sees the key.** The server starts the connection.
3. One model talks and listens. It hands each request to a second one, which may only call the app's own tools. The page runs them, and Kai speaks from the result.

`cloud/profiles.mjs` holds the instructions, and copies the tools from `public/parlor/js/mate.js`, so the voice, the typed chat and the buttons all go through the same bounded tools.

## In the Mac app

`desktop-tauri/src/voice.rs` does the server's job on the person's own OpenAI or Azure key, kept in the Mac's Keychain. The page still never sees it.

## Rules learned from real sessions

`tests/unit/live.test.mjs` and `memory.test.mjs` hold these.

- **Leave nothing optional in a tool.** The model fills in every field it is shown, so an optional field gets a made-up value. A tool that changes one thing takes one required choice.
- **Show the change in the state.** Each result carries `now`. If the model cannot see its change there, it thinks it failed and tries again. One early version went round 20 times on "make the lights blue".
- **One request has five steps at most.** After that the page refuses more changes for it.
- **Stop ends what she was doing.** Any tool call left over from an earlier request is refused.
- **Words come with gaps.** A plain request runs 450 ms after the last word. A memory or a number waits 800 ms more, and one that stops at a word like "the" waits longer. If the model acts first, it is not done twice.
- **Changes are safe to repeat, and never press Play.** Only a new memory, a song or a new piece starts the music.

## Sound

- The band drops to 18 percent while Kai talks, and she counts as talking until her sound has stopped for 0.7 seconds.
- An iPhone does not let a page set the volume of a call, so there the Music slider does that work and Kai's own slider is hidden.
- On an iPhone the page asks for `play-and-record` with echo cancelling off. That kept the music loud in one try, and skipped 0.2 seconds as the microphone opened, against 0.9 with the usual settings. One try each, so treat it as likely and not settled.

## Limits on time and cost

- The page closes the line after 90 seconds without a word, and after 20 minutes in any case.
- The server requires the shared code and allows 40 starts per hour per process. Restarts reset that counter. Browser timers and shared codes cannot enforce a spending cap.
- A spending limit has to live outside the app. The copy this was built for has a scheduled cloud job that adds up the usage meters and removes the voice model at a set total. Set up something like it before you share a link: a budget email does not stop spending.

## Settings

The server reads `CALLIOPE_AZURE_ENDPOINT`, `CALLIOPE_AZURE_KEY`, `CALLIOPE_ACCESS_CODE`, and optionally `CALLIOPE_VOICE_MODEL`, `CALLIOPE_MIND_MODEL` and `CALLIOPE_EFFORT`. On Azure the two models are the names of your own deployments.

## What was measured

| Check | Result |
| --- | --- |
| The hosted page in Chrome, simulated microphone, band playing | "A little lower" moved the key in under a second. "Add some sleigh bells" took about 3 seconds |
| A small test page on a real iPhone (iOS 27.4) | Connected in 1.3 to 2.3 seconds. Four of four actions right, twice. The music stayed as loud |
| Five requests in a row on the live site, after the fixes above | Five of five, one tool call each, 0.6 to 3.2 seconds after the last word |
| Singing while Kai listens, and Kai through a phone speaker at full volume | Not tried |
| The whole app step by step on a real iPhone | Not tried |
| The newer tools (animals, named chords, songs in a row) by voice | Not tried in a live session |
