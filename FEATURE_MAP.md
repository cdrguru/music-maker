# Feature map

| Feature | How to reach it |
| --- | --- |
| Demo take, or your own | First screen, or Record in the top bar |
| Play, stop, All notes off, click, tempo, metre, bars | Top bar |
| Chords, key, tighten timing | Now panel and top bar |
| Parts: add, mute, solo, level, instrument | Track list, or ask |
| Piano roll | Centre panel |
| Ask for changes | Talk panel: type, hold to talk, or hands-free |
| Undo and redo | Top bar, or say "undo that" |
| Drop out and restore | "Drop everyone out except me", "Restore the groove" |
| Slow lesson with fingering and comparison | "Teach me the second chord slowly" |
| Record a mic loop | Add loop in the track list |
| Band partners, jobs and rounds | Band button in the Talk panel |
| Song sections | Come with a round, or ask; the name shows while playing |
| Raps, hooks and DJ lines | Ask, for example "rap about the rain"; words show while they play |
| Save, open, export MIDI parts | Top bar |
| MIDI in, audio out, mics, AI and speech status | Devices |

## Calliope

A second app: songs to sing with a band, and a bandmate called Calliope, Kai for short. Open `/parlor/` on the running server, or double-click `gift/Calliope.html` (made by `make gift`). Design: `docs/PARLOR.md`. Live voice: `docs/LIVE-VOICE.md`.

**Sing screen** (opens first, phone or computer)

