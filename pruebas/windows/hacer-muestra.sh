#!/bin/bash
# Dos tomas de prueba: una pintura de dominio público con voz sintética. bash hacer-muestra.sh <imagen> <voz.wav> <salida>
set -euo pipefail
IMAGEN="$1"; VOZ="$2"; SALIDA="$3"; mkdir -p "$SALIDA"
T=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$VOZ" | awk '{print $1+1.4}')
hacer() { ffmpeg -nostdin -y -v error -loop 1 -framerate 30 -i "$IMAGEN" -i "$VOZ" -filter_complex "[0:v]scale=1700:-2:in_range=full:out_range=$1,crop=1080:1920:'(iw-1080)/2+30*sin(t*0.9)':'min(ih-1920,250+20*sin(t*0.7))',format=$2[v];[1:a]aresample=48000,adelay=600:all=1,apad=pad_dur=0.8[a]" -map "[v]" -map "[a]" -t "$4" -r 30 -c:v libx264 -preset medium -crf 30 -color_range "$1" -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 128k "$3"; }
hacer tv yuv420p "$SALIDA/muestra.mov" "$T"
hacer pc yuvj420p "$SALIDA/muestra-rango-completo.mov" 11   # como graban muchos Android
ls -l "$SALIDA"
