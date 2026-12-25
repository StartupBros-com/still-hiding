#!/usr/bin/env bash
# Films the demo in three parts at once and joins them with the voice.
# Usage: SITE=... ALT=... ATTACK=... BROWSER=... ./make.sh <work folder> <out.mp4>     (run voice.py <work folder> first)
set -euo pipefail
work=$(realpath "$1") out=$(realpath "$2")   # ffmpeg reads the list of parts from its own folder
cd "$(dirname "$0")"
FROM=flyer TO=sealed node film.mjs "$work" "$work/part1.mp4" & a=$!
FROM=overlap TO=tested node film.mjs "$work" "$work/part2.mp4" & b=$!
FROM=own TO=close node film.mjs "$work" "$work/part3.mp4" & c=$!
wait $a; wait $b; wait $c
printf "file '%s'\n" "$work/part1.mp4" "$work/part2.mp4" "$work/part3.mp4" > "$work/parts.txt"
ffmpeg -v error -y -f concat -safe 0 -i "$work/parts.txt" -i "$work/voice.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart "$out"
