# Calliope design

A second app on MusicMaker's engine, first called Parlor. The folder, the `parlor` field in saved loops and the storage names keep that name, so nothing already saved breaks. Calliope is the app and its bandmate, Kai for short.

It opens on the **Sing screen**, made for a phone: pick a song and the band plays every verse while the words light up. The **Studio** behind it is the whole earlier app: piano, loops, modulators, lessons. Under 1100 pixels wide it shows one page at a time (`tab()` in `app.js`, the last rules in `styles.css`). It is made to be given away, so it must also run from one HTML file by double-click, on Mac or Windows, with no install, server or account.

## The Sing screen

- It is opening night at the theater. The first screen is a closed curtain and a lit sign, "Tonight, starring" and a name. One tap on Let's sing flies the sign out and opens the curtain on a song that is already playing: the last one sung on this device, at its own key and speed, or the first time one everybody knows (`opener` in `lessons.js`: Jingle Bells in the carol season, Amazing Grace outside it). On a phone that has never opened it, the first word lights up within six seconds of that tap. Pick a song, under it, opens the curtain on the program, with nothing playing. After that the look stays quiet: a valance along the top, a dark stage, and the songs printed as tonight's program. The words on the sign are build options. Nothing is taken from a real show. With less motion asked for, the curtain is simply gone.
- Who is Calliope? is a page of the program about her, with her own recorded telling when `public/live/story.m4a` is packed. A telling may greet someone by name, so the builder leaves it out unless it is told to pack it (`--story`). It opens only from its button.
- Show me how opens a guide page beside the app. The button is there only when the page is built with `--guide`.
- The main singing controls also have buttons. Requests can be typed when a browser cannot listen.
- A song is two bars of piano introduction, then a verse. The introduction returns between verses, and a silent section after the last verse is where it ends. A song with one verse goes round twice.
- Lower and Higher move the tune, chords, band and lit keys together, up to seven half steps either way.
- The glowing keys are the notes of the chord being played, so anything she taps on them fits.
- The key and speed a song is left in are kept for that song in the browser, under `parlor.songs`, and it opens there next time. Being lost slows a song only for now. A song with nothing kept opens as printed, or where a voice fits once one has been found.
- Find my key (`mykey.js`) hears one low note and one high note, each held for most of a second, and keeps the two under `parlor.voice`. `fit` then moves each song by the fewest half steps that bring all of it inside that voice, octaves aside. A song wider than the voice goes where the least is out of reach. It is optional, it asks first, and the microphone closes after the second note. The sound is never kept or sent. A new measurement starts every key afresh, and Lower and Higher have the last word after it.
- Named chords (`vamp` in `song.js`) go round with drums, bass and keys: one bar each, up to 16, and an odd one out is held so the loop comes round evenly. There is never a tune on top. The band keeps to the chart while somebody plays over it, where Play your own follows them instead. `chordsIn` takes a request for chords only when every word in it is a chord or a word that goes around chords, so "play a bad one" is not B, A and D. The feels are easy, slow, rock, jazzy, bossa, beat and waltz, and a blues has a shuffle of its own.
- Teach me still lights a tune in its own key, because that is about fingers and not about a voice.
- "I am lost" lands on the next bar line at the bar where the current line starts, in the same verse, 10 percent slower.
- "Sing", "singing" and "my voice" are about the person. They mean the choir only when it is named, or when singing is added, taken away or changed (`CHOIR` in `mate.js`). "That is too low for my voice" moves the key up.
- `singer.js` reads what a singer asks for: a verse, a note, a song picked for them, how they did. A verse starts from the two bars that lead into it, at the next bar line. Asked for during those two bars, the band carries straight on and only the verse changes.
- Kai does not listen while someone sings, so "how did I sing" gets that answer and a way to Record. She never gives a mark.
- Carols lead from Thanksgiving to January 6 (`carolTime` and `program` in `lessons.js`) and come last the rest of the year, always under their own heading. The same order decides what Kai offers, what Next brings and how Play all runs. Outside those dates she picks no carol for anyone, her own music is not Christmas music, and a new card starts as a birthday card, unless Christmas is asked for. The date is the one on the device.
- When she cannot do something she offers three things to tap, never the whole list. Each one is a request in words, so what is offered is what the reader understands, and a test asks for every one of them. After a tap to talk every request is answered. An open microphone still lets talk go by.
- While the page plays on a phone it asks for the `playback` audio setting, so the ringer switch does not mute it, and holds the screen awake.
- Music sets how loud the band and her keys are, and is remembered. The band drops to 18 percent while the live Kai talks. That dip is on the band alone and Music is on everything, so neither undoes the other. Kai's own slider shows only where a page may set her volume, which an iPhone does not allow. There, "I can't hear you" turns the music down.
- Behind a singer the piano leads and the drums sit back (`SUNG` in `song.js`). Measured in four songs, then left alone.

