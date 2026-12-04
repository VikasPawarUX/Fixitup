#!/bin/sh
# Makes the Poki upload: build/fix-it-up-v<version>.zip (the local game plus the Poki SDK script)
# The version is the one shown at the bottom of Settings (<p id="ver"> in index.html), so the zip's name and the game
# always agree. Once the zip is made, index.html moves on to the next version (v1.23 -> v1.24), ready for the next build.
set -e
# Every build starts fresh: the page gets a build stamp, and the game keeps its save under that stamp, so no
# progress from an earlier upload carries over (all objects locked, starting at the first one).
# Once the game is live, build updates with `sh build.sh --keep-saves` so players keep their workshops.
STAMP=$(date +%Y%m%d%H%M%S)
[ "$1" = "--keep-saves" ] && STAMP=""
cd "$(dirname "$0")"
VER=$(sed -n 's|.*<p id="ver"[^>]*>v\([0-9][0-9]*\.[0-9][0-9]*\)</p>.*|\1|p' index.html)
[ -n "$VER" ] || { echo "No version found in index.html (<p id=\"ver\">)"; exit 1; }
ZIP="fix-it-up-v$VER.zip"
rm -rf build/stage "build/$ZIP"
mkdir -p build/stage
cp -R src lib assets build/stage/
# The game's modules are all listed up front as modulepreloads, so the browser fetches them in one go instead of
# discovering them import by import (four round trips on a CDN). The SDK loads async with a preconnect: it never
# holds up the game's own scripts (src/poki.js waits for it before calling init).
# (only modules something actually imports, so a leftover file is never fetched)
PRELOAD=$( (echo lib/three.min.js; cd build/stage && for f in $(find src -name '*.js' | sort); do grep -rqF "$(basename "$f")" src ../../index.html --exclude="$(basename "$f")" && echo "$f"; done) | sed 's|.*|<link rel="modulepreload" href="&">|' | tr '\n' ' ')
sed -e "s|<html lang=\"en\">|<html lang=\"en\" data-poki-build${STAMP:+ data-save-build=\"$STAMP\"}>|" -e "s|<title>Fix It Up!</title>|<title>Fix It Up!</title>\\
<link rel=\"preconnect\" href=\"https://game-cdn.poki.com\" crossorigin>\\
<script async id=\"poki-sdk\" src=\"https://game-cdn.poki.com/scripts/v2/poki-sdk.js\"></script>\\
$PRELOAD|" index.html > build/stage/index.html
grep -q poki-sdk.js build/stage/index.html || { echo "SDK tag not added"; exit 1; }
find build/stage -name .DS_Store -delete
find build/stage/assets/font -name "*.ttf" -delete; rm -f build/stage/assets/font/Fredoka-latin.woff2 build/stage/assets/font/OFL-fredoka.txt   # the page loads small Latin WOFF2 subsets (Kalam's Latin Extended letters too, only when a Turkish or Polish letter needs them)
rm -f build/stage/assets/GameIcon.png   # the full-size store icon is uploaded to Poki separately; the page uses icon-192.png
(cd build/stage && zip -qr -X "../$ZIP" .)
rm -rf build/stage
NEXT=$(echo "$VER" | awk -F. '{ print $1 "." $2 + 1 }')
sed -i '' "s|\(<p id=\"ver\"[^>]*>\)v$VER</p>|\1v$NEXT</p>|" index.html
echo "Built build/$ZIP (Settings now shows v$NEXT for the next build)"
