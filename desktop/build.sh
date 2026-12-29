#!/bin/bash
# Builds Calliope.app, a Mac window around the one-file gift, for Apple and Intel Macs. Uses only what Xcode installs.
#   ./build.sh [--title "Robin"] [--message "..."]    any option of gift/build.mjs except --out and --live
# A sign and an app identity of your own can wait in ../.env, as CALLIOPE_TITLE, CALLIOPE_MESSAGE and CALLIOPE_BUNDLE.
# The result is build/Calliope.app and build/Calliope.zip. gift/*.html is never touched.
set -euo pipefail
cd "$(dirname "$0")"
OUT=build APP=build/Calliope.app SET=build/icon.iconset
BUNDLE="$(node ../gift/local.mjs CALLIOPE_BUNDLE io.github.cdrguru.calliope)"
mkdir -p $APP/Contents/MacOS $APP/Contents/Resources $SET
(cd .. && node gift/build.mjs --local .env "$@" --out desktop/$APP/Contents/Resources/Calliope.html)
swiftc -O -target arm64-apple-macos12.0 main.swift -o $OUT/calliope-arm64 & A=$!
swiftc -O -target x86_64-apple-macos12.0 main.swift -o $OUT/calliope-x86_64 & B=$!
wait $A; wait $B
lipo -create $OUT/calliope-arm64 $OUT/calliope-x86_64 -output $APP/Contents/MacOS/Calliope
rsvg-convert -w 1024 -h 1024 icon.svg -o $OUT/icon.png
for s in 16 32 128 256 512; do
  sips -z $s $s $OUT/icon.png --out $SET/icon_${s}x$s.png >/dev/null
  sips -z $((s*2)) $((s*2)) $OUT/icon.png --out $SET/icon_${s}x$s@2x.png >/dev/null
done
iconutil -c icns $SET -o $APP/Contents/Resources/icon.icns
cat > $APP/Contents/Info.plist <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Calliope</string>
<key>CFBundleExecutable</key><string>Calliope</string>
<key>CFBundleIdentifier</key><string>$BUNDLE</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>$(date +%Y%m%d%H%M)</string>
<key>CFBundleIconFile</key><string>icon</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>LSApplicationCategoryType</key><string>public.app-category.music</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSMicrophoneUsageDescription</key><string>So Calliope can hear you when you ask her for a song.</string>
<key>NSSpeechRecognitionUsageDescription</key><string>So Calliope can turn what you say into words.</string>
</dict></plist>
P
codesign --force --sign - $APP
ditto -c -k --keepParent $APP $OUT/Calliope.zip
echo "$APP: $(lipo -archs $APP/Contents/MacOS/Calliope), $(du -sh $APP | cut -f1 | tr -d ' ')"