The Studio's layout and behaviour were modelled on a music app shown in a public livestream. No code, sound, name or song was taken from it: those are our own or openly licensed.

Songs in a row wait in `room.queue`. When a song ends, the next one starts with its own introduction, and players who were sent out stay out. Stop leaves the queue alone, so Play carries on with the same row. Picking a song by hand, going back, or starting anything else ends the row. "Then Jingle Bells" while a song plays adds to it.

**Record** (`take.js`) mixes the microphone and the band into one file in the page. The question comes first, and the microphone opens only when it is answered. The voice goes to the recording and never to the speakers. Without headphones, the browser is asked to take the band back out of the microphone. The band waits in the recording for as long as the sound takes to reach the singer and come back, as the browser reports it. Bluetooth headphones may add a delay the browser does not report, so a real phone has to judge that. Nothing is sent or kept: the recording goes when the page closes, unless it is saved.

## Take me back

- One question, then sound. `memory.js` reads the answer in the page, with no model and no network, so the wait is only the band starting. It gives a scene: a plan for `make.js`, a look for the stage, and the two sentences on the screen.
- What they said and what Kai imagined are always shown apart, under "My picture of it, not a record of what happened". `facts()` returns only words that were there. Nothing about their life is added.
- `HEARD` puts right the names a microphone tends to get wrong ("Inner Sandman"). Metal has its own scene: a mosh pit is metal unless they say it was rap.
- `BANDS` holds twenty artists whose scene gets its own speed, chords and players. The chords are ordinary ones for that kind of music and come from no song. A band whose name is also a word (Sublime, Train, Bush) counts only when the words around it are about music (`WORDS`).
- Asked in words for a band or song she knows by name ("play something like Phish"), Kai opens its scene. Show tunes, and anything to sing, still get a plain "I do not have that one yet".
- `realOne()` gives a tap that opens Spotify's search for the real song, for a song or artist she knows by name and does not have. It is an ordinary link: no account, no key, nothing sent until it is tapped, and Kai's music stops first. Spotify's [developer policy](https://developer.spotify.com/policy) (read December 24, 2026) rules out the rest: its content may not go into an AI model, be mixed or overlapped with other audio, or be controlled through a voice assistant. Its public artist page lists no genres, and tempo and key are marked deprecated and restricted.
- `KNOWN` holds titles and artists only, to place a memory. It has no words, tunes or recordings, and the music in a scene is always Kai's own. She says so. A song on the program opens as that song.
- How sure she is sets what she says: over 0.95 she names it, over 0.8 "I think you mean", below that "Could it be", with Yes and No.
- Every change is worked out from the first version (`remix`), so Back to the original is exact. Players sent out stay out, and levels stay where they were put, until then.
- `look.js` paints the stage. It breathes with the beat, never flashes, and holds still when less motion is asked for.
- `hum.js` compares the steps between hummed notes with every song on the program, in any key. A tune it does not know is not claimed. The microphone is on only for that hum.
- When another song or a new piece starts, the scene is over (`left` in `scene.js`).

**Kept memories** (`kept.js`) are saved in the browser under `parlor.kept`: the person's words, the scene as it was read, the mood and lights, and how the band was left. Storing the reading, not only the words, means a later change to how words are read does not change a memory someone kept. A record that cannot be trusted is made again from its words. There are at most forty, and nothing is removed by voice. A scene that has been recorded over in the Studio is a loop, and is saved there.

**Video** (`film.js`) paints the scene a second time, at 720 by 1280 or 1280 by 720, and records that picture with the band's sound for 28 seconds. A curtain opens, the words come up, and a credit closes it. The words start as the name of the scene, never as what the person told her. The file is H.264 and AAC where the browser can make them, because phones and messages play those. It stops if the page is put away, and Cancel leaves nothing behind. Nothing is sent, and the video goes when the page closes unless it is saved.

## What the Studio does

