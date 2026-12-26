#!/usr/bin/env bash
# Rend le film par segments (un seul passage : ONLY="jeu" scripts/render.sh), puis assemble avec la bande-son.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=${OUT:-renders/segments}; FINAL=${FINAL:-renders/demande.mp4}; FPS=${FPS:-60}; mkdir -p "$OUT"
SEG=("intro 0 7" "bug 7 13" "jeu 13 20" "terre 20 27" "orbite 27 33" "argent 33 40" "grille 40 46" "musique 46 52" "fin 52 58")
for s in "${SEG[@]}"; do read -r n a z <<<"$s"
  if [[ -n "${ONLY:-}" && " $ONLY " != *" $n "* ]]; then continue; fi
  npx --yes hyperframes@0.10.63 render --fps "$FPS" --quality looks --workers "${WORKERS:-2}" --start "$a" --end "$z" --output "$OUT/$n.mp4"
done
if [[ -n "${NOJOIN:-}" ]]; then exit 0; fi
: > "$OUT/list.txt"; for s in "${SEG[@]}"; do echo "file '$(cut -d' ' -f1 <<<"$s").mp4'" >> "$OUT/list.txt"; done
ffmpeg -v error -y -f concat -safe 0 -i "$OUT/list.txt" -i assets/audio/score.wav -map 0:v -map 1:a -c:v copy -af volume=-0.6dB -c:a aac -b:a 256k -movflags +faststart "$FINAL"
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames,duration -of compact "$FINAL"