| Feature | How to reach it |
| --- | --- |
| The curtain and the sign | Opens first. Let's sing starts a song at once: a well-known one the first time, then the last one you sang, in your key. Pick a song opens the list |
| Who Calliope is, and Hear her story | Who is Calliope? at the top |
| Take me back: one question, "What's a song that takes you back to a time you loved?", then a scene that is already playing | Take me back, beside Kai on the first screen, or on Who is Calliope?. Type, Say it, Hum it, or tap an example. Or tell Kai "take me back to prom night in 1986" |
| What was said, what was imagined, and whether the song is one she holds | In the scene. A song on the program opens as the song. An unsure guess asks once, Yes or No |
| Hear the real recording of a song Kai knows by name but does not have | In the scene, tap Hear the real one on Spotify. It opens Spotify, and Kai's music stops |
| Music in the spirit of a band: jam bands on the lawn, 90s rock, hip-hop, blue hour on the water, and twenty bands with a sound of their own | Name the band in Take me back, or tell Kai "play something like Phish" |
| Heavy music: electric guitars through an amp, a riff and a heavy beat | Name a metal band or a mosh pit in Take me back, or tell Kai "play something heavy metal". Electric guitar is also in the Night Club pack |
| Change a scene: mood, lights, energy, each player's exact level, a new detail, and Back to the original | Change it, at the top of a scene, or ask "make it hazy", "make the lights blue", "back to the original" |
| Keep a memory, and go back to it the way you left it: lights, mood, players, levels, key and speed | Keep it, at the top of a scene, or "keep this scene". It is in this browser only. Go back under Take me back, My memories, or "open my memory of Chicago". Remove is in the same list |
| Save a scene as a short video, with its music and your own words on it | Video, at the top of a scene, or "make a video of this". Choose the words, and Tall or Wide, then Make the video. It takes 28 seconds. Then watch it, Save it, Share it, Make another, or Throw it away. It stays on the device. The button is there only when the browser can make one |
| Hum a tune to find any song on the program | Take me back, Hum it. The sound stays in the page |
| Keep a part off, or at an exact level | "Keep the drums off", "drums at 40 percent" |
| Make a gift: a card with a poem or your own words, a picture or video, and a piece of music | Make a gift, beside Kai on the first screen. Four steps, a draft kept in this browser, a preview, then one file to save. Share is there only where the browser offers it, and only on a tap |
| The Mac app, in Swift | `desktop/README.md` |
| The Mac app, in Rust, as a disk image, with Sing with Skydive in its menu | `desktop-tauri/README.md` |
| Kai's live voice on your own OpenAI or Azure key, in the Mac app | The Calliope menu, **Kai's Voice** |
| Connect Spotify, find a song and open it there. Tested with a real account | `/spotify` on your own site, or **Find a Song on Spotify** in the menu of a Mac app built for that site. `docs/SPOTIFY.md` |
| A page to download the Mac app from | `/download` on your own site |
| The start guide, one page for a first-time user | `docs/START-GUIDE.html`, or the PDF beside it |
| Control by another agent | `parlor.control`, see `docs/CONTROL.md` |
| The how-to guide, on the online copy | Show me how, at the top |
| Sing a song with the band: seven carols, eight old favorites and four from Broadway, every verse | Tap a song, or tell Kai "play O Holy Night" |
| Happy Birthday with a name | The Happy Birthday card asks whose it is, or say "play Happy Birthday for Sam". While it plays, "it's for Rose" or New name changes it. The name is never stored |
| Carols in their season | By themselves. They come first from Thanksgiving to January 6, and last the rest of the year, always under their own heading. "No carols" and "something that isn't Christmas" work any day |
| Words with the current word lit | In any song. Big words shows them larger, or ask "give me the words" |
| Sheet music | In any song, Sheet music, or ask "show me the sheet music". The note being sung is lit and the page follows it, in the key and verse you are in. Words goes back. The same button is in the Studio's Lessons |
| Record your voice with the band, and keep the file | Record, at the top of a song, or "record me". It asks about headphones, then plays the song from the top. The end of the song or Stop ends it. Then hear it, Save it, Share it, Sing it again, or Throw it away. It stays on the device |
| Print the music | With the sheet up, Print. The page holds the tune, chords and an easy left hand, then the other verses |
| Play, Stop, Slower, Faster | Buttons, or ask |
| Lower, Higher (moves the whole song) | Buttons, or "a little lower", "that is too low for my voice", "I can't reach the high notes" |
| Your key and speed for each song, remembered on this device | By itself. Move a song with Lower, Higher, Slower or Faster, and it opens that way next time |
| Find my key: sing one low note and one high note, once, and every song opens where that voice fits | Find my key, in the list of songs, or "find my key", "what key should I sing in". It asks before it uses the microphone, and nothing is sent. Forget it, in the same place, or "forget my key", puts every song back as printed |
| Say the chords, get a band: drums, bass and keys go round them, one bar each, and the tune is yours. A twelve bar blues in any key too | Name the chords, in the list of songs or under Play your own, or "play C G A minor F", "play a twelve bar blues in E", "a slow blues in A minor", "play D minor seven, G seven, C with a swing beat". Lower, Higher, Slower, Faster and every player work on it |
| Go to a verse, or sing one again | Verse 1, 2, 3 under Play: tap the lit one to sing it again. Or "start at verse two", "the last verse", "sing that verse again" |
| Hear the note to come in on | My note, under Play, or "give me my note". It plays on the piano, and Kai names it. While the band plays it is the first note of the next line |
| Have a song picked for you | Pick one for me, in the list of songs, or "pick a song for me" |
| "How did I sing?" | Kai says she does not listen while you sing, and offers Record |
| Three things to tap when Kai cannot do what was asked, or when you ask what there is | Under her answer. After one tap to talk she always answers, and says what she heard |
| Piano, Beat, Bass, Strings, Choir, Flute, Horns, Bells, Everyone | Buttons, or "add sleigh bells", "bring in the horns", "more choir", "no drums" |
| Songs in a row: the whole program, all the carols, all the Broadway songs, or the ones you name | Play all, beside Tonight's program, or tell Kai "play all the carols", "play Silent Night then O Holy Night". Next song, at the top, goes on to the next. "What's next?" tells you. Stop and Play keep your place in the row |
| Fade into another song | Ask: "fade into O Holy Night" |
| Turn the music down so Kai can be heard | Music slider, or "turn the music down", "I can't hear you". Kai has her own slider on a computer with the live voice |
| Find your place | Ask: "I am lost" |
| Play along on the keys; the glowing ones fit | Keys at the bottom, or computer keys A to K |
| Change what your keys sound like, a trumpet and a horn section included | My keys, or "make me sound like a trumpet" |
| Play your own, and Kai follows | Last card |
| Talk to Kai | Tap the spiral |
| Studio | Button at the top right, on every screen. A scene from Take me back has it too: the music carries on in the Studio, and Back to the scene returns with your changes. On a phone or tablet it has four pages: Play, Loops, Sounds and Kai, with the keys and Play always in reach (Kai's page has the chat in place of the keys) |

**Studio**. Its band has a ninth part, Guitar, which picks through your chords and strums when it is asked to be busier. Play something for me, on the welcome panel, has Kai make up a piece and play it. The panel shows its name, and offers it again or a new one. In the online copy the microphone button opens the same live Kai as the Sing screen: her words appear in the chat, the band dips while she talks, and she is paused while a loop is being recorded. Music and Kai sliders sit above the chat.

| Feature | How to reach it |
| --- | --- |
| Pick a pack and an instrument | Left side, or Instruments at the top for all 29 at once |
| Animals: play a tune on an owl or a cat, or growl like a bear. Twelve real recordings | Animals pack in the Studio, My keys on the Sing screen, or "make me sound like a wolf" |
| Hear Kai's answers out loud | Talk to her: tap Kai on the Sing screen, or the microphone in the Studio. In the Mac app, add a key under Kai's Voice first |
| Hear what an animal says, over the music | "Kai, what does the walrus say?" |
| Play | Computer keys A to K, the keys on screen, or a MIDI keyboard (switch at the top). The letters play, and show on the keys, with either choice |
| Jam with Kai | Button at the lower right: drums, then bass, then voices and low strings |
| Jam on a song by name, a key or a style. Chords you name, and a twelve bar blues, go to the named chords band above; a chart of 17 to 32 bars, or a feel that band does not have, comes here | Ask Kai: "jam on Wonderwall", "play Hotel California in A minor", "some reggae", "play reggae with the chords A D E". The chords show and light up as they go, and a loop recorded on top keeps them. She has the chords of over 80 songs. For any other, the live Kai gives the chords she remembers and says so. Without a live Kai or a local model, she asks you for the chords or follows what you play |
| Bring a part in or out | Tiles at the top left of the timeline, or ask Kai |
| Ask Kai | Type in the chat, or press the microphone |
| Record a loop, add layers | Space, or Record a loop |
| Grows or Goes round, lengths, Quantize, Tightness | Loop maker |
| Save, Open, New empty loop, save to a file | Loops row above the picture |
| Ten modulators and their amounts | Modulators row, Sliders at its end |
| Piano sliders and presets | Piano panel. Other instruments show a shorter panel |
| Tempo, Tap, Click, Count in | Bottom row |
| Whole song | Bottom right |
| Record what you hear to an audio file | Red button at the top right |
| Lessons with words, every tune on the program, one lit key at a time | Lessons at the top right, or "teach me Silent Night" |
| Whole song loudness or room from the arrow keys; Hold and touch | Keyboard row |
| Back to the Sing screen | Sing, at the top |
| Credits and licences | About Calliope |