| In the app that inspired it | Here |
| --- | --- |
| Pack list, Playing card (Flat or Deep), instrument list | Same. The card draws the live sound: thin when quiet, thick when loud |
| Part tiles: bright is sounding, dim is waiting its turn, grey is off | Same, and clicking a tile brings that part in or out |
| Timeline scrolls under a fixed playhead, notes in part colours, white while sounding | Same, plus your own notes |
| Spiral of linked dots. It is the bandmate's body: shown when it listens, thinks or talks | Same shape. It also moves with your playing, a choice of ours |
| Ten modulators and Sliders | All ten work on your live sound. Sliders opens their amounts |
| Piano panel for the sampled piano, a shorter panel for other instruments | Same controls |
| Loop maker, Loops row, transport row, Whole song | Same. Terms are defined below |
| Bandmate: drums at once, then bass, then voices and low strings taking turns, matched to the playing | Same order, from the notes themselves, with no AI needed |
| Chat with tool rows and timings | Same. Rows report what really happened |

What the words mean here:
- **Grows**: each recording is a new layer, and the loop gets longer to fit it. **Goes round**: length stays fixed and every pass adds what you play until you press Space.
- **In fours**: lengths round to 4, 8, 12 or 16 bars. **Any**: whole bars, 1 to 16.
- **Tightness**: how far quantize pulls notes to the grid. The original timing is kept.
- **Whole song**: plays the loop as an intro, verses, a drop and an ending, then stops.
- **Instruments** view: every pack and instrument at once with its sound controls. **Lessons**: carols and folk tunes, one lit key at a time, waiting for you.
- **Red button**: records what you hear to an audio file.

## Pieces (`public/parlor/`)

Shared modules stay in `public/js/`. Small backward compatible hooks are there for it: `Engine.url()`, `asset()`, `wire()` and `out(id)`; `Agent` takes tools, rules and parser from its controller; `Scheduler.accept` takes `{ at, origin }` (land on a chosen beat with a chosen loop top) and `{ inPlace }` (swap notes without cutting what rings); `Session.amend` makes a change that is not an undo step.

- `packs.js`: instruments added to the shared catalogue, packs, presets.
- `studio.js`: `Studio extends Engine`. Tone and level per instrument, a live bus with modulators, a band bus that can fade, the red button's recording. `LEVEL` in `packs.js` evens the instruments out; it was measured, not guessed.
- `sampler.js`: the recorded piano, one recording every third key, in `piano/`.
- `song.js`: the operations Calliope adds to a session, and how loops and band parts fit together when the length or metre changes.
- `room.js`: `Room`, the one object the screen and Kai both use. Everything on screen is read back from it.
- `animals.js`: the Animals pack. Which recording each call uses, the key that plays it as it was recorded, the player, and the words people use for each animal.
- `voices-worklet.js`: choir and unison synth, same message format as the WASM host.
- `fx.js`: the ten modulators. Tempo effects are scheduled from the beat clock, not free-running.
- `parts.js`: band parts. Drums, bass and keys come from the shared arranger; voices sing the strongest right hand note over each chord; low strings answer underneath. In a song the piano accompanies a singer, the guitar picks through the chords, or strums when busy, the flute takes the tune an octave up, and sleigh bells shake on the beat. A 12/8 song moves every part onto thirds of the beat.
- `jam.js`: pure logic. A log of live notes in beats, the newest playing of each bar of the loop, and the order parts enter. Checked once per bar, half a beat before the bar line, so a change lands on that line.
- `loops.js`: pure logic. Start, close, round, quantize, repeat short layers to fill the loop.
- `talk.js`: the live Kai in the Studio. Both screens share one line, held by `sing.js` (`talk`), so there is never a second. While a loop is recorded her microphone and her sound are off and the band keeps its level. If she cannot connect, the button uses the ordinary listening for two minutes, then tries her again.
- `sing.js`: the Sing screen. `live-start.js`: used only by the copy that is put online, it connects the live voice in `public/live/` (see `LIVE-VOICE.md`).
- `memory.js`: pure logic, words to a scene. `scene.js`: the question, the scene and the panel that changes it. `look.js`: the picture behind it. `hum.js`: pitch, notes and the closest song. `control.js`: `parlor.control`, see `CONTROL.md`.
- `giftmaker.js`: Make a gift. It builds its own dialog and styles. The preview and the saved card come from the same function, and the card is one HTML file with no scripts.
- `score.js` draws a song as sheet music. `sheet.js` keeps that drawing in step with the song, verse and key on both screens, and prints it one line of music to a picture so no page ends in the middle of a line.
- `mate.js`: bounded tools and the built-in command reader. The reader goes first; a sentence it does not know goes to Qwen when the server and LM Studio are running. The gift file has only the reader. When someone says something it should have understood, add the phrase to the list in `tests/unit/parlor.test.mjs` first.
- `chords.js`: chords read the way people say them, the feels they can be played in, the twelve bar blues, and the panel to type them on.
- `mykey.js`: a voice from two notes, the key each song needs for it, and the panel that asks.
- `singer.js`: pure logic, the singer's part of the reader, and the three things to tap.
- `birthday.js`: reads the name in "play Happy Birthday for Sam", puts it in the words, and draws the panel.
- `lessons.js`: nineteen tunes with words, verses and chords, the lines to sing from, the band's arrangement (`arranged`), and the lesson that waits for the right key. A length ending in `t` counts thirds of a beat, for songs in 12/8.
- `speech.js`: the browser's own speech recognition, off until asked for.
- `orb.js`, `scope.js`, `timeline.js`, `keyboard.js`, `app.js`: screen.
- `gift/build.mjs`: puts modules, WASM, worklets, recordings and fonts into `gift/Calliope.html`. Options: `--above`, `--title` and `--message` for the sign, `--local` for a file of your own that holds them, `--story yes` or `no`, `--guide`, `--out`, and `--live parlor/js/live-start.js` for the copy that goes online. Worklets are `data:` addresses there, because Chrome refuses `blob:` ones in a page opened from disk.

