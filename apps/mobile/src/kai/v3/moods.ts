import type { KaiMood } from './parts';

/** How Kai moves in a mood. Figma "Kai · character": idle breathes and blinks, hello waves, happy hops, thinking ponders. */
export type KaiMotion = 'breathe' | 'wave' | 'hop' | 'think' | 'sleep';

export type KaiLook = { mood: KaiMood; motion: KaiMotion };

// Every chat state shows one of the ten Figma moods. A state not named here looks like idle.
const LOOKS = {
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
} satisfies Record<string, KaiLook>;

/** Every state Kai can be in (idle, greeting, listening, thinking, speaking, making, celebrate, waiting, oops, …). */
export type KaiState = keyof typeof LOOKS;
export const KAI_STATES = Object.keys(LOOKS) as KaiState[];

export function kaiLook(state: string): KaiLook {
  return (LOOKS as Record<string, KaiLook>)[state] ?? LOOKS.idle;
}

// One-shot states: how long they play (ms), then the state they return to. "previous" and "hidden" go back to idle.
const ONE_SHOT: Partial<Record<KaiState, [number, string]>> = {
  greeting: [2000, 'idle'],
  wordUsed: [1400, 'previous'],
  gentleNo: [1200, 'speaking'],
  celebrate: [2400, 'idle'],
  levelUp: [1100, 'previous'],
  streak: [1500, 'idle'],
  deckDone: [2600, 'idle'],
  milestone: [3000, 'idle'],
  cheer: [1000, 'previous'],
  planting: [1700, 'idle'],
  sendHard: [1500, 'previous'],
  idea: [1000, 'speaking'],
  yes: [800, 'previous'],
  wink: [900, 'previous'],
  shy: [1800, 'idle'],
  oops: [1200, 'thinking'],
  poke: [520, 'previous'],
  enter: [1000, 'idle'],
  leave: [1100, 'hidden'],
  wake: [2000, 'idle'],
  goodnight: [2400, 'sleeping'],
};

/** A one-shot state (a wave, a hop…) plays for its hold time, then Kai shows the state it returns to. A state that loops returns null. */
export function kaiAfter(state: string): { afterMs: number; next: string } | null {
  const s = ONE_SHOT[state as KaiState];
  if (!s) return null;
  const next = s[1] === 'previous' || s[1] === 'hidden' ? 'idle' : s[1];
  return { afterMs: s[0], next };
}
