#!/bin/bash
# Pictures of the sculpture from several sides on one sheet:  look.sh <out.png> "yaw pitch dist ty" ...   (W, H, GAIN, WHAT from outside)
D=$(cd "$(dirname "$0")"; pwd); T=work/walker; mkdir -p $T
if [ ! -x $T/preview ] || [ -n "$(find $D -name '*.h' -newer $T/preview -o -name preview.cpp -newer $T/preview)" ]; then nice g++ -O2 -march=native -ffast-math -fopenmp $D/preview.cpp -o $T/preview || exit 1; fi
out=$1; shift; i=0; files=""
for v in "$@"; do nice $T/preview $T/p$i.ppm $v ${W:-420} ${H:-760} ${GAIN:-1} ${WHAT:-0} || exit 1; files="$files $T/p$i.ppm"; i=$((i+1)); done
python3 -I - $out $files <<'P'
import sys
from PIL import Image
a=[Image.open(f) for f in sys.argv[2:]]; w=sum(i.width for i in a); s=Image.new('RGB',(w,a[0].height)); x=0
for i in a: s.paste(i,(x,0)); x+=i.width
s.save(sys.argv[1])
P
