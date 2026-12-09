#!/bin/sh
# Makes the app's short feedback sounds (round 5, part B; `tile` from build 12) with ffmpeg: soft sine tones, no outside sound files.
# Run from apps/mobile: `sh scripts/gen-sounds.sh`. Writes assets/sounds/{pop,right,round,big,tile}.wav (mono, 44.1 kHz).
set -e
cd "$(dirname "$0")/.."
OUT=assets/sounds
mkdir -p "$OUT"

# A note: starts at S seconds, frequency F Hz, dies away at speed D. A 4 ms rise so it never clicks.
note() { echo "if(gte(t,$1),sin(2*PI*$2*(t-$1))*exp(-(t-$1)*$3)*min(1,(t-$1)/0.004),0)"; }
# The last 20 ms fade to silence, so the end never clicks either.
tail_fade() { echo "min(1,($1-t)/0.02)"; }

make() { # name, length in seconds, sound expression
  ffmpeg -loglevel error -y -f lavfi -i "aevalsrc='($3)*$(tail_fade "$2")':s=44100:d=$2" -ac 1 -c:a pcm_s16le "$OUT/$1.wav"
}

# pop: Kai's message comes in. A short soft drop of water: the pitch glides up 520 to 820 Hz in 90 ms.
make pop 0.09 "0.32*sin(2*PI*(520*t+(300)*t*t/(2*0.09)))*exp(-t*38)*min(1,t/0.004)"
# right: a right answer. Two bright notes, C6 then G6.
make right 0.28 "0.26*($(note 0 1046.5 22))+0.24*($(note 0.08 1568 16))+0.05*($(note 0.08 3136 26))"
# round: the round card. A soft chime, C5 E5 G5.
make round 0.38 "0.22*($(note 0 523.25 11))+0.2*($(note 0.07 659.25 11))+0.2*($(note 0.14 783.99 12))"
# big: a big celebration. The same chime one step longer, up to C6, with a light shimmer.
make big 0.39 "0.2*($(note 0 523.25 10))+0.19*($(note 0.06 659.25 10))+0.19*($(note 0.12 783.99 10))+0.2*($(note 0.18 1046.5 11))+0.04*($(note 0.18 2093 16))"
# tile: a Spell it tile goes to its place, or back. A very short soft tick: the pitch falls 900 to 600 Hz in 50 ms.
make tile 0.05 "0.2*sin(2*PI*(900*t-(300)*t*t/(2*0.05)))*exp(-t*60)*min(1,t/0.003)"

ls -l "$OUT"
