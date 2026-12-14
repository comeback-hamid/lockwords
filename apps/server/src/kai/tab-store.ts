import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, sql } from 'drizzle-orm';

import type { createDb } from '../db/client.js';
import { plantedSql } from '../db/growth.js';
import { cards, decks, kaiEvents, kaiMessages, kaiNotes, kaiOpeners, profiles, reviewEvents } from '../db/schema.js';
import { readTeach } from '../db/kai-memory.js';
import { randomDeckLabel, studiedDeck, type AddWordResult } from '../decks/random-words.js';
import type { TeachState } from './teach.js';
import type { KaiWord } from './abilities/words.js';
import type { Choice } from './abilities/plan.js';

// The Kai tab's database part (docs/v2/round-5.md A, docs/v2/contract.md 13): the daily opener, its words, the counting.

type Db = ReturnType<typeof createDb>['db'];
const DAY_MS = 24 * 60 * 60 * 1000;
const OLD_AGE = 999; // a word planted before planted days were kept: old enough for anything
// teach_word, teach_deck (build 12, 94): a teaching moment in place of the day's kind (src/kai/teach.ts).
export const ALL_OPENER_KINDS = ['fun_fact', 'quiz', 'praise', 'sentence', 'new_word', 'about_day', 'which_right', 'culture', 'fill_gap', 'yesterday', 'streak', 'teach_word', 'teach_deck', 'note'] as const; // note: Kai chat step 1 (src/kai/note.ts)
export type OpenerKind = (typeof ALL_OPENER_KINDS)[number];
export type NoteExtras = NonNullable<typeof kaiOpeners.$inferSelect['note']>;
export type NoteCheck = NonNullable<typeof kaiOpeners.$inferSelect['check']>;
// read: the Kai tab was opened while it was there, or it was answered. noteKind, asks, extras: a word note only.
export type OpenerRow = { id: string; day: string; kind: OpenerKind; cardId: string | null; word: string | null; answer: string | null; messageIds: string[]; answered: boolean; read: boolean; noteKind: string | null; asks: boolean; extras: NoteExtras | null; replaced: string[]; turns: number | null }; // turns: the learner's turns after it (part B, src/kai/stop.ts); null = not counted
export type TabWord = { cardId: string; word: string; translation: string; example: string; exampleTranslation: string; hard: boolean; due: boolean; reviewedToday: boolean; age: number }; // age: days since it was planted
// One line of an opener to save. The last line carries the buttons, the word card and the sentence ask.
export type OpenerToSave = {
  day: string;
  kind: OpenerKind;
  word: TabWord | null;
  answer: string | null;
  lines: { text: string; translation: string }[];
  choices: Choice[];
  card: boolean; // the word card goes on the last line
  sentence: boolean; // the last line asks for a sentence with the word
  // Kai chat step 1 (the daily note). keepRead: a message the learner read stays in the chat; only one never read
  // (and never answered) is replaced. Left out = the rule from before: an unanswered one is replaced.
  keepRead?: boolean;
  learned?: number; // the learned-word count now
  note?: { kind: string; asks: boolean; check: NoteCheck; secondWord: string | null; extras: NoteExtras };
};
export const READ_WINDOW_MS = 60_000; // the tab was opened this long before the message was saved: it is saved as read
export type NewestLine = { id: string; from: 'kai' | 'user'; options: string[]; choices?: Choice[] | null; openerId: string | null; sentenceCardId: string | null; quizCardId: string | null; createdAt: Date; source?: string | null }; // source: 'card' | 'notice' | 'onboarding' = not a line of the Kai chat itself
// What an opener may be about (the Kai chat review, 2026-12-07: openers were the same every day, personal 1.9 of 5).
export type AboutLearner = { occupation: string | null; notes: string[]; lastTalk: { from: 'kai' | 'user'; text: string }[] };
export type EventName = 'tab_opened' | 'opener_shown' | 'opener_answered' | 'word_added' | 'deck_made' | 'taught' | 'note_read' | 'note_checked' | 'option_tapped' | 'sentence_judged' | 'chat_closed'; // taught: a teaching moment (details.what)

