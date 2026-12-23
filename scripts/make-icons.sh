#!/bin/sh
# Renders all icon files from the two SVG drawings (needs rsvg-convert and ImageMagick).
set -e
cd "$(dirname "$0")/../resources"
t=$(mktemp -d)
for s in 16 20 24 32; do rsvg-convert -w $s -h $s icon-small.svg -o "$t/$s.png"; done
for s in 40 48 64 128 256 512; do rsvg-convert -w $s -h $s icon.svg -o "$t/$s.png"; done
mkdir -p icons
for s in 16 24 32 48 64 128 256 512; do cp "$t/$s.png" "icons/${s}x$s.png"; done
cp "$t/256.png" icon.png
cp "$t/32.png" tray.png
rsvg-convert -w 384 -h 384 icon.svg -o ../docs/icon.png
convert "$t/16.png" "$t/20.png" "$t/24.png" "$t/32.png" "$t/40.png" "$t/48.png" "$t/64.png" "$t/128.png" "$t/256.png" icon.ico
rm -r "$t"
