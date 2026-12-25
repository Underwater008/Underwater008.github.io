#!/bin/bash
# Cuts the short silent loops the fire shows, from material already in this repo.
# Output: public/home/clips/<id>.mp4 (1280x720), <id>-small.mp4 (640x360, for phones) and <id>.webp (poster).
# Run from the repo root:  bash home/lab/make-clips.sh [id …]   (no id: all seven)
set -euo pipefail
OUT=public/home/clips; mkdir -p "$OUT"
S=public/stellarune-assets; J=junk-presentation/assets; I=public/images; M=moh-presentations/assets
ENC=(-an -c:v libx264 -preset slow -crf 29 -pix_fmt yuv420p -movflags +faststart -r 30)

# still <file> <seconds> <crop x,y,w,h as fractions of the source> <zoom from> <zoom to> <grade>
still() { echo "scale=2560:-2,crop=iw*$3:ih*$4:iw*$1:ih*$2,scale=2560:1440:force_original_aspect_ratio=increase,crop=2560:1440,zoompan=z='$5+($6-$5)*on/($7*30)':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=$7*30:s=1280x720:fps=30,$8,format=yuv420p,setsar=1"; }
# page <seconds> <zoom from> <zoom to>: a whole screenshot, letterboxed on black
page() { echo "scale=2560:-2,pad=2560:1440:0:(oh-ih)/2:color=0x0b0b0b,zoompan=z='$2+($3-$2)*on/($1*30)':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=$1*30:s=1280x720:fps=30,format=yuv420p,setsar=1"; }
NIGHT="eq=brightness=-0.10:contrast=1.12:saturation=1.08,vignette=PI/4.2"   # settle white-background photos into the night
poster() { ffmpeg -v error -y -ss "$2" -i "$OUT/$1.mp4" -frames:v 1 -vf scale=960:-2 -quality 78 "$OUT/$1.webp"; }
# small <id> [quality] [matrix]: the finished film again for phones, which show it about 450 pixels wide.
# Browsers guess from the size of a film how its colours are coded, and guess differently for a small one, so it
# says it itself: bt709 for what came from a camera or an editor, smpte170m for what ffmpeg made out of pictures.
small() { ffmpeg -v error -y -i "$OUT/$1.mp4" -vf scale=640:360 "${ENC[@]}" -crf "${2:-27}" \
  -colorspace "${3:-smpte170m}" -color_primaries bt709 -color_trc bt709 "$OUT/$1-small.mp4"; }

uncredited() {
  ffmpeg -v error -y -i uncredited/presentation/media/2026-site-capture.mp4 -t 8 -vf "scale=1280:720,setsar=1" "${ENC[@]}" "$OUT/uncredited.mp4"; poster uncredited 3; small uncredited; }

junk() {
  ffmpeg -v error -y -i $J/f19253ae-b263-442d-8164-32b19a5c9ea5.png -i $J/c9c31819-eb72-42e2-90d7-2f14f311e41b.png -i $J/7d65e2b6-0797-484f-9826-0b50df1d42f3.png -filter_complex \
  "[0]$(page 4 1.0 1.04)[a];[1]$(page 4 1.0 1.04)[b];[2]$(page 4 1.04 1.0)[c];[a][b]xfade=duration=0.6:offset=3.2[x];[x][c]xfade=duration=0.6:offset=6.4" -t 9.6 "${ENC[@]}" $OUT/junk.mp4; poster junk 1; small junk; }

# Foil in a quick hand flashes six times a second, and more than three can harm people with photosensitive
# epilepsy. So: a calm moment, three times slower, there and back again.
masterworks() {
  ffmpeg -v error -y -ss 10.15 -t 1.6 -i $M/vid_landscape_b.mov -filter_complex \
  "[0]scale=1280:720,hqdn3d=2:2:6:6,eq=contrast=1.06:saturation=1.12:brightness=-0.03,setpts=3*PTS,minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1,trim=end=4.3,setsar=1,split[a][b];[b]reverse,trim=start_frame=1,setpts=PTS-STARTPTS[c];[a][c]concat" "${ENC[@]}" -crf 30 $OUT/masterworks.mp4; poster masterworks 2.3; small masterworks 29 bt709; }

stellarune() {
  T="$S/Stellarune trailer.mp4"
  ffmpeg -v error -y -ss 53 -t 3.2 -i "$T" -ss 126.5 -t 3.4 -i "$T" -ss 168 -t 3.4 -i "$T" -filter_complex \
  "[0]scale=1280:720,fps=30,setsar=1,format=yuv420p[a];[1]scale=1280:720,fps=30,setsar=1,format=yuv420p[b];[2]scale=1280:720,fps=30,setsar=1,format=yuv420p[c];[a][b]xfade=duration=0.4:offset=2.8[x];[x][c]xfade=duration=0.4:offset=5.8" "${ENC[@]}" $OUT/stellarune.mp4; poster stellarune 4.6; small stellarune 27 bt709; }

fu() {
  P=fu-presentation/public/media
  ffmpeg -v error -y -ss 4.5 -t 4 -i $P/walkthrough.mp4 -i $P/slide4_img3.png -i $P/slide4_img5.png -filter_complex \
  "[0]scale=1280:720,fps=30,setsar=1,format=yuv420p[a];[1]$(still 0.0 0.1 1 0.5625 1.0 1.06 3.5 "$NIGHT")[b];[2]$(still 0 0 1 1 1.06 1.0 3.5 "$NIGHT")[c];[a][b]xfade=duration=0.6:offset=3.4[x];[x][c]xfade=duration=0.6:offset=6.3" -t 9.2 "${ENC[@]}" $OUT/fu.mp4; poster fu 5.2; small fu; }

erose() {
  ffmpeg -v error -y -i $I/eRosePreview2.jpg -i $I/eRosePreview1.jpg -filter_complex \
  "[0]$(still 0.22 0.17 0.58 0.58 1.0 1.10 5 "$NIGHT")[a];[1]$(still 0.24 0.16 0.5 0.5 1.08 1.0 4 "$NIGHT")[b];[a][b]xfade=duration=0.7:offset=4.3" -t 8 "${ENC[@]}" $OUT/erose.mp4; poster erose 2; small erose; }

udream() {
  ffmpeg -v error -y -i $I/udreamPreview3.jpg -ss 1.5 -t 4 -i uncredited/presentation/media/2023-newdream.mp4 -filter_complex \
  "[0]$(still 0.12 0.12 0.8 0.8 1.0 1.08 4.6 "$NIGHT")[a];[1]scale=1280:720,fps=30,setsar=1,format=yuv420p[b];[a][b]xfade=duration=0.7:offset=3.9" -t 7.8 "${ENC[@]}" $OUT/udream.mp4; poster udream 1.6; small udream; }

[ $# -gt 0 ] || set -- uncredited junk masterworks stellarune fu erose udream
for id in "$@"; do "$id"; done
