# Listening room

Start Music Maker on port 4747 and save a jam. Double-click ../Listen.command in Finder and choose its number. Chrome runs a silent pass without requesting a microphone. The report opens locally. The recording and embedded audio stay on this Mac. A saved vocal loop may contain private audio.

From the app's folder, run these commands to analyze a saved ID without opening the report.

    node listen/capture.mjs song-0123456789ab
    .venv/bin/python listen/analyze.py tests/browser/out/listen/song-0123456789ab
    .venv/bin/python listen/test_listen.py

Each run replaces the derived report for that ID under tests/browser/out/listen. The studio session is read only. Listen.html is standalone. mix.wav is the stereo output after dynamics processing. The numbered mono files are raw float32 channels in capture.json order. Parts are taken before shared reverb and limiting. The scheduling trace supplies note onsets and intended pitches, while pitch and attack detectors use the recorded samples. analysis.json contains the trace, measured Hz and cents when available, and timing matches. The recording covers one loop, without subsequent tails, system audio, room acoustics or speaker latency.

Pitch is an estimate for isolated melody and bass notes, A4 at 440 Hz. Overlaps, recent octave tails and weak periodicity can leave gaps. The spectrogram samples frequencies on a semitone grid and includes harmonics. Drum timing groups nearby events within 23 ms and matches detected attacks within 40 ms. These are onset estimates, not direct measures of hardware latency. A match can represent multiple overlapping hits. Check flagged passages by ear before editing. This measures. It does not judge: a clean report does not mean the music sounds good.
