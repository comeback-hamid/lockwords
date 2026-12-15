import { act, renderHook } from '@testing-library/react-native';
import { createAudioPlayer } from 'expo-audio';

import { ASK_WAIT_MS, loadVoice, resetVoices, sayWord, setVoiceAsker, useSoundState } from '@/review/speak';

// Hamid's phone, 2026-12-15: the round play button of "Listen and write" still showed its spinner after the answer.
// Whatever happens to the network or to the file, the spinner ends, and the next tap tries again.
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn(async () => {}) }));
const create = jest.mocked(createAudioPlayer);
const url = 'https://api.test/voices/name';
const player = () => {
  const p = { isLoaded: true, playing: false, play: jest.fn(() => void (p.playing = true)), pause: jest.fn(), seekTo: jest.fn(async () => {}), remove: jest.fn() };
  return p;
};
const asker = jest.fn<Promise<string>, [string, string | undefined]>();

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  resetVoices();
  setVoiceAsker(asker);
});
afterEach(() => jest.useRealTimers());
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

test('a server that never answers: "no sound" after a while, and the next tap asks again and plays', async () => {
  asker.mockImplementationOnce(() => new Promise(() => {}));
  const { result } = await renderHook(() => useSoundState('name'));
  await act(async () => sayWord('name'));
  expect(result.current).toBe('loading');
  await pass(ASK_WAIT_MS);
  expect(result.current).toBe('none');

  const good = player();
  create.mockReturnValue(good as never);
  asker.mockResolvedValueOnce(url);
  await act(async () => sayWord('name'));
  await pass(0);
  expect(asker).toHaveBeenCalledTimes(2);
  expect(good.play).toHaveBeenCalledTimes(1);
  expect(result.current).toBe('ready');
});

test('the card asked when it showed and that ask hangs: a tap still ends', async () => {
  asker.mockImplementation(() => new Promise(() => {}));
  loadVoice(null, 'name');
  const { result } = await renderHook(() => useSoundState('name'));
  await act(async () => sayWord('name'));
  await pass(ASK_WAIT_MS);
  expect(result.current).toBe('none');
});

test('an answer that comes after the wait is kept: the speaker is normal again, says nothing by itself, and the next tap plays', async () => {
  let answer!: (u: string) => void;
  asker.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  const late = player();
  create.mockReturnValue(late as never);
  const { result } = await renderHook(() => useSoundState('name'));
  await act(async () => sayWord('name'));
  await pass(ASK_WAIT_MS);
  await act(async () => answer(url));
  await pass(0);
  expect(result.current).toBe('ready');
  expect(late.play).not.toHaveBeenCalled();
  await act(async () => sayWord('name'));
  expect(late.play).toHaveBeenCalledTimes(1);
  expect(asker).toHaveBeenCalledTimes(1);
});

// A released player throws when it is read. It was let go while the word still waited for it (more words came by).
test('a player that is let go while the word waits: the spinner ends', async () => {
  let gone = false;
  const released = player();
  Object.defineProperty(released, 'isLoaded', { 
    get: () => {
      if (gone) throw new Error('released');
      return false;
    },
  });
  create.mockReturnValue(released as never);
  const { result } = await renderHook(() => useSoundState('name'));
  await act(async () => sayWord('name', url));
  expect(result.current).toBe('loading');
  gone = true;
  await pass(200);
  expect(result.current).toBe('none');
  const good = player();
  create.mockReturnValue(good as never);
  await act(async () => sayWord('name', url));
  expect(good.play).toHaveBeenCalledTimes(1);
  expect(result.current).toBe('ready');
});
