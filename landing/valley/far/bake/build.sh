#!/bin/bash
# Everything of the far land from the grown land (two/bake/full), about a minute. Big files go to two/bake/far.
set -e; cd "$(dirname "$0")"; T=../../../bake; mkdir -p $T/far
for part in mesh colour; do g++ -O3 -march=native -ffast-math -fopenmp $part.cpp -o $T/far/$part 2>/dev/null; done
nice $T/far/mesh $T/full $T/far ${1:-40000}   # net.i32, and what can be seen from the way
nice $T/far/colour $T/full $T/far             # atlas.f32
python3 -I pack.py $T/far .. ${2:-82}         # land.webp, land.bin
