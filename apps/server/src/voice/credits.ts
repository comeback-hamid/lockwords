// The ElevenLabs credits left this month (a credit = about a letter of a word). null = not known: no answer, or a key that
// may not read it. The key is never logged.
export type Credits = { tier: string; used: number; limit: number; left: number };
export async function readCredits(key: string, fetchFn: typeof fetch = fetch): Promise<Credits | null> {
  try {
    const res = await fetchFn('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const s = (await res.json()) as { tier?: string; character_count?: number; character_limit?: number };
    if (typeof s.character_count !== 'number' || typeof s.character_limit !== 'number') return null;
    return { tier: s.tier ?? '?', used: s.character_count, limit: s.character_limit, left: s.character_limit - s.character_count };
  } catch {
    return null;
  }
}

// Old sounds are replaced only while this many credits are left: the rest is for new words, which have no sound at all.
export const KEEP_FOR_NEW_WORDS = 5000;
export const canReplace = (credits: Credits | null) => credits !== null && credits.left > KEEP_FOR_NEW_WORDS;

// A script may start only when the credits cover everything it would make. The text says why not; null = it may.
export function tooMuch(characters: number, credits: Credits | null): string | null {
  if (!credits) return 'The ElevenLabs credits could not be read, so nothing is made.';
  return characters > credits.left ? `It needs about ${characters.toLocaleString('en')} credits and ${credits.left.toLocaleString('en')} are left, so nothing is made.` : null;
}
