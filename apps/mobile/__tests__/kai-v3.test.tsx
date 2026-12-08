// The V3 Kai: the sprout in a terracotta pot (Figma r8NCAP58oDg6gIE0vaaFjl, "Kai · character").
import { act, render, screen } from '@testing-library/react-native';

import { KaiFigure, kaiRest } from '@/kai/v3/kai-figure';
import { KAI_STATES, kaiAfter, kaiLook } from '@/kai/v3/moods';
import { KAI_BASE, KAI_MOODS } from '@/kai/v3/parts';

const STATES = KAI_STATES;
const GREETING_MS = 2000; // the wave plays 2 s

describe('Kai moods', () => {
  test('the ten Figma moods are all there, each with a sprout, a head, a face and two arms', () => {
    expect(Object.keys(KAI_MOODS).sort()).toEqual(
      ['celebrate', 'hardWord', 'hello', 'idle', 'listening', 'mastered', 'newWord', 'sleepy', 'speaking', 'thinking'],
    );
    for (const m of Object.values(KAI_MOODS)) {
      for (const part of [m.sprout, m.head, m.face, m.armL, m.armR]) expect(part).toMatch(/^<g /);
    }
    for (const part of Object.values(KAI_BASE)) expect(part).toMatch(/^<g /);
  });

  test('moods with open eyes can blink: their eyes are a part of their own', () => {
    expect(KAI_MOODS.idle.eyes).toMatch(/^<g /);
    expect(KAI_MOODS.idle.eyeY).toBeGreaterThan(120);
    expect(KAI_MOODS.idle.face).not.toContain('fill="white"');
    expect(KAI_MOODS.celebrate.eyes).toBe(''); // happy closed eyes do not blink
  });

  test('every chat state shows a Figma mood', () => {
    expect(STATES).toHaveLength(39); // every state the old Kai had: no screen loses one
    for (const s of STATES) expect(Object.keys(KAI_MOODS)).toContain(kaiLook(s).mood);
    expect(kaiLook('not-a-state')).toEqual(kaiLook('idle'));
  });

  test('idle breathes, hello waves, happy hops, thinking ponders', () => {
    expect(kaiLook('idle')).toEqual({ mood: 'idle', motion: 'breathe' });
    expect(kaiLook('greeting')).toEqual({ mood: 'hello', motion: 'wave' });
    expect(kaiLook('celebrate')).toEqual({ mood: 'celebrate', motion: 'hop' });
    expect(kaiLook('streak').motion).toBe('hop');
    expect(kaiLook('thinking')).toEqual({ mood: 'thinking', motion: 'think' });
    expect(kaiLook('making').mood).toBe('thinking');
    expect(kaiLook('sleeping').mood).toBe('sleepy');
    expect(kaiLook('oops').mood).toBe('hardWord');
  });

  test('a one-shot state returns after its hold time; a looping state stays', () => {
    expect(kaiAfter('greeting')).toEqual({ afterMs: GREETING_MS, next: 'idle' });
    expect(kaiAfter('oops')).toEqual({ afterMs: 1200, next: 'thinking' });
    expect(kaiAfter('cheer')?.next).toBe('idle'); // "previous" goes back to idle
    expect(kaiAfter('thinking')).toBeNull();
    expect(kaiAfter('idle')).toBeNull();
  });
});

describe('Kai figure', () => {
  const mood = () => String(screen.getByTestId(/^kai-mood-/).props.testID).replace('kai-mood-', '');

  test('it fits the same box as before, so no screen moves', async () => {
    await render(<KaiFigure state="idle" playKey={0} still width={280} />);
    const box = screen.getByTestId('kai-figure');
    expect(box.props.style).toEqual(expect.objectContaining({ width: 280, height: 200 }));
  });

  test('it shows the mood of its state, also when Reduce Motion is on', async () => {
    await render(<KaiFigure state="thinking" playKey={0} still width={150} />);
    expect(mood()).toBe('thinking');
    await screen.rerender(<KaiFigure state="sleeping" playKey={0} still={false} width={150} />);
    expect(mood()).toBe('sleepy');
  });

  test('a wave ends by itself: after the hold time Kai is back to idle', async () => {
    jest.useFakeTimers();
    try {
      await render(<KaiFigure state="greeting" playKey={0} still={false} width={150} />);
      expect(mood()).toBe('hello');
      await act(async () => jest.advanceTimersByTime(GREETING_MS + 50));
      expect(mood()).toBe('idle');
    } finally {
      jest.useRealTimers();
    }
  });

  test('a new playKey plays the wave again', async () => {
    jest.useFakeTimers();
    try {
      await render(<KaiFigure state="greeting" playKey={0} still={false} width={150} />);
      await act(async () => jest.advanceTimersByTime(GREETING_MS + 50));
      expect(mood()).toBe('idle');
      await screen.rerender(<KaiFigure state="greeting" playKey={1} still={false} width={150} />);
      expect(mood()).toBe('hello');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('Kai in a browser', () => {
  test('the web canvas draws the same V3 figure, marked kai-live for the browser tests', async () => {
    // Jest loads the browser file by its full name (Metro picks it on the web).
    const { KaiCanvas: WebKai } = jest.requireActual('../src/kai/kai-canvas.web') as typeof import('../src/kai/kai-canvas.web');
    await render(<WebKai state="celebrate" playKey={0} still width={168} />);
    expect(screen.getByTestId('kai-live')).toBeTruthy();
    expect(screen.getByTestId('kai-mood-celebrate')).toBeTruthy();
  });
});

describe('Kai rests (saves battery, lets test tools see a still screen)', () => {
  test('idle and sleepy move for a few seconds, then hold still, and wake again after about 20 s', () => {
    for (const motion of ['breathe', 'sleep'] as const) {
      const r = kaiRest(motion);
      expect(r).not.toBeNull();
      expect(r!.activeMs).toBeGreaterThan(2000);
      expect(r!.activeMs).toBeLessThanOrEqual(12000);
      expect(r!.wakeAfterMs).toBe(20000);
    }
  });

  test('the wave, the hop and thinking keep their own moments (they end with their state)', () => {
    expect(kaiRest('wave')).toBeNull();
    expect(kaiRest('hop')).toBeNull();
    expect(kaiRest('think')).toBeNull();
  });
});
