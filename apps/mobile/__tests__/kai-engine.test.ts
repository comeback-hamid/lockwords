// Kai's motion (docs/design/CHARACTER-KAI-V2.html): the app plays the guide's states with the guide's numbers.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { kaiSet, kaiStep, kaiStill, newKaiMem, type KaiDrawn, type KaiInput } from '@/kai/v3/engine';
import { KAI_STATES, kaiAfter, kaiPlays, kaiRests } from '@/kai/v3/moods';
import SPEC from '@/kai/v3/kai-spec.json';

const FRAME = 1000 / 60;
const QUIET: KaiInput = { level: -1, lookX: 0, lookY: 0, rest: false };
const never = () => 0.99; // no blink soon, no pause in the fake voice

/** Plays a state for `ms` and returns every drawn frame with its time. */
function run(state: string, ms: number, o: { mood?: string; input?: KaiInput; rand?: () => number; from?: string } = {}) {
  const m = newKaiMem(o.from ?? 'idle', o.from ?? 'idle');
  if (o.from || state !== 'idle') {
    for (let i = 0; i < 30; i++) kaiStep(m, FRAME, QUIET, never); // settle in the first state
    kaiSet(m, state, o.mood ?? (o.from ?? 'idle'));
  }
  const frames: { t: number; d: KaiDrawn }[] = [];
  for (let t = FRAME; t <= ms; t += FRAME) frames.push({ t, d: kaiStep(m, FRAME, o.input ?? QUIET, o.rand ?? never) });
  return frames;
}
const at = (frames: { t: number; d: KaiDrawn }[], ms: number) => frames.reduce((a, b) => (Math.abs(b.t - ms) < Math.abs(a.t - ms) ? b : a)).d;