## What a saved loop holds

Name, tempo, metre, length, form, every layer with its original timing, the band parts and their feel, the heard chords, the instrument, each instrument's sound settings, the modulators and their amounts, and the loop options. Saved loops live in the browser on that computer. Save to a file makes a copy that can be moved.

## Brass

`voices-worklet.js` works out the trumpet and the horn section as it plays. No recording is used. A note opens up as it gets louder, and the bright edge arrives just after the note does. A trumpet is one player, and horns are three, set apart in the room and slightly out of step.

In the band, horns call the singer in during a song's introduction and leave a breath before the words. Under the words they only hold the chords, below the tune, and play them short when the music is brisk. Everyone brings them into a song. A jam has them only when they are asked for. There is no saxophone: Kai says so, and offers the clarinet for your keys or the horns for the band.

## Speaking

- With MusicMaker running on this Mac, Kai answers out loud when she is spoken to, in a voice made by the speech model here (`KAI` in `speech.js`). Typed requests are answered in writing. She stays quiet while a loop is being recorded.
- Online she speaks through the live voice (`LIVE-VOICE.md`). In the Mac app she speaks once a key is added under Kai's Voice. Without one she answers in writing and says so.
- The gift file has no voice for her answers, so she always answers in writing there.

## Animals

Twelve real animals, recorded, in `public/parlor/animals/`: bear, hedgehog, owl, walrus, elephant, whale, parrot, songbird, wolf, loon, frog and cat. The README there says where each recording comes from. All are public domain or CC0, because the page is public, so check the licence before adding one.

- Plays once is the default: one tap is the whole call, the next note takes over, and keys held together sing together. Keeps going repeats the call while the key is down. A second tap plays the next recording of that animal.
- An animal with a clear note follows the keys exactly, moved by whole octaves to sit near middle C. A growl or a huff follows them only part of the way, so it stays a growl. That is the third number in `CALLS`.
- Recordings are fetched when an animal is first wanted. `room.setInstrument` and `room.make` wait for them.
- "What does the owl say?" lets one call out over the music and leaves the keys alone (the `animal` tool). "Make me sound like an owl" puts it on the keys (`sound`). Owl, cat and whale can also take the tune of a piece Kai makes up.
- Requests must name the sound, because songs have animals in them too: Hungry Like the Wolf is a song.

## Rules

1. Calliope runs tools in sequence. Adjacent edits in the same group share one undo step. An earlier action can succeed even if a later one fails. What the jam adds by itself is not an undo step.
2. The heard take keeps one id for the whole jam, so the loop does not restart when chords update.
3. A loop closes on time: a provisional copy lands on the loop top, then the finished notes replace it in place, so the downbeat is neither lost nor doubled.
4. Live notes never wait for the scheduler, the jam or the AI.
5. The gift plays offline. External links and optional browser speech recognition can use the network. The app says so before the mic starts.

## Done when

