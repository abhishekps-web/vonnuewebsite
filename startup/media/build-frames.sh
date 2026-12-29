#!/usr/bin/env bash
# Turns the Higgsfield clips in media/source into the scroll frames the page scrubs through.
# Usage: bash media/build-frames.sh   (needs ffmpeg)
# Every frame of the 24 fps source is kept, so scrolling steps through the film frame by frame.
# Frames are written to f.new and swapped in at the end, so the page keeps working during a rebuild.
set -eu
cd "$(dirname "$0")"
WIDTH=1600
QUALITY=72
rm -rf f.new && mkdir f.new
man='{"v":'"$(date +%s)"',"size":['"$WIDTH"','$((WIDTH * 9 / 16))'],"clips":['   # v changes on every build, so browsers never mix old and new frames
sep=""
for id in a b c d e f; do
  src="source/c$id.mp4"
  [ -f "$src" ] || continue
  mkdir -p "f.new/$id"
  ffmpeg -y -loglevel error -i "$src" -vf "scale=$WIDTH:-2:flags=lanczos" -fps_mode passthrough \
    -c:v libwebp -quality "$QUALITY" -compression_level 4 -preset photo "f.new/$id/%03d.webp"
  [ "$id" = d ] && bash fix-emergence.sh f.new   # the emergence clip has a cut in the middle: rebuilt as a long dissolve
  n=$(ls "f.new/$id" | wc -l)
  man="$man$sep"'{"id":"'"$id"'","n":'"$n"'}'
  sep=","
  echo "clip $id: $n frames, $(du -sh "f.new/$id" | cut -f1)"
done
rm -rf f && mv f.new f
printf '%s]}\n' "$man" > manifest.json
cat manifest.json
