import { and, asc, eq, inArray, isNull, ne, notLike, or, sql } from 'drizzle-orm';

import type { createDb } from '../db/client.js';
import { cards, decks, profiles, wordVoices } from '../db/schema.js';
import type { VoiceStore } from './voices.js';

// The path a card's sound is served at; the routes put the server's address in front.
export const voicePath = (voiceId: string | null) => (voiceId ? `/voices/${voiceId}` : null);

// A replaced sound keeps its row under the language "en~old~<id>": no word finds it, its address still works.
const SET_ASIDE = '~old~';

export function createVoiceStore(db: ReturnType<typeof createDb>['db']): VoiceStore {
  const find = async (language: string, text: string, voice?: string) => {
    const [row] = await db.select({ id: wordVoices.id }).from(wordVoices).where(and(eq(wordVoices.language, language), eq(wordVoices.text, text), voice === undefined ? undefined : eq(wordVoices.voice, voice)));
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
    // A sound by another voice than `voice` is replaced: the new one gets its own id (phones keep a file by its address),
    // every card moves to it, and the old row is only set aside, so a phone that holds its address still plays it.
    async save(language, text, data, voice = '') {
      return db.transaction(async (tx) => {
        const [old] = voice
          ? await tx.select({ id: wordVoices.id }).from(wordVoices).where(and(eq(wordVoices.language, language), eq(wordVoices.text, text), ne(wordVoices.voice, voice))).for('update')
          : [];
        if (old) await tx.update(wordVoices).set({ language: `${language}${SET_ASIDE}${old.id}` }).where(eq(wordVoices.id, old.id));
        // Two runs can make the same word at the same time: the first one is kept, the second gets its id.
        const [made] = await tx.insert(wordVoices).values({ language, text, data, voice }).onConflictDoNothing().returning({ id: wordVoices.id });
        const id = made?.id ?? (await tx.select({ id: wordVoices.id }).from(wordVoices).where(and(eq(wordVoices.language, language), eq(wordVoices.text, text))))[0]?.id;
        if (!id) throw new Error('the sound was not saved');
        if (old) await tx.update(cards).set({ voiceId: id }).where(eq(cards.voiceId, old.id));
        return id;
      });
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
    async learning(userId) {
      const [row] = await db.select({ language: profiles.learningLanguage }).from(profiles).where(eq(profiles.userId, userId));
      return row?.language ?? null;
    },
    // Planted words due within a day first, then the unseen words of decks that are open (or ready to open next).
    async outdated(userId, voice, limit) {
      const rows = await db.execute<{ id: string; word: string }>(sql`
        select c.id, c.word from cards c join decks d on d.id = c.deck_id join word_voices v on v.id = c.voice_id
        where d.user_id = ${userId} and v.voice <> ${voice} and not c.known and c.removed_at is null and d.removed_at is null
          and (c.due_at < now() + interval '1 day' or (c.due_at is null and (d.plan_state is null or d.plan_state = 'ready')))
        order by c.due_at nulls last, d.position nulls last, c.position
        limit ${limit}`);
      return rows.rows;
    },
  };
}

// Decks that have cards with no sound (cards made before sounds, or whose sound failed). Oldest deck first. A plan deck
// that is not prepared yet is left out: its sounds are made when it is (2026-12-14: 36,000 words of unopened decks were
// queued by a remake).
// Read by scripts/voice-backfill.ts.
export async function missingVoices(db: ReturnType<typeof createDb>['db']): Promise<{ deckId: string; words: number }[]> {
  return db
    .select({ deckId: decks.id, words: sql<number>`count(*)::int` })
    .from(cards)
    .innerJoin(decks, eq(cards.deckId, decks.id))
    .where(and(isNull(decks.removedAt), isNull(cards.removedAt), isNull(cards.voiceId), or(isNull(decks.planState), eq(decks.planState, 'ready'))))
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

// What a script's queue would make: the different words of live cards in prepared decks that have no sound, or whose sound
// is in `redo` (a language, or `all`) and would be forgotten first. `characters` = the ElevenLabs credits, at most.
// A deck nobody opened is not in it, and nothing else may be left out: the missing part was 20,000 sounds (2026-12-14).
export async function makeCost(db: ReturnType<typeof createDb>['db'], redo?: string): Promise<{ sounds: number; characters: number }> {
  const key = redo?.trim().toLowerCase() ?? null;
  const rows = await db.execute<{ sounds: number; characters: number }>(sql`
    select count(*)::int as sounds, coalesce(sum(char_length(word)), 0)::int as characters from (
      select distinct lower(trim(p.learning_language)) as language, trim(c.word) as word
      from cards c join decks d on d.id = c.deck_id join profiles p on p.user_id = d.user_id left join word_voices v on v.id = c.voice_id
      where c.removed_at is null and d.removed_at is null and (d.plan_state is null or d.plan_state = 'ready')
        and (c.voice_id is null or ${key}::text = 'all' or v.language = ${key}::text)
    ) w`);
  return rows.rows[0]!;
}

// How many sounds are kept per language, most first. Read by scripts/voice-backfill.ts --languages.
export async function voicesByLanguage(db: ReturnType<typeof createDb>['db']): Promise<{ language: string; sounds: number }[]> {
  return db
    .select({ language: wordVoices.language, sounds: sql<number>`count(*)::int` })
    .from(wordVoices)
    .where(notLike(wordVoices.language, `%${SET_ASIDE}%`))
    .groupBy(wordVoices.language)
    .orderBy(sql`count(*) desc`, asc(wordVoices.language));
}
