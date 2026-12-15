import { act, renderHook } from '@testing-library/react-native';
import { createAudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

import { loadVoice, resetVoices, sayWord, useSoundState, VOICES_KEPT } from '@/review/speak';
import { keepVoicesAhead } from '@/review/voice-files';

// Hamid, 2026-12-15: "The sound loaded and played the first time. The second time it took 10 to 15 seconds." On Android a
// sound that played to its end says `isLoaded: false`, so the app waited 10 s for a sound it had.
type Player = { isLoaded: boolean; playing: boolean; play: jest.Mock; pause: jest.Mock; seekTo: jest.Mock; remove: jest.Mock; replace: jest.Mock };
const players: Player[] = [];
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn(async () => {}) }));
const mockDisk = new Map<string, number>();
const mockDownload = jest.fn();
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(dir: { uri: string }, name: string) { this.uri = `${dir.uri}/${name}`; }
    get exists() { return mockDisk.has(this.uri); }
    get size() { return mockDisk.get(this.uri) ?? 0; }
    delete() { mockDisk.delete(this.uri); }
    async move(to: File) { mockDisk.set(to.uri, this.size); mockDisk.delete(this.uri); this.uri = to.uri; }
    static downloadFileAsync = (url: string, to: File, o: unknown) => mockDownload(url, to, o);
  }
  class Directory { uri: string; exists = true; constructor(root: string, name: string) { this.uri = `${root}/${name}`; } create() {} }
  return { File, Directory, Paths: { cache: 'file://cache' } };
});
const url = (w: string) => `https://api.test/voices/${w}`;
const os = Platform.OS;
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
beforeEach(() => {
  jest.clearAllMocks();
  mockDisk.clear();
  players.length = 0;
  resetVoices();
  Platform.OS = 'android';
  jest.mocked(createAudioPlayer).mockImplementation(((source: unknown) => {
    const p: Player = { isLoaded: !!source, playing: false, play: jest.fn(() => void (p.playing = true)), pause: jest.fn(), seekTo: jest.fn(async () => {}), remove: jest.fn(), replace: jest.fn(() => void (p.isLoaded = true)) };
    players.push(p);
    return p;
  }) as never);
  mockDownload.mockImplementation(async (_url: string, to: { uri: string }) => (mockDisk.set(to.uri, 10_000), to));
});
afterEach(() => {
  Platform.OS = os;
  jest.useRealTimers();
});

test('a sound that played to its end plays again at once', async () => {
  loadVoice(url('hola'));
  await flush();
  sayWord('hola', url('hola'));
  await flush();
  const [player] = players;
  player!.isLoaded = false; // Android: STATE_ENDED
  player!.playing = false;
  const { result } = await renderHook(() => useSoundState('hola'));
  await act(async () => sayWord('hola', url('hola')));
  expect(result.current).toBe('ready');
  expect(player!.seekTo).toHaveBeenLastCalledWith(0);
  expect(player!.play).toHaveBeenCalledTimes(2);
  expect(players).toHaveLength(1);
});

test('a sound let go from memory is played from the phone, with no connection', async () => {
  loadVoice(url('hola'));
  await flush();
  for (let i = 0; i < VOICES_KEPT; i++) loadVoice(url(`w${i}`));
  await flush();
  expect(players[0]!.remove).toHaveBeenCalled();
  mockDownload.mockClear();
  mockDownload.mockRejectedValue(new Error('offline'));
  sayWord('hola', url('hola'));
  expect(createAudioPlayer).toHaveBeenLastCalledWith(expect.stringMatching(/^file:\/\/cache\/voices\/[0-9a-f]{16}\.mp3$/));
  expect(players.at(-1)!.play).toHaveBeenCalled();
  expect(mockDownload).not.toHaveBeenCalled();
});

test('a broken download leaves no half sound, and the next tap gets it', async () => {
  mockDownload.mockImplementationOnce(async (_u: string, to: { uri: string }) => {
    mockDisk.set(to.uri, 300); // half the file is written, then the connection breaks
    throw new Error('connection lost');
  });
  loadVoice(url('hola'));
  await flush();
  expect([...mockDisk.keys()].filter((k) => k.endsWith('.mp3'))).toEqual([]);
  jest.useFakeTimers();
  sayWord('hola', url('hola'));
  await act(async () => void (await jest.advanceTimersByTimeAsync(300)));
  expect(players.at(-1)!.play).toHaveBeenCalled();
});

test('a tap while the download fails: the spinner ends at once, not after 10 seconds', async () => {
  jest.useFakeTimers();
  mockDownload.mockRejectedValue(new Error('offline'));
  const { result } = await renderHook(() => useSoundState('hola'));
  await act(async () => sayWord('hola', url('hola')));
  await act(async () => void (await jest.advanceTimersByTimeAsync(300)));
  expect(result.current).toBe('none');
});

test('a file that never plays is thrown away', async () => {
  jest.useFakeTimers();
  loadVoice(url('hola'));
  await act(async () => void (await jest.advanceTimersByTimeAsync(0)));
  resetVoices();
  jest.mocked(createAudioPlayer).mockImplementation((() => ({ isLoaded: false, play: jest.fn(), pause: jest.fn(), remove: jest.fn() })) as never);
  expect(mockDisk.size).toBe(1);
  await act(async () => sayWord('hola', url('hola')));
  await act(async () => void (await jest.advanceTimersByTimeAsync(11_000)));
  expect(mockDisk.size).toBe(0);
});

test('the sounds of the next cards are kept ahead, one after another, each once', async () => {
  let free!: () => void;
  mockDownload.mockImplementationOnce((_u: string, to: { uri: string }) => new Promise((ok) => (free = () => (mockDisk.set(to.uri, 9), ok(to)))));
  keepVoicesAhead([url('a'), null, url('b'), url('a'), undefined]);
  await flush();
  expect(mockDownload).toHaveBeenCalledTimes(1);
  free();
  await flush();
  expect(mockDownload.mock.calls.map((c) => c[0])).toEqual([url('a'), url('b')]);
  keepVoicesAhead([url('a'), url('b')]);
  await flush();
  expect(mockDownload).toHaveBeenCalledTimes(2);
});
