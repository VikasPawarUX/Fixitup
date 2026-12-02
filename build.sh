#!/bin/sh
# Makes the Poki upload: build/fix-it-up.zip (the local game plus the Poki SDK script)
set -e
cd "$(dirname "$0")"
rm -rf build/stage build/fix-it-up.zip
mkdir -p build/stage
cp -R src lib assets build/stage/
sed -e 's|<html lang="en">|<html lang="en" data-poki-build>|' -e 's|<title>Fix It Up!</title>|<title>Fix It Up!</title>\
<script defer src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>|' index.html > build/stage/index.html
grep -q poki-sdk.js build/stage/index.html || { echo "SDK tag not added"; exit 1; }
find build/stage -name .DS_Store -delete
rm -f build/stage/assets/GameIcon.png   # the full-size store icon is uploaded to Poki separately; the page uses icon-192.png
(cd build/stage && zip -qr -X ../fix-it-up.zip .)
rm -rf build/stage
echo "Built build/fix-it-up.zip"
