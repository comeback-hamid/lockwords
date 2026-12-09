#!/bin/sh
# Makes the app's short feedback sounds (round 5, part B; build 12: bell notes, and flip, wrong, streak, tile) with ffmpeg: soft sine tones, no outside sound files.
# Run from apps/mobile: `sh scripts/gen-sounds.sh`. Writes assets/sounds/{pop,right,round,big,flip,wrong,streak,tile}.wav (mono, 44.1 kHz).
set -e
cd "$(dirname "$0")/.."
OUT=assets/sounds
mkdir -p "$OUT"

# A note: starts at S seconds, frequency F Hz, dies away at speed D. A 4 ms rise so it never clicks.
note() { echo "if(gte(t,$1),sin(2*PI*$2*(t-$1))*exp(-(t-$1)*$3)*min(1,(t-$1)/0.004),0)"; }
# A bell note (build 12, item 90: "better sounds"): the same note with two soft higher parts that die away faster
# (4 times and 10 times the pitch, like a wooden bar), so it sounds like a small marimba, not a test tone.
bell() { echo "if(gte(t,$1),(sin(2*PI*$2*(t-$1))*exp(-(t-$1)*$3)+0.22*sin(2*PI*4*$2*(t-$1))*exp(-(t-$1)*$3*2.5)+0.06*sin(2*PI*10*$2*(t-$1))*exp(-(t-$1)*$3*5))*min(1,(t-$1)/0.004),0)"; }
# The last 20 ms fade to silence, so the end never clicks either.
tail_fade() { echo "min(1,($1-t)/0.02)"; }

make() { # name, length in seconds, sound expression
  ffmpeg -loglevel error -y -f lavfi -i "aevalsrc='($3)*$(tail_fade "$2")':s=44100:d=$2" -ac 1 -c:a pcm_s16le "$OUT/$1.wav"
}

# pop: Kai's message comes in. A short soft drop of water: the pitch glides up 520 to 820 Hz in 90 ms.
make pop 0.09 "0.32*sin(2*PI*(520*t+(300)*t*t/(2*0.09)))*exp(-t*38)*min(1,t/0.004)"
# right: a right answer. Two bright bell notes, C6 then G6.
make right 0.32 "0.26*($(bell 0 1046.5 18))+0.24*($(bell 0.08 1568 13))"
# round: the round card. A soft chime, C5 E5 G5.
make round 0.5 "0.22*($(bell 0 523.25 8))+0.2*($(bell 0.08 659.25 8))+0.2*($(bell 0.16 783.99 8))"
# big: a big celebration. The same chime up to C6, the last note rings longer.
make big 0.7 "0.2*($(bell 0 523.25 8))+0.19*($(bell 0.07 659.25 8))+0.19*($(bell 0.14 783.99 8))+0.21*($(bell 0.21 1046.5 5))"
# flip: a card turns. A very soft low knock, like paper on a table.
make flip 0.06 "0.2*sin(2*PI*(300*t-(110)*t*t/(2*0.06)))*exp(-t*70)*min(1,t/0.003)"
# wrong: a wrong answer. Two soft low notes going down, E4 then C4. Gentle, never a buzzer.
make wrong 0.34 "0.2*($(bell 0 329.63 14))+0.2*($(bell 0.11 261.63 11))"
# streak: the streak card and Day 1 (build 12, items 91 and 97). About 1.5 s: the chime runs up C5 E5 G5 C6 E6, the top
# chord (C6 E6 G6) rings, and three light high notes sparkle over it.
make streak 1.5 "0.17*($(bell 0 523.25 7))+0.16*($(bell 0.09 659.25 7))+0.16*($(bell 0.18 783.99 7))+0.17*($(bell 0.27 1046.5 3.2))+0.15*($(bell 0.36 1318.5 3.2))+0.13*($(bell 0.45 1568 3))+0.05*($(note 0.62 2093 6))+0.05*($(note 0.76 2637 6))+0.05*($(note 0.9 3136 5))"
# tile: a Spell it tile goes to its place, or back. A very short soft tick: the pitch falls 900 to 600 Hz in 50 ms.
make tile 0.05 "0.2*sin(2*PI*(900*t-(300)*t*t/(2*0.05)))*exp(-t*60)*min(1,t/0.003)"

ls -l "$OUT"