describe('the app has the guide\'s numbers', () => {
  const html = readFileSync(join(__dirname, '../../../docs/design/CHARACTER-KAI-V2.html'), 'utf8');
  const guide = JSON.parse(html.match(/id="kai-spec">\s*(\{[\s\S]*?)<\/script>/)![1]);

  test('every state, pin and default pose is the guide\'s (run `npm run kai:spec` after the guide changes)', () => {
    expect(SPEC.pivots).toEqual(guide.pivots);
    expect(SPEC.poseDefaults).toEqual(guide.poseDefaults);
    expect(SPEC.appStates).toEqual(guide.appStates.map);
    for (const name of guide.states.order) {
      const mine = (SPEC.states as Record<string, { pose: unknown; keys?: unknown; holdMs?: number }>)[name];
      expect(mine.pose).toEqual(guide.states[name].pose);
      expect(mine.keys).toEqual(guide.states[name].keys);
      expect(mine.holdMs).toEqual(guide.states[name].holdMs);
    }
    expect(SPEC.ambient.breathe.periodMs).toBe(guide.ambient.breathe.periodMs);
    expect(SPEC.parts.head).toBe(guide.parts.find((p: { id: string }) => p.id === 'head').svg);
  });
});

describe('app states play guide states', () => {
  test('every app state plays a state of the guide', () => {
    for (const s of KAI_STATES) expect(Object.keys(SPEC.states)).toContain(kaiPlays(s));
    expect(kaiPlays('greeting')).toBe('hello');
    expect(kaiPlays('poke')).toBe('tap');
    expect(kaiPlays('levelUp')).toBe('cheer');
    expect(kaiPlays('making')).toBe('thinking');
    expect(kaiPlays('sleeping')).toBe('sleepy');
    expect(kaiPlays('curious')).toBe('lookAt');
    expect(kaiPlays('not-a-state')).toBe('idle');
  });

  test('a one-shot holds as long as the guide says', () => {
    expect(kaiAfter('enter')?.afterMs).toBe(700);
    expect(kaiAfter('wake')?.afterMs).toBe(1100);
    expect(kaiAfter('poke')?.afterMs).toBe(520);
    expect(kaiAfter('goodnight')).toEqual({ afterMs: 1600, next: 'sleeping' });
    expect(kaiAfter('streak')?.afterMs).toBe(2400); // three hops of 800 ms
  });

  test('resting states rest; thinking, speaking, listening and one-shots do not', () => {
    // Guide 2.2: a breath is 3960 ms, so idle rests after 3 breaths (11.9 s).
    const breath = SPEC.ambient.breathe.periodMs;
    expect(kaiRests('idle')).toEqual({ activeMs: 3 * breath, wakeAfterMs: 20000 });
    expect(kaiRests('sleeping')?.activeMs).toBe(2 * SPEC.ambient.breatheSlow.periodMs);
    const mastered = (SPEC.states.mastered as { keys: { durationMs: number } }).keys.durationMs;
    expect(kaiRests('proud')?.activeMs).toBe(mastered + 3 * breath); // the move first, then 3 breaths
    for (const s of ['thinking', 'making', 'speaking', 'listening', 'greeting', 'celebrate']) expect(kaiRests(s)).toBeNull();
  });
});

describe('still pictures (Reduce Motion, hidden screens)', () => {
  test('a state\'s still picture is its guide pose', () => {
    // Guide 2.2 poses; the face sits 8 units up in every pose (faceDy -8).
    expect(kaiStill('idle', 'idle')).toMatchObject({ lean: 0, armL: 0, armR: 0, faceDy: -8, eyes: 'open', mouth: 'smile', prop: null, blink: 1, t: -1 });
    expect(kaiStill('thinking', 'idle')).toMatchObject({ lean: -3, armR: -106, brows: 'think', mouth: 'flat', prop: 'question' });
    expect(kaiStill('celebrate', 'idle')).toMatchObject({ armL: 106, armR: 112, eyes: 'happy', mouth: 'big', prop: 'sparkles', lift: 0 });
    expect(kaiStill('sleepy', 'idle')).toMatchObject({ eyes: 'closed', prop: 'zz' });
  });

  test('a reaction is laid over the mood Kai is in', () => {
    expect(kaiStill('tap', 'thinking')).toMatchObject({ armR: -106, prop: 'question', eyes: 'happy' });
  });
});

describe('moves', () => {
  test('hello: the right arm swings up and waves, then comes down', () => {
    // Guide 2.2: a dip first (130 ms), then the arm swings up to 119, back to 75, up to 115: two waves of different height.
    const f = run('hello', 2000);
    expect(at(f, 130).armR).toBeLessThan(10); // the small move the other way first
    expect(at(f, 480).armR).toBeGreaterThan(110);
    expect(at(f, 730).armR).toBeLessThan(90); // a wave back
    expect(at(f, 960).armR).toBeGreaterThan(105); // and up again
    expect(at(f, 480).mouth).toBe('open');
    expect(Math.abs(at(f, 2000).armR)).toBeLessThan(25); // on its way down; idle takes it from here
  });

  test('celebrate: three hops of 26 units, the pot tips the other way on the second', () => {
    const f = run('celebrate', 2400);
    for (const top of [344, 1144, 1944]) expect(at(f, top + 20).lift).toBeGreaterThan(21);
    for (const ground of [700, 1500, 2300]) expect(at(f, ground).lift).toBeLessThan(4);
    expect(at(f, 344).tilt).toBeGreaterThan(2);
    expect(at(f, 1144).tilt).toBeLessThan(-2);
    expect(at(f, 100).eyes).toBe('happy'); // the face of the first frame shows from the first moment
    expect(at(f, 100).prop).toBe('sparkles');
  });

  test('a new state glides in: nothing jumps', () => {
    const f = run('thinking', 800);
    expect(Math.abs(f[0].d.armR)).toBeLessThan(25); // not at -106 in one frame
    for (let i = 1; i < f.length; i++) expect(Math.abs(f[i].d.armR - f[i - 1].d.armR)).toBeLessThan(25);
    expect(at(f, 700).armR).toBeLessThan(-100);
  });

  test('idle breathes: the head grows 1.8% and comes back every 3960 ms (guide 2.2)', () => {
    const f = run('idle', 4100);
    expect(at(f, 1980).stretch).toBeGreaterThan(0.014);
    expect(Math.abs(at(f, 3960).stretch)).toBeLessThan(0.004);
  });

  test('open eyes blink; happy eyes do not', () => {
    let n = 0;
    const soon = () => (n++ === 0 ? 0 : 0.99); // the first blink comes at once
    const idle = run('idle', 3000, { rand: soon });
    expect(Math.min(...idle.map((x) => x.d.blink))).toBeLessThan(0.3);
    const happy = run('celebrate', 2400, { rand: () => 0 });
    expect(Math.min(...happy.slice(20).map((x) => x.d.blink))).toBe(1);
  });

  test('an eye shape changes behind a blink', () => {
    const f = run('sleepy', 400);
    expect(f[0].d.eyes).toBe('open');
    expect(Math.min(...f.slice(0, 12).map((x) => x.d.blink))).toBeLessThan(0.3);
    expect(at(f, 300).eyes).toBe('closed');
  });

  test('speaking: the mouth follows the voice', () => {
    const loud = run('speaking', 600, { input: { ...QUIET, level: 0.9 } });
    expect(at(loud, 500)).toMatchObject({ mouth: 'open' });
    expect(at(loud, 500).mouthH).toBeGreaterThan(1.1);
    const silent = run('speaking', 600, { input: { ...QUIET, level: 0 } });
    expect(at(silent, 500).mouth).toBe('smile');
    const fake = run('speaking', 2000, { rand: Math.random });
    expect(new Set(fake.map((x) => x.d.mouthH.toFixed(1))).size).toBeGreaterThan(3); // it moves with no audio too
  });

  test('look at: the eyes follow the point', () => {
    const f = run('lookAt', 800, { input: { ...QUIET, lookX: 1, lookY: -1 } });
    expect(at(f, 800).eyeDx).toBeGreaterThan(2.5);
    expect(at(f, 800).eyeDy).toBeLessThan(-1.5);
  });

  test('a tap: the head tucks down and pops up over the mood Kai is in; the pot never squashes (guide 2.2)', () => {
    const f = run('tap', 520, { from: 'thinking', mood: 'thinking' });
    expect(at(f, 104).stretch).toBeLessThan(-0.05); // the tuck
    expect(at(f, 250).stretch).toBeGreaterThan(0.03); // the pop
    expect(at(f, 250).lift).toBeGreaterThan(3);
    for (const x of f) expect(x.d.sy).toBe(1);
    expect(at(f, 260).armR).toBeLessThan(-100); // the thinking arm stays
    expect(at(f, 260).prop).toBe('question');
  });

  test('rest: the small moves fade out and Kai stands in his pose', () => {
    const f = run('idle', 3000, { input: { ...QUIET, rest: true } });
    const d = at(f, 3000);
    expect(Math.abs(d.stretch)).toBeLessThan(0.002);
    expect(Math.abs(d.stem)).toBeLessThan(0.2);
    expect(d.blink).toBe(1);
  });

  test('the same at 60 and 120 frames a second', () => {
    const slow = newKaiMem('idle', 'idle');
    const fast = newKaiMem('idle', 'idle');
    kaiSet(slow, 'thinking', 'thinking');
    kaiSet(fast, 'thinking', 'thinking');
    let a!: KaiDrawn, b!: KaiDrawn;
    for (let i = 0; i < 18; i++) a = kaiStep(slow, FRAME, QUIET, never);
    for (let i = 0; i < 36; i++) b = kaiStep(fast, FRAME / 2, QUIET, never);
    expect(Math.abs(a.armR - b.armR)).toBeLessThan(3);
  });
});
