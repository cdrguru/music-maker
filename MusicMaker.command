#!/bin/zsh
# Double-click to start MusicMaker. Close this window (or press Control C) to quit it.
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"
command -v node >/dev/null || { echo "MusicMaker needs Node 22 or newer: https://nodejs.org"; read -k1 "?Press any key to close."; exit 1; }
PORT=$(node -e '
const net = require("net"), want = +(process.env.PORT || 4747)
const free = (p) => new Promise((ok) => { const s = net.createServer().once("error", () => ok(false)).once("listening", () => s.close(() => ok(true))).listen(p, "127.0.0.1") })
const up = async (p) => { try { return (await (await fetch(`http://127.0.0.1:${p}/api/health`, { signal: AbortSignal.timeout(1500) })).json()).build === "band-1" } catch { return false } }
;(async () => { for (let p = want; p < want + 12; p++) { if (await up(p)) return console.log("open " + p); if (await free(p)) return console.log("start " + p) } })()')
[[ -z $PORT ]] && { echo "Ports 4747 to 4758 are all busy. Quit another copy and try again."; read -k1 "?Press any key to close."; exit 1; }
URL="http://127.0.0.1:${PORT#* }"
if [[ $PORT == open* ]]; then echo "MusicMaker is already running at $URL"; [[ -n $NO_OPEN ]] || open "$URL"; exit 0; fi
[[ -x .venv/bin/python ]] || echo "Speech is not set up yet. Everything else works. Run setup-speech.command once to add it."
(for i in {1..60}; do node -e 'fetch(process.argv[1] + "/api/health").then(() => process.exit(0), () => process.exit(1))' "$URL" && { [[ -n $NO_OPEN ]] || open "$URL"; break }; sleep 0.25; done) &
export PORT=${PORT#* }
exec node server/server.mjs
