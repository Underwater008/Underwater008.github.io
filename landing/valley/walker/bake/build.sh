#!/bin/bash
# The sculpture (sculpt.h, wood.h) becomes ../person.bin: about ten seconds.
cd "$(dirname "$0")"; T=work/walker; mkdir -p $T
nice g++ -O2 -march=native -ffast-math -fopenmp person.cpp -o $T/person && nice $T/person ../person.bin "$@"
