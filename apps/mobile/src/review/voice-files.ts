import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

// The word sounds kept on the phone (Hamid, 2026-12-15: "A sound that has played once must replay at once", also with no
// connection). Each is about 10 KB, in the cache folder: the phone may clear it when it runs out of room.
// A download goes into a `.part` file and is moved when it is whole: Android's own loader (expo-asset) writes straight
// into the last place, so a connection that broke left half a sound there for good.
const WAIT_MS = 15_000; // a download that hangs is cancelled
const folder = () => new Directory(Paths.cache, 'voices');
// A short name for an address (two FNV-1a hashes, 64 bits together).
function nameOf(url: string) {
  const hash = (seed: number) => {
    let h = seed;
    for (let i = 0; i < url.length; i++) h = Math.imul(h ^ url.charCodeAt(i), 0x01000193);
    return (h >>> 0).toString(16).padStart(8, '0');
  };
  return `${hash(0x811c9dc5)}${hash(0x1234567)}.mp3`;
}

// The sound's place on the phone, or null when it is not there. Never throws.
export function keptVoice(url: string): string | null {
  if (Platform.OS === 'web') return null;
  try {
    const file = new File(folder(), nameOf(url));
    return file.exists ? file.uri : null;
  } catch {
    return null;
  }
}

const running = new Map<string, Promise<string>>(); // one download per sound at a time
export function keepVoice(url: string): Promise<string> {
  const kept = keptVoice(url);
  if (kept) return Promise.resolve(kept);
  const now = running.get(url);
  if (now) return now;
  const work = download(url).finally(() => void running.delete(url));
  running.set(url, work);
  return work;
}
async function download(url: string): Promise<string> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    const dir = folder();
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const part = await File.downloadFileAsync(url, new File(dir, `${nameOf(url)}.part`), { idempotent: true, signal: stop.signal });
    if (!part.size) throw new Error('empty sound');
    const file = new File(dir, nameOf(url));
    if (file.exists) file.delete();
    await part.move(file);
    return new File(dir, nameOf(url)).uri;
  } finally {
    clearTimeout(timer);
  }
}
// A file that does not play is thrown away, so the next try gets a new one.
export function forgetVoice(url: string) {
  try {
    const file = new File(folder(), nameOf(url));
    if (file.exists) file.delete();
  } catch {
    // not there
  }
}

// The sounds of the cards that come next, nearest first, one after another (a weak connection is for the card on screen).
let line: Promise<unknown> = Promise.resolve();
export function keepVoicesAhead(urls: (string | null | undefined)[]) {
  if (Platform.OS === 'web') return;
  for (const url of new Set(urls)) if (url && !keptVoice(url)) line = line.then(() => keepVoice(url)).catch(() => {});
}
