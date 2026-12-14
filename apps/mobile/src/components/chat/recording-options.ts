import { RecordingPresets, type RecordingOptions } from 'expo-audio';

// How the mic in the chat box records. Expo's LOW_QUALITY preset is small and good enough for speech, but on Android
// it records a `.3gp` file with the AMR-NB encoder, and OpenAI's transcription API does not take that file: every
// Android recording failed with "I could not write that down" (testers on Samsung phones, 2026-12-14). So Android
// records an `.m4a` file (MPEG-4 with AAC), the same file type the iPhone sends. iOS and the web keep the preset.
// One channel is enough for a voice; metering gives the wave.
export const VOICE_RECORDING: RecordingOptions = {
  ...RecordingPresets.LOW_QUALITY,
  numberOfChannels: 1,
  isMeteringEnabled: true,
  android: { extension: '.m4a', outputFormat: 'mpeg4', audioEncoder: 'aac' },
};
