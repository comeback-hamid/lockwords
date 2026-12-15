import { spawn } from 'node:child_process';

import { MAX_SOUND_BYTES, type SpeechMaker } from './speech.js';

// Hamid, 2026-12-14, after listening to samples: every word is said slow, clear and articulated, in every language.
// He heard 0.65, 0.7 and 0.75 and picked 0.75 ("25% slower"). It is used for every sound the server makes.
// No voice model says one word slowly enough by itself (eleven_v4 ignores `voice_settings.speed`; eleven_multilingual_v2
// honors it but has no Persian), so every made sound is stretched: 0.75 of its speed, the same pitch (ffmpeg `atempo`).
// WORD_SOUND_TEMPO changes it (1 = as made).
export const WORD_SOUND_TEMPO = 0.75;
const STRETCH_TIMEOUT_MS = 15_000;

export type Stretch = (mp3: Buffer, tempo: number) => Promise<Buffer>;

// ffmpeg reads the MP3 on stdin and writes the slower MP3 on stdout. A missing ffmpeg rejects with code ENOENT.
export const ffmpegStretch =
  (bin = 'ffmpeg'): Stretch =>
  (mp3, tempo) =>
    new Promise((resolve, reject) => {
      const p = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-filter:a', `atempo=${tempo}`, '-c:a', 'libmp3lame', '-b:a', '64k', '-f', 'mp3', 'pipe:1'], { stdio: ['pipe', 'pipe', 'pipe'] });
      const out: Buffer[] = [];
      let err = '';
      const timer = setTimeout(() => p.kill('SIGKILL'), STRETCH_TIMEOUT_MS);
      p.on('error', (e) => (clearTimeout(timer), reject(e)));
      p.stdout.on('data', (d: Buffer) => out.push(d));
      p.stderr.on('data', (d: Buffer) => (err += String(d)));
      p.stdin.on('error', () => {}); // ffmpeg gone early: 'close' or 'error' says why
      p.on('close', (code) => {
        clearTimeout(timer);
        const sound = Buffer.concat(out);
        if (code === 0 && sound.length) resolve(sound);
        else reject(new Error(`ffmpeg ended with ${code}: ${err.trim().slice(0, 200)}`));
      });
      p.stdin.end(mp3);
    });

// Every sound the voice makes, slowed down. Never loses a sound: if ffmpeg is missing (a Mac without it) the server
// says so once and keeps sounds at normal speed; any other stretch failure keeps that one sound at normal speed.
export function slowSpeech(speech: SpeechMaker, { tempo = WORD_SOUND_TEMPO, stretch = ffmpegStretch(), log = (l: string) => console.error(l) }: { tempo?: number; stretch?: Stretch; log?: (line: string) => void } = {}): SpeechMaker {
  if (tempo === 1) return speech;
  let noFfmpeg = false;
  return {
    async say(text, language) {
      const sound = await speech.say(text, language);
      if (noFfmpeg) return sound;
      try {
        const slow = await stretch(sound, tempo);
        return slow.length <= MAX_SOUND_BYTES ? slow : sound;
      } catch (e) {
        if ((e as { code?: string }).code === 'ENOENT') {
          noFfmpeg = true;
          log('word_sound tempo: ffmpeg not found, word sounds stay at normal speed');
        } else log(`word_sound tempo failed, kept at normal speed: ${e instanceof Error ? e.message : 'unknown'}`);
        return sound;
      }
    },
  };
}
