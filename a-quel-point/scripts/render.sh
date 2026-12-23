#!/usr/bin/env bash
# Rend le film par segments (re-rendre un passage : ONLY="sun core" scripts/render.sh), puis assemble avec la bande-son.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=${OUT:-renders/segments}; FINAL=${FINAL:-renders/a-quel-point.mp4}; FPS=${FPS:-60}; mkdir -p "$OUT"
SEG=("ice 0 9.5" "boil 9.5 16" "sun 16 20" "core 20 24" "cern 24 30" "end 30 36")
for s in "${SEG[@]}"; do read -r n a z <<<"$s"
  if [[ -n "${ONLY:-}" && " $ONLY " != *" $n "* ]]; then continue; fi
  npx --yes hyperframes@0.10.63 render --fps "$FPS" --quality looks --workers 2 --start "$a" --end "$z" --output "$OUT/$n.mp4"
done
: > "$OUT/list.txt"; for s in "${SEG[@]}"; do echo "file '$(cut -d' ' -f1 <<<"$s").mp4'" >> "$OUT/list.txt"; done
ffmpeg -v error -y -f concat -safe 0 -i "$OUT/list.txt" -i assets/audio/score.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart "$FINAL"
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames,duration -of compact "$FINAL"
