# Controlling Calliope from another agent

An agent that can run script in the page uses `parlor.control`. An agent that works from the screen, such as Skydive, uses the buttons: each has a plain name, and on and off are marked with `aria-pressed`. The control object runs in the page. The ask action can use the configured model.

```js
parlor.control.state()                                    // what is true now
parlor.control.actions()                                  // what can be done, with the arguments
await parlor.control.do('part', { id: 'drums', on: false })
await parlor.control.do('level', { id: 'bass', percent: 40 })
```

Part and level commands set an explicit state. Repeating them is safe. Check the state before retrying actions such as skip or ask, which can advance a song or run a second request.

`do` returns `{ ok, changed, error, state }`. `state` reports the arrangement and clock after the action. `changed` compares the two snapshots, ignoring position, pending and spoken text. If something cannot be done, `ok` is false and `error` says why in plain words.

| Action | Arguments | What it does |
| --- | --- | --- |
| `play`, `stop` | | Start what is ready, or stop all sound |
| `part` | `id`, `on` | One part in or out |
| `level` | `id`, `percent` 0 to 150 | One part at an exact loudness. 100 is normal, 0 is off |
| `music` | `percent` 0 to 100 | All of the music |
| `tempo` | `bpm` 50 to 200 | The speed |
| `song` | `title` | A song from the program, with its words |
| `songs` | `titles`: a list, or `all the carols`, `all the Broadway songs`, `every song` | Songs one after another |
| `skip` | | On to the next song in the row |
| `memory` | `text` | A scene from a memory, in the person's words |
| `scene` | `mood`, `light` | Change the scene that is on |
| `keep` | | Keep the scene that is on, in this browser |
| `open` | `name`: a word or two from it | Open a memory that was kept |
| `original` | | The scene as it first was |
| `home` | | Back to the songs |
| `ask` | `text` | A plain request to Kai |

In `state()`, `parts` lists every part with `on` and `percent`, `position` is the bar and beat being heard, and `pending` is true while a change waits for the next bar line.

The browser needs one tap from a person before it lets a page make sound, so a person taps the sign first: "Let's sing" starts a song, and "Pick a song" opens the list with nothing playing. The microphone is also asked for by the person, never by an agent. Asked through `ask` to record a voice or make a video, she opens the panel on the screen, and the person starts it.

Skydive is a separate app that a person starts. Calliope does not include it or install it.
