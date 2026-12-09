import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

import { setAudioMode } from '@/feel/audio-mode';
import { feelOn, loadFeel } from '@/feel/setting';
import { phoneSilent } from '@/feel/silent';

// Short soft sounds (round 5, part B; build 12: bell notes and three more), made by `scripts/gen-sounds.sh`.
// pop: Kai's message comes in · right: a right answer · round: the round card · big: a big celebration
// flip: a card turns · wrong: a wrong answer · streak: the streak card and Day 1 (about 1.5 s, with the confetti)
// tile: a Spell it tile goes to its place, or back (build 12, item 101)
// Quiet when the phone is on silent (the `feel` audio mode); the Sounds and vibration switch turns them off.
export type SoundName = 'pop' | 'right' | 'round' | 'big' | 'flip' | 'wrong' | 'streak' | 'tile';

const FILES: Record<SoundName, number> = {
  pop: require('../../assets/sounds/pop.wav'),
  right: require('../../assets/sounds/right.wav'),
  round: require('../../assets/sounds/round.wav'),
  big: require('../../assets/sounds/big.wav'),
  flip: require('../../assets/sounds/flip.wav'),
  wrong: require('../../assets/sounds/wrong.wav'),
  streak: require('../../assets/sounds/streak.wav'),
  tile: require('../../assets/sounds/tile.wav'),
};

const players = new Map<SoundName, AudioPlayer>();

void loadFeel();

// Loads the sounds, so the first one has no delay. A screen that plays them calls it when it shows. Never throws.
export function prepareSounds() {
  for (const name of Object.keys(FILES) as SoundName[]) {
    if (players.has(name)) continue;
    try {
      players.set(name, createAudioPlayer(FILES[name]));
    } catch {
      // no sound: the tap still comes
    }
  }
}

export function play(name: SoundName) {
  if (!feelOn() || phoneSilent()) return; // Android: the ringer on silent or vibrate (iOS: the audio mode does it)
  prepareSounds();
  const player = players.get(name);
  if (!player) return;
  try {
    setAudioMode('feel');
    void player.seekTo(0).catch(() => {}); // the same sound again starts from its start
    player.play();
  } catch {
    // a sound that breaks is skipped
  }
}

// Tests only.
export function resetSounds() {
  players.clear();
}
