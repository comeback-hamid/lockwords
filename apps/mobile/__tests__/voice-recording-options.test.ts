import { VOICE_RECORDING } from '@/components/chat/recording-options';
import { audioFormat } from '@/components/chat/voice';

jest.mock('@/auth/boot', () => ({ api: { transcribe: jest.fn() } }));
// The real preset values of expo-audio 58 (RecordingConstants.ts), so the test sees what the phone gets.
jest.mock('expo-audio', () => ({
  RecordingPresets: {
    LOW_QUALITY: {
      extension: '.m4a',
      sampleRate: 44100,
      numberOfChannels: 2,
      bitRate: 64000,
      android: { extension: '.3gp', outputFormat: '3gp', audioEncoder: 'amr_nb' },
      ios: { audioQuality: 0, outputFormat: 'aac ', linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
      web: { mimeType: 'audio/webm', bitsPerSecond: 128000 },
    },
  },
}));

// Testers on Android (2026-12-14): every recording came back "I could not write that down". The preset recorded a
// .3gp file with AMR-NB, which OpenAI's transcription does not take.
test('Android records an .m4a file (MPEG-4, AAC), never 3gp or AMR', () => {
  expect(VOICE_RECORDING.android).toEqual({ extension: '.m4a', outputFormat: 'mpeg4', audioEncoder: 'aac' });
  expect(VOICE_RECORDING.extension).toBe('.m4a');
});

test('iOS and the web keep the preset; one channel and metering for the wave', () => {
  expect(VOICE_RECORDING.ios).toEqual({ audioQuality: 0, outputFormat: 'aac ', linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false });
  expect(VOICE_RECORDING.web).toEqual({ mimeType: 'audio/webm', bitsPerSecond: 128000 });
  expect(VOICE_RECORDING.numberOfChannels).toBe(1);
  expect(VOICE_RECORDING.isMeteringEnabled).toBe(true);
  expect(VOICE_RECORDING.bitRate).toBe(64000);
});

test('the format sent to the server for an Android recording is m4a', () => {
  const uri = `file:///data/user/0/com.dailydoses.lockwords/cache/Audio/recording-1${VOICE_RECORDING.android?.extension}`;
  expect(audioFormat(uri)).toBe('m4a');
});
