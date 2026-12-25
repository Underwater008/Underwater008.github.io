#!/bin/bash
# Grows the land and paints it again, from nothing: about 9 minutes on 4 cores and 600 MB of space in bake/full.
set -e; cd "$(dirname "$0")"; mkdir -p full
for part in terrain render; do g++ -O3 -march=native -ffast-math -fopenmp $part.cpp -o $part; done
./terrain full                 # ridges by hand, rivers, rain drops
./render full 40 3 front       # 40 pixels per degree, 3 x 3 samples: the ledge and the person
./render full 40 3 back        # the land behind
python3 -I pack.py full .. 90 88
./bump.sh
