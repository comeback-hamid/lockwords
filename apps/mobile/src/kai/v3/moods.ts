import SPEC from './kai-spec.json';
import type { KaiMood } from './still';

/** How Kai moves in a mood. Figma "Kai · character": idle breathes and blinks, hello waves, happy hops, thinking ponders. */
export type KaiMotion = 'breathe' | 'wave' | 'hop' | 'think' | 'sleep';

export type KaiLook = { mood: KaiMood; motion: KaiMotion };

// Every chat state has a nearest Figma mood (its still picture in the widget and the splash, and its name in tests).
// What it plays on screen is `kaiPlays`: a state of the animation guide. A state not named here looks like idle.
const LOOKS = {
  idle: { mood: 'idle', motion: 'breathe' },
  waiting: { mood: 'idle', motion: 'breathe' },
  curious: { mood: 'idle', motion: 'breathe' },
  listening: { mood: 'listening', motion: 'breathe' },
  speaking: { mood: 'speaking', motion: 'breathe' },
  audio: { mood: 'speaking', motion: 'breathe' },
  nudge: { mood: 'speaking', motion: 'breathe' },

  greeting: { mood: 'hello', motion: 'wave' },
  enter: { mood: 'idle', motion: 'breathe' },
  wake: { mood: 'idle', motion: 'breathe' },
  poke: { mood: 'idle', motion: 'breathe' },
  leave: { mood: 'idle', motion: 'breathe' },

  celebrate: { mood: 'celebrate', motion: 'hop' },
  // b20: Kai keen to go on (the practice more page). The guide has no eager state yet (Hamid makes it): it plays cheer.
  eager: { mood: 'celebrate', motion: 'hop' },
  streak: { mood: 'celebrate', motion: 'hop' },
  levelUp: { mood: 'celebrate', motion: 'hop' },
  deckDone: { mood: 'celebrate', motion: 'hop' },
  milestone: { mood: 'celebrate', motion: 'hop' },
  allDone: { mood: 'celebrate', motion: 'hop' },
  cheer: { mood: 'celebrate', motion: 'hop' },
  wordUsed: { mood: 'mastered', motion: 'hop' },
  proud: { mood: 'mastered', motion: 'breathe' },
  yes: { mood: 'idle', motion: 'breathe' },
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

// One-shot states: how long they play (ms), then the state they return to. The times of the guide's own one-shots
// (hello, celebrate, cheer, tap, yes, gentle no, enter, leave, wake, goodnight) are the guide's holdMs.
// "previous" is the mood Kai was in before (the figure remembers it); here, and for "hidden", it reads as idle.
const ONE_SHOT: Partial<Record<KaiState, [number, string]>> = {
  greeting: [2000, 'idle'],
  wordUsed: [1400, 'previous'],
  gentleNo: [1200, 'speaking'],
  celebrate: [2400, 'idle'],
  levelUp: [1000, 'previous'],
  streak: [2400, 'idle'],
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
  enter: [700, 'idle'],
  leave: [450, 'hidden'],
  wake: [1100, 'idle'],
  goodnight: [1600, 'sleeping'],
};

/** A one-shot state (a wave, a hop…) plays for its hold time, then Kai shows the state it returns to. A state that loops returns null. */
export function kaiAfter(state: string): { afterMs: number; next: string } | null {
  const s = ONE_SHOT[state as KaiState];
  if (!s) return null;
  const next = s[1] === 'previous' || s[1] === 'hidden' ? 'idle' : s[1];
  return { afterMs: s[0], next };
}

/** A one-shot that goes back to the mood Kai was in before it (a tap, a yes, a cheer…). */
export function kaiReturnsToPrevious(state: string): boolean {
  return ONE_SHOT[state as KaiState]?.[1] === 'previous';
}

const PLAYS = SPEC.appStates as Record<string, string>;
// App states the guide does not name yet, and the guide state they play until it does. `eager` (b20, the practice
// more page) plays the guide's own `eager` as soon as `npm run kai:spec` brings one in, with no screen change.
const STAND_IN: Record<string, string> = { eager: 'cheer' };

/** Which guide state an app state plays, for a given guide map and guide states. Pure, for tests. */
export function playsFor(state: string, map: Record<string, string>, states: Record<string, unknown>): string {
  if (map[state]) return map[state];
  if (state in STAND_IN) return state in states ? state : STAND_IN[state];
  return 'idle';
}

/** The state of the animation guide (docs/design/CHARACTER-KAI-V2.html) that an app state plays. */
export function kaiPlays(state: string): string {
  return playsFor(state, PLAYS, SPEC.states);
}

// Thinking, speaking and listening end by themselves when the answer or the line ends: they never rest.
const NEVER_RESTS = ['thinking', 'speaking', 'listening'];
const keysMs = (play: string) => {
  const k = (SPEC.states as Record<string, { keys?: { durationMs: number; repeat?: number | string } }>)[play]?.keys;
  return k ? k.durationMs * (typeof k.repeat === 'number' ? k.repeat : 1) : 0;
};
/**
 * The battery rule (guide, "rest"): a state that stays plays its move, breathes 3 times, then holds still, and moves
 * again after 20 s or when something happens. Test tools see a still screen too. A one-shot ends by itself: null.
 */
export function kaiRests(state: string): { activeMs: number; wakeAfterMs: number } | null {
  const play = kaiPlays(state);
  if (kaiAfter(state) || NEVER_RESTS.includes(play)) return null;
  const slow = play === 'sleepy';
  const breaths = slow ? 2 : SPEC.rules.restBreaths;
  return { activeMs: keysMs(play) + breaths * (slow ? SPEC.ambient.breatheSlow : SPEC.ambient.breathe).periodMs, wakeAfterMs: SPEC.rules.wakeAfterMs };
}
