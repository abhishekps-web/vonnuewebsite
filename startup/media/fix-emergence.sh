#!/usr/bin/env bash
# Replaces the cut in the middle of the emergence clip with a long aligned dissolve (see fix-emergence.py).
# Usage: bash media/fix-emergence.sh [frames_root]   (default: f; needs ffmpeg and python with opencv)
# build-frames.sh calls this for clip d, so a rebuild keeps the fix.
set -eu
cd "$(dirname "$0")"
root="${1:-f}"; d="$root/d"
n=$(ls "$d" | wc -l)
if [ "$n" -ne 193 ]; then echo "emergence fix: clip d has $n frames, not the untouched 193 - left as it is"; exit 0; fi
if ! python -c "import cv2, numpy" 2>/dev/null; then echo "emergence fix: python with opencv not found - clip d keeps its cut"; exit 0; fi
tmp="fix.tmp"; rm -rf "$tmp"; mkdir -p "$tmp/png" "$tmp/d"
read -r head made tail last <<< "$(python fix-emergence.py "$tmp/png" | tr -d '\r')"
i=0
for k in $(seq 1 "$head"); do i=$((i + 1)); cp "$d/$(printf %03d "$k").webp" "$tmp/d/$(printf %03d "$i").webp"; done
ffmpeg -y -loglevel error -start_number 1 -i "$tmp/png/t%03d.png" -fps_mode passthrough \
  -c:v libwebp -quality 72 -compression_level 4 -preset photo -start_number $((head + 1)) "$tmp/d/%03d.webp"
i=$((head + made))
for k in $(seq "$tail" "$last"); do i=$((i + 1)); cp "$d/$(printf %03d "$k").webp" "$tmp/d/$(printf %03d "$i").webp"; done
rm -rf "$d"; mv "$tmp/d" "$d"; rm -rf "$tmp"
echo "emergence fix: clip d is now $(ls "$d" | wc -l) frames"