export type KaiTabStore = ReturnType<typeof createKaiTabStore>;

export function createKaiTabStore(db: Db) {
  const toRow = (r: typeof kaiOpeners.$inferSelect): OpenerRow => ({ id: r.id, day: r.day, kind: r.kind as OpenerKind, cardId: r.cardId, word: r.word, answer: r.answer, messageIds: r.messageIds, answered: r.answeredAt !== null, read: r.readAt !== null || r.answeredAt !== null, noteKind: r.noteKind, asks: r.asks, extras: r.note ?? null, replaced: r.replaced, turns: r.turns });
  // The learner's word as a word card says it: "in My words", with the deck that has it.
  async function ownedIn(q: Pick<Db, 'select'>, userId: string, word: string): Promise<AddWordResult | null> {
    const [have] = await q
      .select({ deckId: decks.id, deckTitle: decks.title, kind: decks.kind })
      .from(cards)
      .innerJoin(decks, eq(cards.deckId, decks.id))
      .where(and(eq(decks.userId, userId), isNull(decks.removedAt), isNull(cards.removedAt), studiedDeck, sql`lower(${cards.word}) = lower(${word})`))
      .limit(1);
    if (!have) return null;
    const [count] = await q.select({ n: sql<number>`count(*)::int` }).from(cards).where(and(eq(cards.deckId, have.deckId), isNull(cards.removedAt)));
    return { deckId: have.deckId, deckTitle: have.deckTitle, deckLabel: have.kind === 'random' ? await randomDeckLabel(q, userId, have.deckId) : have.deckTitle, count: count?.n ?? 0, already: true };
  }
  // Cards the learner has met: in a deck of theirs, not removed, not "Too easy", planted (a seed counts).
  const learned = (userId: string) => and(eq(decks.userId, userId), isNull(decks.removedAt), isNull(cards.removedAt), eq(cards.known, false), plantedSql);

  return {
    async opener(userId: string, day: string): Promise<OpenerRow | null> {
      const [r] = await db.select().from(kaiOpeners).where(and(eq(kaiOpeners.userId, userId), eq(kaiOpeners.day, day)));
      return r ? toRow(r) : null;
    },
    async openerById(userId: string, id: string): Promise<OpenerRow | null> {
      const [r] = await db.select().from(kaiOpeners).where(and(eq(kaiOpeners.userId, userId), eq(kaiOpeners.id, id)));
      return r ? toRow(r) : null;
    },
    // The newest opener before this day: the kinds take turns after it. A teaching moment (build 12) is not one of the
    // kinds that take turns, so with `kinds` it is passed over and the turn goes on where it was.
    async lastBefore(userId: string, day: string, kinds?: readonly OpenerKind[]): Promise<OpenerRow | null> {
      const [r] = await db.select().from(kaiOpeners).where(and(eq(kaiOpeners.userId, userId), sql`${kaiOpeners.day} < ${day}`, kinds ? inArray(kaiOpeners.kind, [...kinds]) : undefined)).orderBy(desc(kaiOpeners.day)).limit(1);
      return r ? toRow(r) : null;
    },
    // Kai chat step 1: the learner's daily messages before this day, newest first (src/kai/note.ts `PastMessage`).
    async past(userId: string, day: string, limit = 400) {
      const rows = await db.select().from(kaiOpeners).where(and(eq(kaiOpeners.userId, userId), sql`${kaiOpeners.day} < ${day}`)).orderBy(desc(kaiOpeners.day)).limit(limit);
      return rows.map((r) => ({ day: r.day, kind: r.kind, noteKind: r.noteKind, cardId: r.cardId, word: r.word, asks: r.asks, read: r.readAt !== null || r.answeredAt !== null, learned: r.learned }));
    },
    // Did the learner write or tap in the chat in this time?
    async typed(userId: string, from: Date, to: Date): Promise<boolean> {
      const [r] = await db.select({ id: kaiMessages.id }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.role, 'user'), gte(kaiMessages.createdAt, from), sql`${kaiMessages.createdAt} < ${to}`)).limit(1);
      return r !== undefined;
    },
    // The Kai tab was opened: this day's message is read (once). Null = there is none, or it was read already.
    async markRead(userId: string, day: string, now: Date): Promise<{ kind: OpenerKind; noteKind: string | null } | null> {
      const [r] = await db.update(kaiOpeners).set({ readAt: now }).where(and(eq(kaiOpeners.userId, userId), eq(kaiOpeners.day, day), isNull(kaiOpeners.readAt))).returning({ kind: kaiOpeners.kind, noteKind: kaiOpeners.noteKind });
      return r ? { kind: r.kind as OpenerKind, noteKind: r.noteKind } : null;
    },
    // Build 12 (94): what the teaching rules need: did the learner ever add a word or make a deck, and what was taught when.
    teaching: (userId: string): Promise<TeachState> => readTeach(db, userId),
    // The words an opener can be about, best first: Hard words, then words due today, then words of today's round, then the rest.
    async words(userId: string, dayEnd: Date, day: string): Promise<TabWord[]> {
      const rows = await db
        .select({ cardId: cards.id, word: cards.word, translation: cards.translation, example: cards.example, exampleTranslation: cards.exampleTranslation, hard: cards.hard, dueAt: cards.dueAt, stage: cards.stage, plantedAt: cards.plantedAt })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(learned(userId), ne(cards.translation, '')))
        .orderBy(desc(cards.lastReviewedAt), asc(cards.position))
        .limit(200);
      const todays = new Set(
        (await db.select({ cardId: reviewEvents.cardId }).from(reviewEvents).where(and(eq(reviewEvents.userId, userId), eq(reviewEvents.reviewDay, day), isNull(reviewEvents.undoneAt)))).map((r) => r.cardId),
      );
      const words = rows.map((r) => ({ cardId: r.cardId, word: r.word, translation: r.translation, example: r.example, exampleTranslation: r.exampleTranslation, hard: r.hard, due: r.dueAt !== null && r.dueAt <= dayEnd, reviewedToday: todays.has(r.cardId), age: r.plantedAt ? Math.max(0, Math.floor((dayEnd.getTime() - r.plantedAt.getTime()) / DAY_MS)) : OLD_AGE }));
      const rank = (w: TabWord) => (w.hard ? 0 : w.due ? 1 : w.reviewedToday ? 2 : 3);
      return words.map((w, i) => ({ w, i })).sort((a, b) => rank(a.w) - rank(b.w) || a.i - b.i).map((x) => x.w);
    },
    // Praise numbers: words learned, and the first review (for the weeks).
    async progress(userId: string): Promise<{ learned: number; since: Date | null }> {
      const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(cards).innerJoin(decks, eq(cards.deckId, decks.id)).where(learned(userId));
      const [first] = await db.select({ at: sql<Date | null>`min(${reviewEvents.createdAt})` }).from(reviewEvents).where(and(eq(reviewEvents.userId, userId), isNull(reviewEvents.undoneAt)));
      return { learned: n?.n ?? 0, since: first?.at ? new Date(first.at) : null };
    },
    owned: (userId: string, word: string) => ownedIn(db, userId, word),
    // The job, Kai's 3 newest notes, and the last 6 lines of the chat before `before` (the start of today).
    async about(userId: string, before: Date): Promise<AboutLearner> {
      const [[p], notes, talk] = await Promise.all([
        db.select({ occupation: profiles.occupation }).from(profiles).where(eq(profiles.userId, userId)),
        db.select({ text: kaiNotes.text }).from(kaiNotes).where(eq(kaiNotes.userId, userId)).orderBy(desc(kaiNotes.createdAt), desc(kaiNotes.id)).limit(3),
        db.select({ role: kaiMessages.role, text: kaiMessages.text }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), sql`${kaiMessages.createdAt} < ${before}`)).orderBy(desc(kaiMessages.createdAt), desc(kaiMessages.seq)).limit(6),
      ]);
      return { occupation: p?.occupation?.trim() || null, notes: notes.map((n) => n.text).reverse(), lastTalk: talk.reverse().map((m) => ({ from: m.role === 'user' ? 'user' : 'kai', text: m.text })) };
    },
    async name(userId: string): Promise<string | null> {
      const [r] = await db.select({ name: profiles.name }).from(profiles).where(eq(profiles.userId, userId));
      return r?.name ?? null;
    },
    // The learner's live card with this word (capital letters ignored); null = none.
    async cardOf(userId: string, word: string): Promise<{ cardId: string; word: string } | null> {
      const [r] = await db
        .select({ cardId: cards.id, word: cards.word })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(eq(decks.userId, userId), isNull(decks.removedAt), isNull(cards.removedAt), eq(cards.known, false), sql`lower(${cards.word}) = lower(${word.replaceAll('**', '').trim()})`))
        .limit(1);
      return r ?? null;
    },
    // Today's opener, saved once. An unanswered opener of an earlier day loses its lines (`removed`). Another request
    // that saved today's first wins: its opener comes back and nothing is saved.
    async save(userId: string, o: OpenerToSave, now: Date): Promise<{ opener: OpenerRow; removed: string[]; made: boolean; read: boolean }> {
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        const [have] = await tx.select().from(kaiOpeners).where(and(eq(kaiOpeners.userId, userId), eq(kaiOpeners.day, o.day)));
        if (have) return { opener: toRow(have), removed: [], made: false, read: false };
        const stale = await tx.select({ id: kaiOpeners.id, ids: kaiOpeners.messageIds }).from(kaiOpeners).where(and(eq(kaiOpeners.userId, userId), isNull(kaiOpeners.answeredAt), o.keepRead ? isNull(kaiOpeners.readAt) : undefined, sql`cardinality(${kaiOpeners.messageIds}) > 0`));
        const removed = stale.flatMap((s) => s.ids);
        if (removed.length) {
          const gone = await tx.delete(kaiMessages).where(and(eq(kaiMessages.userId, userId), inArray(kaiMessages.id, removed))).returning({ id: kaiMessages.id });
          await tx.update(kaiOpeners).set({ messageIds: [] }).where(inArray(kaiOpeners.id, stale.map((s) => s.id)));
          removed.splice(0, removed.length, ...gone.map((g) => g.id));
        }
        // The learner is looking at the tab while the message is made: it is saved as read.
        const [open] = o.keepRead ? await tx.select({ id: kaiEvents.id }).from(kaiEvents).where(and(eq(kaiEvents.userId, userId), eq(kaiEvents.name, 'tab_opened'), gte(kaiEvents.createdAt, new Date(now.getTime() - READ_WINDOW_MS)))).limit(1) : [];
        const read = open !== undefined;
        const n = o.note;
        const [row] = await tx
          .insert(kaiOpeners)
          .values({ userId, day: o.day, kind: o.kind, cardId: o.word?.cardId ?? null, word: o.word?.word ?? null, answer: o.answer, createdAt: now, learned: o.learned ?? null, readAt: read ? now : null, ...(n ? { noteKind: n.kind, asks: n.asks, check: n.check, secondWord: n.secondWord, note: n.extras } : {}) })
          .returning();
        const result = o.card && o.word ? await ownedIn(tx, userId, o.word.word) : null;
        const card: (KaiWord & { result?: AddWordResult }) | null =
          o.card && o.word ? { word: o.word.word, translation: o.word.translation, example: o.word.example, exampleTranslation: o.word.exampleTranslation, ...(result ? { result } : {}) } : null;
        const values = o.lines.map((l, i) => {
          const last = i === o.lines.length - 1;
          return {
            userId,
            role: 'kai',
            text: l.text,
            translation: l.translation,
            options: last ? o.choices.map((c) => c.text) : [],
            choices: last && o.choices.length ? o.choices : null,
            word: last ? card : null,
            position: i,
            opening: false,
            createdAt: now,
            openerId: last ? row!.id : null,
            sentenceCardId: last && o.sentence && o.word ? o.word.cardId : null,
          };
        });
        const saved = (await tx.insert(kaiMessages).values(values).returning({ id: kaiMessages.id, seq: kaiMessages.seq })).sort((a, b) => a.seq - b.seq);
        const [done] = await tx.update(kaiOpeners).set({ messageIds: saved.map((s) => s.id), replaced: removed }).where(eq(kaiOpeners.id, row!.id)).returning();
        return { opener: toRow(done!), removed, made: true, read };
      });
    },
    // The opener is answered (once). false = it already was.
    async answered(userId: string, id: string, now: Date): Promise<boolean> {
      const rows = await db.update(kaiOpeners).set({ answeredAt: now }).where(and(eq(kaiOpeners.userId, userId), eq(kaiOpeners.id, id), isNull(kaiOpeners.answeredAt))).returning({ id: kaiOpeners.id });
      return rows.length > 0;
    },
    // The newest line of the chat.
    async newest(userId: string): Promise<NewestLine | null> {
      const [r] = await db
        .select({ id: kaiMessages.id, role: kaiMessages.role, options: kaiMessages.options, choices: kaiMessages.choices, openerId: kaiMessages.openerId, sentenceCardId: kaiMessages.sentenceCardId, quizCardId: kaiMessages.quizCardId, createdAt: kaiMessages.createdAt, source: kaiMessages.source })
        .from(kaiMessages)
        .where(eq(kaiMessages.userId, userId))
        .orderBy(desc(kaiMessages.createdAt), desc(kaiMessages.seq))
        .limit(1);
      return r ? { id: r.id, from: r.role === 'user' ? 'user' : 'kai', options: r.options, choices: r.choices, openerId: r.openerId, sentenceCardId: r.sentenceCardId, quizCardId: r.quizCardId, createdAt: r.createdAt, source: r.source } : null;
    },
    // The opener of a chat line (a word card added from it), or null.
    async openerOfMessage(userId: string, messageId: string): Promise<string | null> {
      const [r] = await db.select({ openerId: kaiMessages.openerId }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.id, messageId)));
      return r?.openerId ?? null;
    },
    // Was this deck offered by Kai in the chat?
    async offeredDeck(userId: string, deckId: string): Promise<boolean> {
      const [r] = await db.select({ id: kaiMessages.id }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), sql`${deckId}::uuid = any(${kaiMessages.deckIds})`)).limit(1);
      return r !== undefined;
    },
    // Part B, the good stop: the learner's turns after the day's message. null = not counted any more.
    async setTurns(userId: string, id: string, turns: number | null): Promise<void> {
      await db.update(kaiOpeners).set({ turns }).where(and(eq(kaiOpeners.userId, userId), eq(kaiOpeners.id, id)));
    },
    async event(userId: string, name: EventName, details: Record<string, string | number | boolean>, now: Date): Promise<void> {
      await db.insert(kaiEvents).values({ userId, name, details, createdAt: now });
    },
    // Counts per event name in a time window (scripts/kai-events.ts).
    async counts(from: Date, to: Date) {
      return db
        .select({ name: kaiEvents.name, details: kaiEvents.details, n: sql<number>`count(*)::int`, learners: sql<number>`count(distinct ${kaiEvents.userId})::int` })
        .from(kaiEvents)
        .where(and(gte(kaiEvents.createdAt, from), lte(kaiEvents.createdAt, to), isNotNull(kaiEvents.name)))
        .groupBy(kaiEvents.name, kaiEvents.details)
        .orderBy(kaiEvents.name);
    },
  };
}
