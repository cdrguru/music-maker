#!/bin/bash
# Builds Calliope.app in Rust with Tauri, for Apple and Intel Macs, and puts it in Calliope.dmg.
#   ./build.sh [--title "Robin"] [--message "..."]    any option of gift/build.mjs except --out and --live
# A sign, an app identity and a site of your own can wait in ../.env, as CALLIOPE_TITLE, CALLIOPE_MESSAGE, CALLIOPE_BUNDLE and CALLIOPE_SITE.
# The page is made fresh from public/parlor every time. gift/*.html is never touched, and no Finder window opens.
set -euo pipefail
cd "$(dirname "$0")"
for option in "$@"; do
  case "$option" in --out | --live) echo "build.sh does not take $option." >&2; exit 1 ;; esac
done
export CALLIOPE_SPOTIFY="${CALLIOPE_SPOTIFY:-yes}" # Find a Song on Spotify, in the menu, when there is a site to open. build-public.sh says no.
export CALLIOPE_SITE="$(node ../gift/local.mjs CALLIOPE_SITE)"
BUNDLE="$(node ../gift/local.mjs CALLIOPE_BUNDLE io.github.cdrguru.calliope)"
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-10}"
export CARGO_TARGET_DIR="$PWD/target"
export RUSTFLAGS="--remap-path-prefix=$HOME=/build" # The app should not carry the name of whoever built it.
PAGE=build/Calliope.html SET=build/icon.iconset DISK=build/disk DMG=build/Calliope.dmg
APP=target/universal-apple-darwin/release/bundle/macos/Calliope.app
mkdir -p $SET $DISK

# The page, and the same icon as the Swift app.
rm -f $PAGE
(cd .. && node gift/build.mjs --local .env "$@" --live parlor/js/live-own.js --out "desktop-tauri/$PAGE")
# Who Kai is and what she can do, for someone who brings a key of their own.
(cd .. && node -e 'import("./cloud/profiles.mjs").then((m) => m.write("desktop-tauri/build/profiles.json"))')
rsvg-convert -w 1024 -h 1024 ../desktop/icon.svg -o build/icon.png
for s in 16 32 128 256 512; do
  sips -z $s $s build/icon.png --out $SET/icon_${s}x$s.png >/dev/null
  sips -z $((s * 2)) $((s * 2)) build/icon.png --out $SET/icon_${s}x$s@2x.png >/dev/null
done
iconutil -c icns $SET -o build/icon.icns

nice -n 10 cargo test --quiet
nice -n 10 cargo tauri build --ci --target universal-apple-darwin --bundles app --config "{\"identifier\":\"$BUNDLE\",\"bundle\":{\"macOS\":{\"bundleVersion\":\"$(date +%Y%m%d%H%M)\"}}}"
cmp $PAGE $APP/Contents/Resources/Calliope.html
codesign --verify --deep --strict $APP

# The disk image: the app, a way to Applications, and where the two sit in the window.
trap 'hdiutil detach -quiet "$PWD/$DISK" 2>/dev/null || true' EXIT
hdiutil create -quiet -ov -size $(($(du -sm $APP | cut -f1) + 20))m -fs HFS+ -volname Calliope build/work.dmg
hdiutil attach -quiet -nobrowse -noautoopen -mountpoint "$PWD/$DISK" build/work.dmg
ditto $APP $DISK/Calliope.app
ln -s /Applications $DISK/Applications
node layout.mjs $DISK
hdiutil detach -quiet "$PWD/$DISK"
hdiutil convert -quiet -ov -format UDZO -imagekey zlib-level=9 build/work.dmg -o $DMG
rm -f build/work.dmg
codesign --force --sign - $DMG
echo "$PWD/$DMG: $(lipo -archs $APP/Contents/MacOS/Calliope), $(du -h $DMG | cut -f1 | tr -d ' ')"
