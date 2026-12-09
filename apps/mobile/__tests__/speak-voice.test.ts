import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';

import { loadVoice, resetVoices, sayWord, VOICES_KEPT } from '@/review/speak';

// V2 (Hamid, 2026-12-02): the phone's own voice is too poor. The server makes a word's sound once (`voiceUrl`);
// the speaker plays that file, and the phone's voice is only the fallback.
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(async () => {}) }));
type FakePlayer = { isLoaded: boolean; playing: boolean; play: jest.Mock; pause: jest.Mock; seekTo: jest.Mock; remove: jest.Mock };
const made: Record<string, FakePlayer> = {};
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn(async () => {}) }));
const create = jest.mocked(createAudioPlayer);
const speak = jest.mocked(Speech.speak);
const url = (word: string) => `https://api.test/voices/${word}`;

beforeEach(() => {
  jest.clearAllMocks();
  resetVoices();
  for (const key of Object.keys(made)) delete made[key];
  create.mockImplementation(((source: string) => {
    const player: FakePlayer = { isLoaded: true, playing: false, play: jest.fn(() => void (player.playing = true)), pause: jest.fn(() => void (player.playing = false)), seekTo: jest.fn(async () => {}), remove: jest.fn() };
    made[source] = player;
    return player;
  }) as never);
});

test('a card with a sound: the file is loaded once when the card shows, and a tap plays it; the phone says nothing', () => {
  loadVoice(url('hola'));
  loadVoice(url('hola'));
  expect(create).toHaveBeenCalledTimes(1);
  expect(create).toHaveBeenCalledWith(url('hola'), { downloadFirst: true }); // the whole file is on the phone before the tap
  sayWord('hola', url('hola'));
  expect(made[url('hola')]!.seekTo).toHaveBeenCalledWith(0);
  expect(made[url('hola')]!.play).toHaveBeenCalledTimes(1);
  expect(speak).not.toHaveBeenCalled();
});

test('the sound is heard with the ring switch on silent, and lowers other sound like the phone voice did', () => {
  loadVoice(url('hola'));
  loadVoice(url('adiós'));
  expect(setAudioModeAsync).toHaveBeenCalledTimes(1);
  expect(setAudioModeAsync).toHaveBeenCalledWith({ playsInSilentMode: true, interruptionMode: 'duckOthers' });
});

test('a second tap starts the sound again from its start; another word stops the one that plays', () => {
  loadVoice(url('hola'));
  loadVoice(url('adiós'));
  sayWord('hola', url('hola'));
  sayWord('hola', url('hola'));
  expect(made[url('hola')]!.seekTo).toHaveBeenCalledTimes(2);
  expect(made[url('hola')]!.play).toHaveBeenCalledTimes(2);
  sayWord('adiós', url('adiós'));
  expect(made[url('hola')]!.pause).toHaveBeenCalledTimes(1);
  expect(made[url('adiós')]!.play).toHaveBeenCalledTimes(1);
});

test('no voiceUrl: the phone says the word, exactly as before', () => {
  sayWord('hola');
  sayWord('hola', null);
  expect(create).not.toHaveBeenCalled();
  expect(speak).toHaveBeenCalledTimes(2);
  expect(speak).toHaveBeenLastCalledWith('hola', expect.objectContaining({ useApplicationAudioSession: false }));
});

test('the file is not loaded (no connection, a server error): the phone says the word', () => {
  loadVoice(url('hola'));
  made[url('hola')]!.isLoaded = false;
  sayWord('hola', url('hola'));
  expect(made[url('hola')]!.play).not.toHaveBeenCalled();
  expect(speak).toHaveBeenCalledWith('hola', expect.anything());
});

test('a tap before the card loaded its file: the phone says the word now, and the file is loaded for the next tap', () => {
  create.mockImplementationOnce(((source: string) => (made[source] = { isLoaded: false, playing: false, play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => {}), remove: jest.fn() })) as never);
  sayWord('hola', url('hola'));
  expect(speak).toHaveBeenCalledTimes(1);
  expect(create).toHaveBeenCalledTimes(1);
  made[url('hola')]!.isLoaded = true;
  sayWord('hola', url('hola'));
  expect(made[url('hola')]!.play).toHaveBeenCalledTimes(1);
  expect(speak).toHaveBeenCalledTimes(1);
});

test('a player that breaks: the phone says the word, and nothing is thrown', () => {
  create.mockImplementationOnce(() => {
    throw new Error('no player');
  });
  expect(() => loadVoice(url('roto'))).not.toThrow();
  sayWord('roto', url('roto'));
  expect(speak).toHaveBeenCalledTimes(1);

  loadVoice(url('hola'));
  made[url('hola')]!.play.mockImplementation(() => {
    throw new Error('cannot play');
  });
  expect(() => sayWord('hola', url('hola'))).not.toThrow();
  expect(speak).toHaveBeenCalledTimes(2);
});

test('only a few sounds stay loaded: the oldest one is let go', () => {
  const words = Array.from({ length: VOICES_KEPT + 1 }, (_, i) => `w${i}`);
  for (const w of words) loadVoice(url(w));
  expect(made[url('w0')]!.remove).toHaveBeenCalledTimes(1);
  expect(made[url('w1')]!.remove).not.toHaveBeenCalled();
  // The one that was let go loads again when its card shows again.
  loadVoice(url('w0'));
  expect(create).toHaveBeenCalledTimes(VOICES_KEPT + 2);
});

test('the phone voice is cut off when a file starts while it speaks', () => {
  sayWord('hola');
  speak.mock.calls[0]![1]!.onStart!();
  loadVoice(url('adiós'));
  sayWord('adiós', url('adiós'));
  expect(Speech.stop).toHaveBeenCalledTimes(1);
  speak.mock.calls[0]![1]!.onStopped!();
});

// Build 12 feedback, item 101: the replay button sometimes did nothing. A file that played to its end can ignore
// `play` until the seek back to the start is done; it is started again then.
test('a file that ignored play while it was seeking is started when the seek is done', async () => {
  loadVoice(url('hola'));
  const player = made[url('hola')]!;
  player.play.mockImplementationOnce(() => {}); // the first play does nothing
  sayWord('hola', url('hola'));
  expect(player.playing).toBe(false);
  await Promise.resolve();
  await Promise.resolve();
  expect(player.play).toHaveBeenCalledTimes(2);
  expect(player.playing).toBe(true);
});