- From the first screen, two taps start Silent Night with the band and the words, at phone size.
- Every kind of request Kai knows works with Kai, Calliope and what a phone hears instead (Ty, Hi, Chi, Guy).
- Every Studio control does something, and a browser test sees it.
- Four simulated bars bring in drums, then bass, then voices, with chords that match what was played, and a changed progression is followed.
- `gift/Calliope.html` opened from disk with no server plays, loops, saves and reopens.
- Existing MusicMaker tests still pass.
- Sound is measured (level, no clipping, silence after stop). How it sounds is for a person to judge.

## Controls and their checks

`node tests/browser/parlor.mjs` runs all sections at once. Its pages open on December 20, 2026 whatever the date is, because the program changes with the season. Add a section name to run only that one.

| Section | Controls it works |
| --- | --- |
| `memory` | First visit to a playing scene, two contrasting memories, repeated mutes, exact levels, changes and the original, refused requests, Stop measured as silence, and every new screen at five sizes |
| `phoneSafari`, `phoneChrome` | The Sing screen by touch: two taps to a song, words in order, every button, a key change, lost, fading into the next song, the ending, requests, the Music slider by measured sound, Play your own, typing |
| `kept` | A memory kept on a phone, changed, the page closed, opened the way it was left, found by a word, removed, and one that cannot be read |
| `chords` | "Play a twelve bar blues in E" on a phone: the band, its sound, the chord of each bar, and round again. Then C G A minor F, the buttons, playing over it, the panel, and a song after it |
| `onetap` | A phone that has never opened it: one tap, and the time to the first lit word. The last song in its key the next time, Pick a song, July, and the keyboard |
| `mykey` | O Holy Night lowered three times, the page closed, and opened the next day in A. Find my key with a made-up voice: asks first, a refused microphone, every song inside the voice, nothing sent, Lower and Higher after it, and forgetting |
| `season` | The program, Kai's own music, Play all and a new card on four days of the year |
| `singer` | On a phone: three things to tap after a miss, Pick one for me, going to a verse by words and by button, that verse again, too low for my voice, how did I sing, My note by measured sound, and a spoken request that is always answered |
| `row` | Songs in a row on a phone: Play all, the next song by itself, Stop and Play, Next song, one picked by hand, asked for in words, and the end |
| `take` | A stand-in voice recorded with the band: the question first, a refused microphone, both sounds in the file, none of the voice in the speakers, playback, saving, throwing away, and a silent microphone |
| `film` | A whole video made on a phone: the words, the size, the music through to the fade, saving, and throwing away. A wide one that is cancelled leaves nothing |
| `first` | A first visit: the sign, the curtain, who Calliope is, her story plays and stops, the guide link, less motion |
| `phoneSizes` | Every Sing view at 390 by 664, 430 by 740, 440 by 760 and 1440 by 900 in Safari's engine: fits, no overlaps, buttons at least 44 pixels, words that stand out from what is behind them, no old names |
| `letters` | Real presses of A, D and G play on both screens after choosing MIDI keyboard, a reload, typing to Kai, and picking a sound. With MIDI keyboard chosen, each letter shows on the key it plays |
| `phoneStudio` | The Studio by touch in Safari's engine, on two phones, a phone on its side and a tablet: every page fits, keys, tiles, a recorded loop, sounds, typing to Kai, a lesson and its sheet |
| `liveStudio` | The same stand-in in the Studio: one line across both screens, chat, dip, loop recording, sliders, fallback |
| `live` | The live voice hook with a stand-in connection: asks first, runs tools, shows her words, falls back |
| `instruments` | Packs, all 29 instruments, Flat and Deep, While held, Starts in, Rings for, the Instruments view, Escape |
| `aloud` | Asked by voice, she answers by voice with the band turned down, Escape stops her, typing gets writing only, and the first words after opening the Studio's microphone are always answered. `kai-speech.mjs` does it with real speech |
| `animals` | On a phone: all twelve in My keys, a tune on the owl read back for pitch, one tap for a whole howl, a cat asked for by name, what each one says, a whale over a song, and an owl taking the tune of a piece Kai made up |
| `piano` | All ten piano sliders by measured sound, five presets |
| `modulators` | All ten by measured sound, Sliders |
| `jam` | Jam with Kai, order of entry, chords heard, a changed progression, part tiles, typed requests, fade |
| `loops` | Record, Grows, Goes round, lengths, Quantize, Tightness, layer on, off and remove, undo, Save, Open, New, files |
| `transport` | Play, Tempo, Tap, Click, its loudness, Count in, Whole song, red button, octave, arrows, Playing controls, on-screen keys, simulated MIDI and pedal, taller timeline, About |
| `lessons` | All tunes listed, waiting for the right key, Hear it, With the band, Close |
| `layout` | 1920 by 1080, 1440 by 900, 1366 by 650, 1280 by 720: nothing overlaps, spills or is cut off |
| `gift`, `safari` | The one-file gift from disk with the network off, in Chrome and in Safari's engine |

