// Kai 2.2 (b20-garden-animations, PR A): the app follows "Kai & the word garden · Lockwords 2.2"
// (docs/design/CHARACTER-KAI-V2.html). Its numbers come from the guide by `npm run kai:spec`.
import { act, render, screen } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Kai } from '@/kai/kai';
import { KAI_AVATAR_UNDER, kaiAvatarFor } from '@/kai/v3/kai-avatar';
import { KaiFigure, propLayers, reduceFade } from '@/kai/v3/kai-figure';
import SPEC from '@/kai/v3/kai-spec.json';
import { KAI_STATES, kaiPlays, playsFor } from '@/kai/v3/moods';
import { KAI_MOOD_NAMES, stillSvg, type StillOptions, type StillSpec } from '@/kai/v3/still';

const kaiStillSvg = (state: string, o?: StillOptions) => stillSvg(SPEC as unknown as StillSpec, state, o);
const html = readFileSync(join(__dirname, '../../../docs/design/CHARACTER-KAI-V2.html'), 'utf8');
const guide = JSON.parse(html.match(/id="kai-spec">\s*(\{[\s\S]*?)<\/script>/)![1]);

describe('the guide is 2.2', () => {
  test('the app copy is version 2.2 and has the guide\'s avatar', () => {
    expect(guide.version).toBe('2.2');
    expect(SPEC.version).toBe('2.2');
    expect(SPEC.avatar.svg).toBe(guide.avatar.svg);
    expect(SPEC.avatar.pivots).toEqual(guide.avatar.pivots);
    expect(SPEC.avatar.moves.blink.everyMs).toEqual(guide.avatar.moves.blink.everyMs);
    expect(SPEC.avatar.moves.press.scale).toBe(0.94);
  });

  test('the face sits 8 units higher and the tap is a head tuck, not a squash of the pot', () => {
    expect(SPEC.poseDefaults.faceDy).toBe(-8);
    for (const f of (SPEC.states.tap as unknown as { keys: { frames: Record<string, number>[] } }).keys.frames) {
      expect(f.sx).toBeUndefined();
      expect(f.sy).toBeUndefined();
    }
  });
});

describe('eager (the practice more page)', () => {
  test('eager is an app state', () => {
    expect(KAI_STATES).toContain('eager');
  });
  test('it plays cheer while the guide has no eager state', () => {
    expect(SPEC.states).not.toHaveProperty('eager');
    expect(kaiPlays('eager')).toBe('cheer');
    expect(playsFor('eager', {}, { cheer: {} })).toBe('cheer');
  });
  test('it plays the guide\'s eager once the guide has one', () => {
    expect(playsFor('eager', {}, { cheer: {}, eager: {} })).toBe('eager');
    expect(playsFor('eager', { eager: 'eager' }, { eager: {} })).toBe('eager');
  });
});

describe('Reduce Motion (guide 2.2)', () => {
  test('a change of state is a 200 ms fade: the old picture dims, the new one shows at half way', () => {
    expect(reduceFade(0)).toEqual({ opacity: 1, showNew: false });
    expect(reduceFade(40).showNew).toBe(false);
    expect(reduceFade(40).opacity).toBeLessThan(1);
    expect(reduceFade(100).showNew).toBe(true);
    expect(reduceFade(200)).toEqual({ opacity: 1, showNew: true });
  });
});

describe('Reduce Motion: a one-shot returns without a replay', () => {
  test('a new playKey does not play the hello again', async () => {
    jest.useFakeTimers();
    try {
      const mood = () => String(screen.getByTestId(/^kai-mood-/).props.testID).replace('kai-mood-', '');
      await render(<KaiFigure state="greeting" playKey={0} still width={150} />);
      expect(mood()).toBe('hello');
      await act(async () => jest.advanceTimersByTime(2100));
      expect(mood()).toBe('idle');
      await screen.rerender(<KaiFigure state="greeting" playKey={1} still width={150} />);
      expect(mood()).toBe('idle');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('a prop leaves from where it is', () => {
  test('the old and the new prop live in one keyed list, so the old one is not drawn again from nothing', () => {
    expect(propLayers('question', 'bubble')).toEqual([
      { name: 'question', shown: false },
      { name: 'bubble', shown: true },
    ]);
    expect(propLayers(null, 'bubble')).toEqual([{ name: 'bubble', shown: true }]);
    expect(propLayers('bubble', 'bubble')).toEqual([{ name: 'bubble', shown: true }]);
    expect(propLayers('heart', null)).toEqual([{ name: 'heart', shown: false }]);
  });
});

describe('small Kai is the avatar head', () => {
  test('under 48 pt the head, from 48 pt the full figure', () => {
    expect(KAI_AVATAR_UNDER).toBe(48);
    expect(kaiAvatarFor(28)).toBe(true);
    expect(kaiAvatarFor(47)).toBe(true);
    expect(kaiAvatarFor(48)).toBe(false);
    expect(kaiAvatarFor(52)).toBe(false);
  });

  test('the 28 pt welcome mark is the avatar head, with no pot', async () => {
    await render(<Kai size={28} />);
    expect(screen.getByTestId('kai-avatar')).toBeTruthy();
    expect(screen.queryByTestId('kai-canvas')).toBeNull();
  });

  test('the 52 pt coach is the full figure', async () => {
    await render(<Kai size={52} />);
    expect(screen.getByTestId('kai-canvas')).toBeTruthy();
    expect(screen.queryByTestId('kai-avatar')).toBeNull();
  });
});

describe('still pictures for the widget and the splash', () => {
  test('the ten moods', () => {
    expect([...KAI_MOOD_NAMES].sort()).toEqual(['celebrate', 'hardWord', 'hello', 'idle', 'listening', 'mastered', 'newWord', 'sleepy', 'speaking', 'thinking']);
  });

  test('a mood is drawn from the 2.2 parts: the pot with the book and the seed stamp, the face 8 units up', () => {
    const svg = kaiStillSvg('idle');
    expect(svg).toContain((SPEC.parts as Record<string, string>).pot.replace(/'/g, '"'));
    expect(svg).toContain('translate(0 -8)');
    expect(svg).toMatch(/^<svg /);
  });

  test('celebrate has its sparkles; a state with no prop has none', () => {
    expect(kaiStillSvg('celebrate')).toContain('#E9B83A');
    expect(kaiStillSvg('idle', { props: false })).not.toContain('data-prop');
    expect(kaiStillSvg('celebrate')).toContain('data-prop="sparkles"');
  });

  test('the widget can leave out the shadow', () => {
    const shadow = (SPEC.parts as Record<string, string>).shadow.replace(/'/g, '"');
    expect(kaiStillSvg('idle')).toContain(shadow);
    expect(kaiStillSvg('idle', { shadow: false })).not.toContain(shadow);
  });
});
