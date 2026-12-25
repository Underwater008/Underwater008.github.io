#!/bin/bash
# The dev server never re-reads a module it has served once; a new number makes it look again.
cd "$(dirname "$0")/.." && n=$(date +%H%M%S)
sed -i -E "s/(style\.css|main\.js)(\?v=[0-9]+)?\"/\1?v=$n\"/" index.html && sed -i -E "s/(\.\/shader\.js)(\?v=[0-9]+)?'/\1?v=$n'/" main.js && grep -ho 'v=[0-9]*' index.html main.js | sort | uniq -c
