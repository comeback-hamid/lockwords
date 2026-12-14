import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import type { createDb } from '../db/client.js';
import { cards, decks, profiles, wordVoices } from '../db/schema.js';
import type { VoiceStore } from './voices.js';

// The path a card's sound is served at; the routes put the server's address in front.
export const voicePath = (voiceId: string | null) => (voiceId ? `/voices/${voiceId}` : null);

export function createVoiceStore(db: ReturnType<typeof createDb>['db']): VoiceStore {
  const find = async (language: string, text: string) => {
    const [row] = await db.select({ id: wordVoices.id }).from(wordVoices).where(and(eq(wordVoices.language, language), eq(wordVoices.text, text)));
    return row?.id ?? null;
  };
  return {
    async card(cardId) {
      // The language is the one the card's owner learns.
      const [row] = await db
        .select({ word: cards.word, language: profiles.learningLanguage })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .innerJoin(profiles, eq(profiles.userId, decks.userId))
        .where(and(eq(cards.id, cardId), isNull(cards.removedAt), isNull(decks.removedAt), isNull(cards.voiceId)));
      return row ?? null;
    },
    find,
    async save(language, text, data) {
      // Two runs can make the same word at the same time: the first one is kept, the second gets its id.
      const [made] = await db.insert(wordVoices).values({ language, text, data }).onConflictDoNothing().returning({ id: wordVoices.id });
      const id = made?.id ?? (await find(language, text));
      if (!id) throw new Error('the sound was not saved');
      return id;
    },
    async link(cardId, voiceId) {
      await db.update(cards).set({ voiceId }).where(eq(cards.id, cardId));
    },
    async missing(deckId) {
      const rows = await db.select({ id: cards.id }).from(cards).where(and(eq(cards.deckId, deckId), isNull(cards.removedAt), isNull(cards.voiceId))).orderBy(asc(cards.position));
      return rows.map((r) => r.id);
    },
    async read(id) {
      const [row] = await db.select({ data: wordVoices.data }).from(wordVoices).where(eq(wordVoices.id, id));
      return row?.data ?? null;
    },
  };
}

// Decks that have cards with no sound (cards made before sounds, or whose sound failed). Oldest deck first.
// Read by scripts/voice-backfill.ts.
export async function missingVoices(db: ReturnType<typeof createDb>['db']): Promise<{ deckId: string; words: number }[]> {
  return db
    .select({ deckId: decks.id, words: sql<number>`count(*)::int` })
    .from(cards)
    .innerJoin(decks, eq(cards.deckId, decks.id))
    .where(and(isNull(decks.removedAt), isNull(cards.removedAt), isNull(cards.voiceId)))
    .groupBy(decks.id, decks.createdAt)
    .orderBy(asc(decks.createdAt), asc(decks.id));
}

// A language moved to another voice (ElevenLabs for Arabic, 2026-12-07; for every language once its key is set,
// 2026-12-14): forget its kept sounds, so the backfill makes them again with the new voice. `all` = every language.
// The cards lose the link (the app asks for the sound when the speaker is tapped, `POST /v1/voices/word`); the sound
// rows are deleted. A new sound gets a new id, so a phone never plays the old file it kept. Read by
// scripts/voice-backfill.ts --redo <language|all>.
export async function forgetVoices(db: ReturnType<typeof createDb>['db'], language: string, { dryRun = false } = {}): Promise<{ sounds: number; cards: number }> {
  const key = language.trim().toLowerCase();
  return db.transaction(async (tx) => {
    const ids = (await tx.select({ id: wordVoices.id }).from(wordVoices).where(key === 'all' ? undefined : eq(wordVoices.language, key))).map((r) => r.id);
    if (!ids.length) return { sounds: 0, cards: 0 };
    const linked = await tx.select({ id: cards.id }).from(cards).where(inArray(cards.voiceId, ids));
    if (!dryRun) {
      await tx.update(cards).set({ voiceId: null }).where(inArray(cards.voiceId, ids));
      await tx.delete(wordVoices).where(inArray(wordVoices.id, ids));
    }
    return { sounds: ids.length, cards: linked.length };
  });
}

// What making every kept sound again would cost (2026-12-14: the voice became Theo, said slower; read by
// scripts/voices-remake.ts). `used` = the sounds a live card points at: only these are made again, one ElevenLabs call
// each, which counts `characters` (the letters of each word, once per sound). `cards` = the live cards that point at them.
export async function remakeCost(db: ReturnType<typeof createDb>['db']): Promise<{ sounds: number; used: number; characters: number; cards: number }> {
  const [kept] = await db.select({ n: sql<number>`count(*)::int` }).from(wordVoices);
  const [live] = (
    await db.execute(sql`
      with live as (
        select c.voice_id from cards c join decks d on d.id = c.deck_id
        where c.voice_id is not null and c.removed_at is null and d.removed_at is null
      )
      select (select count(distinct voice_id) from live)::int as used,
             (select count(*) from live)::int as cards,
             (select coalesce(sum(char_length(v.text)), 0) from word_voices v where v.id in (select voice_id from live))::int as characters`)
  ).rows as { used: number; cards: number; characters: number }[];
  return { sounds: kept?.n ?? 0, used: live!.used, characters: live!.characters, cards: live!.cards };
}

// How many sounds are kept per language, most first. Read by scripts/voice-backfill.ts --languages.
export async function voicesByLanguage(db: ReturnType<typeof createDb>['db']): Promise<{ language: string; sounds: number }[]> {
  return db
    .select({ language: wordVoices.language, sounds: sql<number>`count(*)::int` })
    .from(wordVoices)
    .groupBy(wordVoices.language)
    .orderBy(sql`count(*) desc`, asc(wordVoices.language));
}
