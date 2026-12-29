# Calliope as a Mac app, in Rust

A Tauri 2 window around the one-file gift, in a disk image you drag to Applications. It works with no internet. It does what the Swift app in `../desktop` does, and adds **Sing with Skydive** to the menu.

```sh
./build.sh                                   # build/Calliope.dmg, for Apple and Intel Macs
./build-public.sh                            # build/public/Calliope.dmg, to give to anyone: no names on it
./build.sh --title "Robin" --message "Hello."  # any option of gift/build.mjs except --out and --live
APP=target/universal-apple-darwin/release/bundle/macos/Calliope.app
$APP/Contents/MacOS/Calliope --check /some/folder   # plays a song with the speakers off and no window to see, checks it, saves pictures, quits
```

The page is built fresh from `public/parlor/` every time, so run `build.sh` again after any change there. `gift/*.html` is never touched. `build/`, `target/` and `gen/` are not in Git. For an identity of your own, put `CALLIOPE_BUNDLE` in `../.env`.

It needs Node, `rsvg-convert`, Xcode's tools, Rust 1.94 with both Mac targets, and `tauri-cli` 2.10. The first build downloads the Rust crates in `Cargo.lock`. No Finder window opens while it builds.

## Opening it the first time

The app is not signed by an Apple developer account, so macOS stops it once on each Mac.

1. Open `Calliope.dmg` and drag Calliope to Applications.
2. Open Calliope. macOS says it cannot check the app for malicious software. Choose **Done**, not Move to Trash.
3. Open System Settings, then Privacy & Security. Scroll down and choose **Open Anyway**.
4. Confirm. After that it opens like any other app.

The first time you talk to Kai, macOS asks about the microphone and about speech recognition. After you install a new build it may ask again.

It uses the same name and identity as the Swift app, so it takes that app's place. Install one or the other.

## Kai's Voice

Kai works with no key: plain requests, with her answers in words. **Kai's Voice** in the menu gives her the live voice of the online copy, on the person's own OpenAI or Azure account.

- For OpenAI: a key. The models start as `gpt-live-1.2` and `gpt-6-luna`, the ones in [OpenAI's guide](https://developers.openai.com/api/docs/guides/live-delegation.md), and can be changed.
- For Azure: the endpoint, a key, and the names of a gpt-live deployment and a GPT deployment.
- Saving asks the service for its list of models. That shows whether the key is good and starts no session.
- The key is in the Mac's Keychain, under Calliope. The page never sees it. The page sends its offer to connect, and `src/voice.rs` trades it for an answer, as `cloud/api` does online. It goes only to OpenAI, or to the https address that was typed.
- The app is not signed by an Apple developer account, so after an update macOS may ask before it lets Calliope read the key again.

`node tests/browser/voice-stand-in.mjs desktop-tauri/build/Calliope.dmg <folder>` runs `--check` from the disk image with a stand-in for the service on this Mac. It costs nothing. `cargo test -- --ignored` tries the Keychain and OpenAI's own address with a made-up key.

## Find a Song on Spotify

With `CALLIOPE_SITE` set in `../.env`, the menu item opens `/spotify` on that site in the usual browser, where the person connects and searches (`docs/SPOTIFY.md`). The app holds no Spotify sign-in, and nothing from Spotify comes back to it or to Kai. Only five people on the app's list may connect, so `build-public.sh` leaves the item out. Publish the page before installing an app that has it.

## Sing with Skydive

Skydive is OpenAI's own helper. It sees the screen, clicks and types, and it lives inside OpenAI's ChatGPT app. **Nothing from OpenAI is in this app or its disk image.** The menu item opens ChatGPT and shows a card with the steps, and a request to copy. If ChatGPT is not on the Mac, the card says so and has a button to OpenAI's download page. Kai is in the page and needs none of this.

What OpenAI's public pages said on December 24, 2026:

| Question | Answer |
| --- | --- |
| May we include it? | No. The [Terms of Use](https://openai.com/policies/row-terms-of-use/) say you may not "Modify, copy, lease, sell or distribute any of our Services", and count "associated software applications" as Services. |
| Can a program start it? | No way is documented. A person must "select Skydive at the bottom of the sidebar" or press the shortcut, by default "Control + Space" ([help page](https://help.openai.com/en/articles/20001745-using-skydive-on-mac-and-windows)). |
| Is there a link that starts it? | None is listed. ChatGPT has [`codex://` links](https://learn.chatgpt.com/docs/app/commands) for chats, settings, skills, schedules, plugins and pets. Skydive is not among them. |
| Who can use it? | "On a Mac, you need macOS 26 or later", and a plan that includes it. Plans and trial offers change, so the card does not name them. |

## How it is made

| File | What it does |
| --- | --- |
| `src/main.rs` | The window, the menu, links and downloads |
| `src/native.rs` | What Tauri has no call for: message boxes, choosing a file, the microphone question, printing, remembering the window |
| `src/outside.rs` | Every action outside the window. During a check each one is written down and not done |
| `src/skydive.rs`, `src/skydive.html` | The menu item and its card |
| `src/voice.rs`, `src/voice.html` | Kai's Voice: its card, the key, and starting a session |
| `src/check.rs` | `--check` |
| `layout.mjs` | Where the icons sit when the disk opens, written without scripting Finder |

- The page can ask the app for two things: to print, and to start Kai's live voice. It has no permission for any Tauri command.
- `strip` stays off. On macOS 27 it wrote a file the system would not load, with "mis-aligned LINKEDIT string pool".

## What differs from the Swift app

- If a file cannot be saved, the message is ours. Tauri does not pass on the reason macOS gave.
- The app is about 25 MB, because it carries Tauri twice, once for each kind of Mac.
- `--check` shows nothing on the screen. The page still draws, and the check asks it to make sure.
- `--check` also tests saving, a link, message boxes, printing to a PDF, the Skydive card and quitting. It ends with PASSED or says what failed, and a failure gives a nonzero exit code. `--pretend-old`, after the folder, tests the message for an old macOS.

## What was checked, and what was not

Checked December 25, 2026 on a Mac Studio, Apple M2 Ultra, macOS 27.3.

| Check | Result |
| --- | --- |
| `--check` from the mounted disk image | Passed. See the note below |
| The Intel half through Rosetta, on an earlier build of the same day | Passed |
| The message for an old macOS, pretended, on an earlier build of the same day | Passed |
| Kai's Voice against the stand-in: a wrong key, a right key, a connection, her voice, the drums, Remove key | Passed |
| Kai's Voice with a real OpenAI or Azure key | Not tried, because it costs money |
| A real Intel Mac, or any macOS before 27 | Not tried |
| Opening it for the first time on another Mac | Not tried |
| The microphone, speech and a paper printer, by a person | Not tried |
| Opening ChatGPT for real, and Skydive working Calliope | Not tried |
| Remembering the window's size, and Full Screen | Not tried by a person |
| How the disk window looks in Finder | Not looked at. The layout file reads back correctly |

Printing failed once in the check, on the first launch of one build, and the cause was not found. The page had not made its sheet music. The 14 launches after it that tested printing on an unchanged page all passed. The check now says what the page was showing, and its window ignores the mouse.
