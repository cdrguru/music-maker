# Calliope as a Mac app

A window around the one-file gift. It works with no internet, saves files to Downloads, prints, and asks for the microphone in the usual Mac way.

```sh
./build.sh                                   # build/Calliope.app and build/Calliope.zip, for Apple and Intel Macs
./build.sh --title "Robin" --message "Hello."  # any option of gift/build.mjs except --out and --live
build/Calliope.app/Contents/MacOS/Calliope --check /some/folder   # plays a song with the speakers off, checks it, saves a picture, quits
```

It needs Xcode and `rsvg-convert`, and downloads nothing. `gift/*.html` is never touched, and `build/` is not in Git.

## The Tauri version

There is one in `../desktop-tauri`. It shows the same page in the same engine, comes as a disk image, and adds Sing with Skydive to the menu. The two have the same name and identity, so install one or the other.

- This one is a single Swift file, and it needs no downloads to build.
- Neither runs on Windows. There, use the gift file or the online copy in Chrome or Edge.

## What was checked, and what was not

| Check | Result |
| --- | --- |
| Built for | `arm64` and `x86_64` |
| Opened and played on | Mac Studio, Apple M2 Ultra, macOS 27.3, with the speakers off |
| Curtain, a song, the words, Stop, saving a file | Worked, no errors |
| On an Intel Mac | Not tried |
| The microphone and printing, by a person | Not tried |

**It is not confirmed for older Macs.** Apple menu, About This Mac shows the chip and the macOS version. The page needs a WebKit from 2023 or later, which macOS 13.3 has. On an older one the app says so in plain words instead of showing an empty window.

## Good to know

- The app is not signed by an Apple developer account. The first time on another Mac, macOS will refuse to open it. Open System Settings, Privacy & Security, and choose Open Anyway.
- A piano keyboard on a USB cable works in Chrome and Edge, not here: WebKit has no MIDI, the same as Safari.
- Kai's live voice is only in the online copy. Here she hears one request at a time, through the speech recognition in macOS, and every button works without it.
