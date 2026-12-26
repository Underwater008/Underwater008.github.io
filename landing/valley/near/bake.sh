#!/bin/bash
# Grows the way down again: about a minute. Big files go to $S/two/bake/near-part.
set -e; cd "$(dirname "$0")/bake"; O=../../../bake/near-part; mkdir -p $O
for p in shape light; do [ $O/$p -nt $p.cpp ] || g++ -O3 -march=native -ffast-math -fopenmp -w $p.cpp -o $O/$p; done
nice $O/shape $O ${1:-1.5} && nice $O/light $O && python3 -I pack.py $O .. && python3 -I hill.py $O/base.f32 $O/base.png
