#!/bin/bash
# The Mac app for the download page: no name and no message of your own on its sign, and no folder names from this Mac inside it.
# It is built in a plain folder of its own and lands in build/public/, so build/Calliope.dmg stays as it was.
set -euo pipefail
cd "$(dirname "$0")/.."
WORK="${CALLIOPE_PUBLIC_WORK:-/private/tmp/calliope-public}"; mkdir -p "$WORK/gift" "$WORK/desktop" "$WORK/cloud" desktop-tauri/build/public
rsync -a --delete public "$WORK/"
rsync -a gift/build.mjs gift/local.mjs "$WORK/gift/"; rsync -a cloud/profiles.mjs "$WORK/cloud/"; rsync -a desktop/icon.svg "$WORK/desktop/"
rsync -a --exclude build --exclude target --exclude gen desktop-tauri "$WORK/"
export CALLIOPE_BUNDLE="$(node gift/local.mjs CALLIOPE_BUNDLE io.github.cdrguru.calliope)" # The same app, whichever sign it carries.
CALLIOPE_SPOTIFY=no "$WORK/desktop-tauri/build.sh" --above "Tonight, starring" --title "Calliope" --message "Pick a song, and the band plays while you sing."
if grep -qa "$HOME" "$WORK/desktop-tauri/target/universal-apple-darwin/release/bundle/macos/Calliope.app/Contents/MacOS/Calliope"; then echo "The app still names $HOME, so it is not for the public." >&2; exit 1; fi
cp "$WORK/desktop-tauri/build/Calliope.dmg" "$WORK/desktop-tauri/build/Calliope.html" desktop-tauri/build/public/
echo "desktop-tauri/build/public/Calliope.dmg is ready for the download page"
