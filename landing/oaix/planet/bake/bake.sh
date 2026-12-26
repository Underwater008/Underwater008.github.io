#!/bin/bash
# Bakes the planet: ./bake.sh [map size 2048] [rays 384]   (a first look: ./bake.sh 1024 96)
cd "$(dirname "$0")" && mkdir -p tmp && set -e
[ tmp/light -nt light.cpp ] || g++ -O3 -march=native -fopenmp -o tmp/light light.cpp
node scene.mjs tmp/scene.bin
nice -n 5 tmp/light tmp/scene.bin tmp/out ${1:-2048} ${2:-384} ${3:-.035}
node pack.mjs tmp/out ../planet.bin
node thin.mjs ../planet.bin
python3 - ../light.webp ${1:-2048} <<'P'
import sys
from PIL import Image
n = int(sys.argv[2]); Image.frombytes('RGB', (n, n), open('tmp/out.rgb', 'rb').read()).save(sys.argv[1], quality=90, method=6)
P
ls -la ../planet.bin ../light.webp
