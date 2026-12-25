#!/usr/bin/env bash
# Draws the app icons (docs/fulltilt/icon-{192,512}.png) with headless
# Chromium from tools/icon.html. Run from anywhere: tools/icon.sh
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
chrome=${CHROME:-$(command -v chromium || command -v google-chrome)}
port=8765
(cd "$root" && exec python3 -m http.server -b 127.0.0.1 "$port" >/dev/null 2>&1) &
server=$!
trap 'kill $server' EXIT
sleep 1
for n in 192 512; do
  "$chrome" --headless --no-sandbox --disable-gpu --hide-scrollbars --window-size="$n,$n" \
    --virtual-time-budget=2000 --screenshot="$root/docs/fulltilt/icon-$n.png" \
    "http://127.0.0.1:$port/fulltilt/tools/icon.html?size=$n" 2>/dev/null
done