## Only a person can check

- Windows, in Edge or Chrome. The file uses nothing particular to a Mac, but nobody has opened it there.
- A real MIDI keyboard. Safari has no MIDI support, so use Chrome or Edge for one.
- Speaking to Kai through the microphone. Safari's recognition and the live voice each passed on a real iPhone, with small test pages, on 2026-12-23 (`LIVE-VOICE.md`). Nobody has gone through the whole app on one step by step.
- How it sounds. Levels, timing and silence are measured. Whether it is pleasant is for ears.

## Where the melodies come from

O Holy Night follows the De La Salle Hymnal of 1913, checked against five other transcriptions. Joy to the World and Hark! The Herald Angels Sing follow the Open Hymnal Project, 2005 edition, moved to an easier key. Give My Regards to Broadway (Cohan, 1904) is the chorus from the Richmond printing of 1918, and Look for the Silver Lining (Kern and De Sylva) is the refrain from the Harms printing of 1920. Tune and words were read from scans of those pages, and the chord names from their piano parts. Someone to Watch Over Me (Gershwin, 1926) is the refrain from the Harms first edition. Embraceable You (Gershwin, 1930) is both refrains with the chord names printed above them. All of these are in the US public domain. "Memory" and "Over the Rainbow" are not, so they are not here: Kai says so and offers to follow along instead.

The songs for the other eleven months were read from scans of these printings, tune, words and harmony, and then checked a second time, bar by bar:

- Take Me Out to the Ball Game (Von Tilzer and Norworth): the chorus, York Music Co., New York, 1908. Library of Congress, item 2023796112.
- Let Me Call You Sweetheart (Friedman and Whitson): the chorus, Harold Rossiter Music Co., Chicago, copyright 1910. archive.org `letmecallyouswee00frie`.
- Danny Boy (old Irish air, words by Weatherly): both verses, no. 1 in C, Boosey & Co., New York, 1913. archive.org `dannyboysong00weat`. It is the only song that goes below middle C, down to A3.
- Auld Lang Syne (Scotch air, words by Burns): The Golden Book of Favorite Songs, Hall & McCreary, Chicago, 1923, page 37. archive.org `goldenbookoffavo00beat_0`.
- Happy Birthday to You (Mildred and Patty Hill): "Good Morning to You!", verse 2, Harvest Hymns, no. 218, 1924. archive.org `harvesthymnssing00unse`. The print says "dear children". The name goes there.

Three notes in the space of two beats are written as `:2t`, and `score.js` draws them as quarter notes under a bracket with a 3. A chord on the flat sixth is now spelled with a flat, as printed: E flat in G. That also corrects B flat 7 in Take Me Out to the Ball Game, which the sheet showed as A sharp 7.

Left out: Georgia on My Mind, because only a later reprint could be read and not the 1930 printing.

Auld Lang Syne and Happy Birthday are marked `day`: they are there to ask for and to tap, but Kai does not offer them out of the blue.

## Jamming on something named

`jamon.js` holds a book of songs (key, speed, feel and main chords, never a tune or words), a band for each of fifteen feels, and the reader for requests such as "jam on Creep in A". The `jam_on` operation puts the chart up and the band on it. The book wins over chords a model gives, and chords the player says win over both. A song that is not in the book goes to the model when there is one, and Kai says the chords are from memory. With no model she says she does not know it and starts listening.

Two bands go round chords. `chords.js` has the ones somebody names and the twelve bar blues, and marks the song `vamp`. `jamon.js` has a song, a key or a style by name, and marks it `jam`. `read()` asks `chords.js` first. A chart of 17 to 32 bars, or chords with a feel it does not have, such as reggae, falls through to `jamon.js`. Starting any kind of music clears the marks of the others, and a loop recorded over either band keeps its chords. A song on the program is sung, even when somebody says "jam on". `tests/unit/bands.test.mjs` holds these.

The chords in the book were written from memory and checked for whole bars and a bass that lands on them. Nobody has checked them against a published chart, and many are one section of the song.
