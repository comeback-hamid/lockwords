// The V3 Kai: the sprout in a terracotta pot (Figma r8NCAP58oDg6gIE0vaaFjl, "Kai · character").
import { act, render, screen } from '@testing-library/react-native';

import spec from '@/kai/character-spec.json';
import { KaiFigure } from '@/kai/v3/kai-figure';
import { kaiAfter, kaiLook } from '@/kai/v3/moods';
import { KAI_BASE, KAI_MOODS } from '@/kai/v3/parts';

const STATES = Object.keys(spec.chat.states);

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

  test('a one-shot state returns after its hold time from the spec; a looping state stays', () => {
    expect(kaiAfter('greeting')).toEqual({ afterMs: spec.chat.states.greeting.holdMs, next: 'idle' });
    expect(kaiAfter('oops')).toEqual({ afterMs: spec.chat.states.oops.holdMs, next: 'thinking' });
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
      await act(async () => jest.advanceTimersByTime(spec.chat.states.greeting.holdMs + 50));
      expect(mood()).toBe('idle');
    } finally {
      jest.useRealTimers();
    }
  });

  test('a new playKey plays the wave again', async () => {
    jest.useFakeTimers();
    try {
      await render(<KaiFigure state="greeting" playKey={0} still={false} width={150} />);
      await act(async () => jest.advanceTimersByTime(spec.chat.states.greeting.holdMs + 50));
      expect(mood()).toBe('idle');
      await screen.rerender(<KaiFigure state="greeting" playKey={1} still={false} width={150} />);
      expect(mood()).toBe('hello');
    } finally {
      jest.useRealTimers();
    }
  });
});
