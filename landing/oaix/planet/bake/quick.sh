#!/bin/bash
# A rough planet in ten seconds, to look at a change of world.js:  ./quick.sh   It lies in tmp/quick; copy planet.bin and light.webp from there over the
# real ones, look at the page (oaix/?debug, then debug.go(2) in the console), and let bake.sh write the good ones afterwards.
cd "$(dirname "$0")" && mkdir -p tmp/quick && set -e
[ tmp/light -nt light.cpp ] || g++ -O3 -march=native -fopenmp -o tmp/light light.cpp
node scene.mjs tmp/quick/scene.bin && nice -n 3 tmp/light tmp/quick/scene.bin tmp/quick/out ${1:-64} ${2:-8} ${3:-9} | tail -1 && node pack.mjs tmp/quick/out tmp/quick/planet.bin | tail -1 | cut -c1-90 && node thin.mjs tmp/quick/planet.bin
python3 - ${1:-64} <<'P'
import sys
from PIL import Image
n = int(sys.argv[1]); Image.frombytes('RGB', (n, n), open('tmp/quick/out.rgb', 'rb').read()).save('tmp/quick/light.webp', quality=90)
P
node walk-map.mjs tmp/quick/planet.bin tmp/quick/walk.ppm
