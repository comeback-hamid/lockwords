import { and, desc, eq, gte, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';

import { MAX_ASKED, MAX_NOTES_ABOUT, type KaiMemory } from '../kai/memory.js';
import { hasWord } from '../kai/note.js';
import type { TeachState, TeachWhat } from '../kai/teach.js';
import type { createDb } from './client.js';
import { cards, decks, kaiEvents, kaiMessages, kaiOpeners, profiles, reviewEvents } from './schema.js';

// Build 12 (94, 95): what Kai remembers, read from what the app already keeps (the profile's onboarding answers, the
// daily openers, the review history, the Kai tab's counting). No table of its own. Kai's notes are read in src/db/kai.ts.
type Reader = Pick<ReturnType<typeof createDb>['db'], 'select'>;
const DAY_MS = 24 * 60 * 60 * 1000;

// A word of their own: a card in a Random words deck, also one they removed later. A deck of their own: a deck that
// is not in the plan and was made (an idea Kai only offered does not count).
const ownWords = (db: Reader, userId: string) =>
  db.select({ n: sql<number>`count(*)::int` }).from(cards).innerJoin(decks, eq(cards.deckId, decks.id)).where(and(eq(decks.userId, userId), eq(decks.kind, 'random')));
const ownDecks = (db: Reader, userId: string) =>
  db.select({ n: sql<number>`count(*)::int` }).from(decks).where(and(eq(decks.userId, userId), ne(decks.kind, 'random'), isNull(decks.planState), inArray(decks.status, ['ready', 'generating'])));
const taughtRows = (db: Reader, userId: string) =>
  db.select({ details: kaiEvents.details, at: kaiEvents.createdAt }).from(kaiEvents).where(and(eq(kaiEvents.userId, userId), eq(kaiEvents.name, 'taught')));
const toTaught = (rows: { details: Record<string, string | number | boolean>; at: Date }[]) =>
  rows.flatMap((r) => (r.details.what === 'add_word' || r.details.what === 'make_deck' ? [{ what: r.details.what as TeachWhat, at: r.at }] : []));

// What the teaching rules need (src/kai/teach.ts).
export async function readTeach(db: Reader, userId: string): Promise<TeachState & { wordsAdded: number; decksMade: number }> {
  const [[words], [made], taught] = await Promise.all([ownWords(db, userId), ownDecks(db, userId), taughtRows(db, userId)]);
  const wordsAdded = words?.n ?? 0;
  const decksMade = made?.n ?? 0;
  return { addedWord: wordsAdded > 0, madeDeck: decksMade > 0, taught: toTaught(taught), wordsAdded, decksMade };
}

// Kai chat step 1: the notes Kai once gave about a word the learner's text names, newest first, with their lines.
// A note that was never read has no lines left in the chat and is not told.
export async function readNotesAbout(db: Reader, userId: string, text: string): Promise<NonNullable<KaiMemory['notesAbout']>> {
  if (!text.trim()) return [];
  const notes = await db
    .select({ day: kaiOpeners.day, word: kaiOpeners.word, ids: kaiOpeners.messageIds })
    .from(kaiOpeners)
    .where(and(eq(kaiOpeners.userId, userId), eq(kaiOpeners.kind, 'note'), isNotNull(kaiOpeners.word), sql`cardinality(${kaiOpeners.messageIds}) > 0`))
    .orderBy(desc(kaiOpeners.day));
  const named = notes.filter((n) => hasWord(text, n.word!)).slice(0, MAX_NOTES_ABOUT);
  if (!named.length) return [];
  const lines = await db.select({ id: kaiMessages.id, text: kaiMessages.text, seq: kaiMessages.seq }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), inArray(kaiMessages.id, named.flatMap((n) => n.ids))));
  return named.map((n) => ({ day: n.day, word: n.word!, lines: lines.filter((l) => n.ids.includes(l.id)).sort((a, b) => a.seq - b.seq).map((l) => l.text) })).filter((n) => n.lines.length > 0);
}

export async function readMemory(db: Reader, userId: string, now: Date): Promise<Omit<KaiMemory, 'now'>> {
  const week = new Date(now.getTime() - 7 * DAY_MS);
  const twoWeeks = new Date(now.getTime() - 14 * DAY_MS);
  const [[p], asked, swipes, [shown], answers, teach] = await Promise.all([
    db.select({ job: profiles.occupation, goal: profiles.goalAnswer, targetDate: profiles.targetDate, targetNote: profiles.targetNote, firstWords: profiles.firstWords }).from(profiles).where(eq(profiles.userId, userId)),
    db.select({ day: kaiOpeners.day, kind: kaiOpeners.kind, word: kaiOpeners.word, answeredAt: kaiOpeners.answeredAt, readAt: kaiOpeners.readAt, noteKind: kaiOpeners.noteKind }).from(kaiOpeners).where(eq(kaiOpeners.userId, userId)).orderBy(desc(kaiOpeners.day)).limit(MAX_ASKED),
    db
      .select({ kind: reviewEvents.kind, n: sql<number>`count(*)::int`, days: sql<string[]>`array_agg(distinct ${reviewEvents.reviewDay}::text)` })
      .from(reviewEvents)
      .where(and(eq(reviewEvents.userId, userId), isNull(reviewEvents.undoneAt), gte(reviewEvents.createdAt, week)))
      .groupBy(reviewEvents.kind),
    db.select({ n: sql<number>`count(*)::int`, answered: sql<number>`count(${kaiOpeners.answeredAt})::int` }).from(kaiOpeners).where(and(eq(kaiOpeners.userId, userId), gte(kaiOpeners.createdAt, twoWeeks))),
    db
      .select({ how: sql<string | null>`${kaiEvents.details}->>'how'`, n: sql<number>`count(*)::int` })
      .from(kaiEvents)
      .where(and(eq(kaiEvents.userId, userId), eq(kaiEvents.name, 'opener_answered'), gte(kaiEvents.createdAt, twoWeeks), isNotNull(kaiEvents.details)))
      .groupBy(sql`${kaiEvents.details}->>'how'`),
    readTeach(db, userId),
  ]);
  const count = (...kinds: string[]) => swipes.filter((s) => kinds.includes(s.kind)).reduce((n, s) => n + s.n, 0);
  const how = (name: string) => answers.find((a) => a.how === name)?.n ?? 0;
  const text = (t: string | null | undefined) => t?.trim() || null;
  return {
    onboarding: { job: text(p?.job), goal: text(p?.goal), targetDate: text(p?.targetDate), targetNote: text(p?.targetNote), firstWords: text(p?.firstWords) },
    asked: asked.map((a) => ({ day: a.day, kind: a.kind, word: a.word, answered: a.answeredAt !== null, read: a.readAt !== null || a.answeredAt !== null, note: a.noteKind })),
    behaviour: {
      activeDays: new Set(swipes.flatMap((s) => s.days ?? [])).size,
      swipes: { gotIt: count('got_it', 'easy'), hard: count('hard'), tooEasy: count('too_easy', 'known') },
      openers: { shown: shown?.n ?? 0, answered: shown?.answered ?? 0, tapped: how('tapped'), typed: how('typed') },
      wordsAdded: teach.wordsAdded,
      decksMade: teach.decksMade,
    },
    teach: { addedWord: teach.addedWord, madeDeck: teach.madeDeck, taught: teach.taught },
  };
}
