import { act, renderHook } from '@testing-library/react-native';
import { createAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import { setTypingForTests, useKaiTyping } from '@/components/chat/use-kai-typing';
import { resetFeel } from '@/feel/setting';
import { resetSounds } from '@/feel/sounds';

// Round 5 (R13): every chat that types Kai's lines (onboarding, Use it, Kai's message after a round) gives each Kai
// bubble a tap and a pop when it shows (a light tap since build 23, Hamid 2026-12-13; it was soft). The learner's own bubbles and cards make none.
// The hook is loaded by jest.setup, so this checks the real src/feel through its native stand-ins.
type M = { from: 'kai' | 'user'; text: string };
const typed = (m: M) => (m.from === 'kai' ? m.text : null);
// Small steps, so each shown line lets the next one start its timer (as in kai-typing.test.tsx).
const pass = async (ms: number) => {
  for (let left = ms; left >= 0; left -= 50) await act(async () => void jest.advanceTimersByTime(Math.min(50, left)));
};
const softTaps = () => jest.mocked(Haptics.impactAsync).mock.calls.filter(([style]) => style === Haptics.ImpactFeedbackStyle.Light).length; // build 23: light (was Soft)
const plays = () => jest.mocked(createAudioPlayer).mock.results.reduce((n, r) => n + ((r.value as { play: jest.Mock }).play.mock.calls.length ?? 0), 0);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  resetFeel();
  resetSounds();
  jest.mocked(createAudioPlayer).mockImplementation(() => ({ isLoaded: true, play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => {}), remove: jest.fn() }) as never);
  setTypingForTests(true);
});
afterEach(() => {
  setTypingForTests(false);
  jest.useRealTimers();
});

test('each Kai bubble comes with a light tap and a pop, when it shows', async () => {
  const { result } = await renderHook(() => useKaiTyping<M>(typed));
  await act(async () => result.current.say({ from: 'kai', text: 'Hi!' }, { from: 'kai', text: 'How are you?' }));
  expect(softTaps()).toBe(0); // Kai is still typing
  await pass(1000);
  expect(softTaps()).toBe(1);
  await pass(1000);
  expect(softTaps()).toBe(2);
  expect(plays()).toBe(2);
});

test('the learner’s own bubble makes no sound', async () => {
  const { result } = await renderHook(() => useKaiTyping<M>(typed));
  await act(async () => result.current.say({ from: 'user', text: 'Hello' }));
  await pass(1000);
  expect(result.current.messages).toHaveLength(1);
  expect(softTaps()).toBe(0);
  expect(plays()).toBe(0);
});
