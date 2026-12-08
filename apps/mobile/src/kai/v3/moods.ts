import spec from '../character-spec.json';
import type { KaiMood } from './parts';

/** How Kai moves in a mood. Figma "Kai · character": idle breathes and blinks, hello waves, happy hops, thinking ponders. */
export type KaiMotion = 'breathe' | 'wave' | 'hop' | 'think' | 'sleep';

export type KaiLook = { mood: KaiMood; motion: KaiMotion };

// Every chat state shows one of the ten Figma moods. A state not named here looks like idle.
const LOOKS: Record<string, KaiLook> = {
  idle: { mood: 'idle', motion: 'breathe' },
  waiting: { mood: 'idle', motion: 'breathe' },
  curious: { mood: 'listening', motion: 'breathe' },
  listening: { mood: 'listening', motion: 'breathe' },
  speaking: { mood: 'speaking', motion: 'breathe' },
  audio: { mood: 'speaking', motion: 'breathe' },
  nudge: { mood: 'speaking', motion: 'breathe' },

  greeting: { mood: 'hello', motion: 'wave' },
  enter: { mood: 'hello', motion: 'wave' },
  wake: { mood: 'hello', motion: 'wave' },
  poke: { mood: 'hello', motion: 'wave' },
  leave: { mood: 'hello', motion: 'wave' },

  celebrate: { mood: 'celebrate', motion: 'hop' },
  streak: { mood: 'celebrate', motion: 'hop' },
  levelUp: { mood: 'celebrate', motion: 'hop' },
  deckDone: { mood: 'celebrate', motion: 'hop' },
  milestone: { mood: 'celebrate', motion: 'hop' },
  allDone: { mood: 'celebrate', motion: 'hop' },
  cheer: { mood: 'celebrate', motion: 'hop' },
  wordUsed: { mood: 'mastered', motion: 'hop' },
  proud: { mood: 'mastered', motion: 'breathe' },
  yes: { mood: 'mastered', motion: 'hop' },
  wink: { mood: 'mastered', motion: 'breathe' },
  shy: { mood: 'mastered', motion: 'breathe' },

  thinking: { mood: 'thinking', motion: 'think' },
  making: { mood: 'thinking', motion: 'think' },
  searching: { mood: 'thinking', motion: 'think' },
  scanning: { mood: 'thinking', motion: 'think' },
  idea: { mood: 'thinking', motion: 'think' },
  confused: { mood: 'thinking', motion: 'think' },

  reading: { mood: 'newWord', motion: 'breathe' },
  reviewing: { mood: 'newWord', motion: 'breathe' },
  planting: { mood: 'newWord', motion: 'hop' },

  oops: { mood: 'hardWord', motion: 'breathe' },
  gentleNo: { mood: 'hardWord', motion: 'breathe' },
  sendHard: { mood: 'hardWord', motion: 'breathe' },

  sleeping: { mood: 'sleepy', motion: 'sleep' },
  goodnight: { mood: 'sleepy', motion: 'sleep' },
  offline: { mood: 'sleepy', motion: 'sleep' },
};

export function kaiLook(state: string): KaiLook {
  return LOOKS[state] ?? LOOKS.idle!;
}

type SpecState = { holdMs?: number; returnsTo?: string };
const STATES = spec.chat.states as Record<string, SpecState>;

/**
 * A one-shot state (a wave, a hop…) plays for its hold time from the spec, then Kai shows the state it returns to.
 * "previous" and "hidden" go back to idle. A state that loops returns null.
 */
export function kaiAfter(state: string): { afterMs: number; next: string } | null {
  const s = STATES[state];
  if (!s?.holdMs || !s.returnsTo) return null;
  const next = s.returnsTo === 'previous' || s.returnsTo === 'hidden' ? 'idle' : s.returnsTo;
  return { afterMs: s.holdMs, next };
}
