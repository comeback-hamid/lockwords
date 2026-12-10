import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';

import type { ReviewCard } from '../app.js';
import type { createDb } from '../db/client.js';
import { plantedSql, unseenSql } from '../db/growth.js';
import { picturePath } from '../db/pictures.js';
import { cards, decks, profiles, quickChecks, reviewDays, reviewEvents, users, type ReviewEventState } from '../db/schema.js';
import { sameLook } from '../llm/quick-checks.js';
import { listed, randomTitles, type PlanRow } from '../plan/order.js';
import { isEnglish } from '../plan/level.js';
import { levelCode } from '../plan/template.js';
import type { Profile } from '../onboarding/profile.js';
import { voicePath } from '../voice/store.js';
import type { ReviewDay } from './day.js';
import { crowded, dailyCap, GAP_FROM, gapFrom, ladderOf, practiceLadder, typeFor, pickNew, practiceCheck, spellable, waitingOf, WORDS_PER_DAY, type Check, type From, type NextRound, type Practiced } from './round.js';
import type { NewCheck } from '../llm/quick-checks.js';
import type { CardContent } from '../plan/card-content.js';
import { pickSpare } from './harder.js';
import { isPlanted, stateOf, type CardState, type Today } from './srs.js';
import type { EventKind } from './summary.js';

// The review rules' part of the database (V2, docs/v2/contract.md 5): today's round, the history of swipes and
// quick-check answers, the spare word of a "Too easy" word, and what belongs to one review day.
type Db = ReturnType<typeof createDb>['db'];

export type RoundCard = ReviewCard & CardState & { lastKind?: string | null }; // lastKind: the kind of the word's newest history row
export type DayRound = {
  due: RoundCard[]; // due today, oldest due first
  fresh: RoundCard[]; // today's new words that are still to do, in plan order
  more: boolean; // a prepared new word is left out by today's number
  fromDeckTitle?: string; // the deck today's first new word comes from
  fromDeckTitleTranslation?: string; // its name in the learner's own language, when the deck has one
  checks: Map<string, Check[]>; // the quick checks of the round's words
  checked: string[]; // words whose check was answered or skipped today
  first: RoundCard[] | null; // the learner's very first round: today's new words already swiped, in order. Else null.
  // Round 2 ("Continue", docs/v2/round-2.md 6):
  next: NextRound | null; // the newest next round of the day; once there is one, today's own round is done (`fresh` is empty)
  practiced: Practiced; // the check types each word had today
  reviewed: RoundCard[]; // today's words that can be practiced: swiped Got it or Hard, or answered; in the order they came
  pool: RoundCard[]; // every prepared new word, in plan order (today's own ones too)
  spareIds: string[]; // the words of `pool` that took the place of a Too easy word
  room: number; // new words that may still start today
  // Round 3 (docs/v2/round-3.md C and G):
  seen: RoundCard[]; // words the learner has seen that are not due today, to fill a short round: Hard first, then the lowest stage, then the longest unseen
  waiting: RoundCard[]; // the words of the practice checks that wait in the open round (`later` in `practiced`) and of the kept next round's checks
  early?: RoundCard[]; // item 107 follow-up: the planted words that are not due today, the nearest day first (an extra round reviews them early)
  filled: boolean; // today's own round was filled up already (it is filled once, when it starts)
  // Round 4 (docs/v2/round-4.md A1):
  newToday?: number; // new words started today (a Too easy word does not count)
  cap?: number; // the daily cap of new words: 20, or 2 × words a day if that is more
  making?: boolean; // a deck of the plan is not made yet (its new words come later)
  started?: boolean; // item 128: the learner swiped or answered something today
  gapFrom?: From; // V3 batch 0: the stage where fill the gap starts, by the learner's level (round.ts gapFrom); V3 batch 3: the level's ladder for an app that shows Spell it and Make a sentence
};
// Round 5 (part D): `type: 'card'` = a word card shown again (`checkId` is then the card's own id, so Undo knows it).
export type PracticeAnswer = { cardId: string; checkId: string; type: Check['type'] | 'card'; result: 'right' | 'wrong' | 'skip' };
export type SwipeEvent = { kind: EventKind; day: string; at: Date; before: CardState; after: CardState };
export type Replacement = { id: string; deckId: string; word: string; planted?: boolean }; // planted: false, but for a spare the learner met before the word was restored and swiped Too easy again
export type SpareWork = { deckId: string; word: string; kind: string | null; others: string[] };

export type ReviewStore = {
  day(userId: string, now: Date, today?: ReviewDay, deckId?: string): Promise<DayRound>;
  round(userId: string, now: Date, today?: ReviewDay, deckId?: string): Promise<RoundCard[]>;
  today(userId: string, cardId: string, day: string): Promise<Today>;
  // guard: judged on today's saved history inside the save (one swipe per learner at a time); false = not saved.
  saveSwipe(userId: string, cardId: string, event: SwipeEvent, guard?: (today: Today) => boolean): Promise<boolean>;
  // Takes back the newest swipe or answer of the day. `check`: the undone row was a quick-check answer; this is its check.
  undoLast(userId: string, day: string): Promise<(RoundCard & { check?: Check }) | null>;
  reviewedBefore(userId: string, day: string): Promise<boolean>;
  // One of the deck's spare words, a harder one than the word that left (harder.ts), becomes a new card at the end of
  // the deck. null = no spare (or not a plan deck).
  takeSpare(userId: string, cardId: string): Promise<Replacement | null>;
  spare(userId: string, cardId: string): Promise<SpareWork | null>; // a spare card that still needs its content; null = nothing to do
  staleSpares(userId: string, before: Date): Promise<string[]>; // spare cards made before then that still have no content
  check(userId: string, checkId: string): Promise<{ check: Check; card: RoundCard } | null>;
  // check: which check it was. Its type is then used up for today's practice too.
  markChecked(userId: string, day: string, cardId: string, at?: Date, check?: { id: string; type: Check['type'] }): Promise<void>;
  // "Continue": keeps the next round and makes room for its new words. prevN: the round it follows (1 = today's own
  // round). false = another call made that round first; read the day again.
  // clear (item 107 follow-up): words whose "shown again today" mark is taken off, so they can be shown again in this round.
  startNext(userId: string, day: string, prevN: number, next: NextRound, extraNew: number, clear?: string[]): Promise<boolean>;
  practiceState(userId: string, day: string): Promise<{ next: NextRound | null; practiced: Practiced }>;
  // A practice answer or skip. `event`: a wrong answer moves the word like a Hard swipe. false = this check was
  // already done today: nothing is saved.
  practice(userId: string, day: string, answer: PracticeAnswer, at: Date, event?: SwipeEvent): Promise<boolean>;
  addNew(userId: string, day: string, count: number): Promise<void>;
  // Round 3. Fills today's own round once: these practice checks wait in it. false = it was filled already.
  fill(userId: string, day: string, checks: { cardId: string; type: Check['type'] }[]): Promise<boolean>;
  // A word swiped Got it or Hard (V3 batch 0) gets a practice check later in the same round. null = none: no check type left today, or
  // the learner's very first round (it keeps its 2 checks).
  practiceLater(userId: string, day: string, cardId: string): Promise<{ check: Check; card: RoundCard } | null>;
  // The widget card: open until a widget is added or it was closed twice; one close hides it for WIDGET_CARD_BACK_MS.
  widgetCardOpen(userId: string, now?: Date): Promise<boolean>;
  closeWidgetCard(userId: string, now?: Date): Promise<void>;
  widgetAdded(userId: string, now?: Date): Promise<void>; // keeps the first time only
  practiceV3?(userId: string): Promise<void>; // V3 batch 3: the app shows Spell it and Make a sentence (shapes.ts notePractice)
  // V3 batch 0, too easy / too hard (src/review/next-cards.ts). `nextNew`: the next new words in plan order that the
  // learner has not met, after today's own new words (those may be on the phone already). `planWords`: every word of
  // the learner's decks. `swapWord`: the card gets another word with its new content and checks, in one go; false =
  // the card was met, removed or swiped meanwhile (nothing changes).
  nextNew(userId: string, now: Date, count: number): Promise<{ id: string; deckId: string; word: string; kind: string | null }[]>;
  planWords(userId: string): Promise<string[]>;
  swapWord(userId: string, cardId: string, word: { text: string; kind: string }, content: CardContent, checks: NewCheck[]): Promise<boolean>;
};

// Cards joined to their deck. Every query also filters decks.user_id, so a user only reaches their own cards.
export const cardRows = (db: Pick<Db, 'select'>) =>
  db
    .select({ card: cards, deckTopic: decks.topic, deckTitleTranslation: decks.titleTranslation, deckCreatedAt: decks.createdAt })
    .from(cards)
    .innerJoin(decks, eq(cards.deckId, decks.id));
// The user's cards that are not removed (alone or with their deck). Every read starts from this.
export const kept = (userId: string) => and(eq(decks.userId, userId), isNull(decks.removedAt), isNull(cards.removedAt));
export const toCard = (r: { card: typeof cards.$inferSelect; deckTopic: string; deckTitleTranslation?: string | null; lastKind?: string | null }): RoundCard => ({
  id: r.card.id,
  deckId: r.card.deckId,
  deckTopic: r.deckTopic,
  ...(r.deckTitleTranslation?.trim() ? { deckTitleTranslation: r.deckTitleTranslation } : {}), // the deck's name in the learner's own language, when it has one
  word: r.card.word,
  translation: r.card.translation,
  example: r.card.example,
  exampleTranslation: r.card.exampleTranslation,
  ...(r.card.meaning ? { meaning: r.card.meaning } : {}),
  stage: r.card.stage,
  ...(r.card.pictureId ? { imageUrl: picturePath(r.card.pictureId) } : {}),
  ...(r.card.voiceId ? { voiceUrl: voicePath(r.card.voiceId) } : {}),
  known: r.card.known,
  hard: r.card.hard,
  dueAt: r.card.dueAt,
  plantedAt: r.card.plantedAt,
  misses: r.card.misses,
  lastMissAt: r.card.lastMissAt,
  ...(r.lastKind !== undefined ? { lastKind: r.lastKind } : {}),
});
const iso = (d: Date | null) => (d ? d.toISOString() : null);
const toState = (c: CardState): ReviewEventState => {
  const s = stateOf(c);
  return { stage: s.stage, known: s.known, hard: s.hard, dueAt: iso(s.dueAt), plantedAt: iso(s.plantedAt), misses: s.misses, lastMissAt: iso(s.lastMissAt) };
};
// Was the word unseen before this history row (item 107)? In SQL: src/db/growth.ts.
const wasUnseen = (before: ReviewEventState) => !isPlanted(before);
// Checks saved before 2026-12-08 can have a right "meaning" option that looks unlike the others: made alike here too.
const toCheck = (q: typeof quickChecks.$inferSelect): Check => ({ id: q.id, cardId: q.cardId, type: q.type as Check['type'], prompt: q.prompt, options: q.type === 'meaning' || q.type === 'gap' ? sameLook(q.options, q.answer) : q.options, answer: q.answer, optionsIn: q.optionsIn as Check['optionsIn'] });
export const WIDGET_CARD_BACK_MS = 2 * 86_400_000; // a widget card closed once comes back this long after (product.md 7.2)
// The widget card rule. closes 0 with closedAt set = a row from before the count: one close.
export function widgetCardOpenRule(row: { closedAt: Date | null; closes: number; addedAt: Date | null }, now: Date): boolean {
  if (row.addedAt) return false;
  if (!row.closedAt) return true;
  const closes = Math.max(row.closes, 1);
  return closes === 1 && now.getTime() - row.closedAt.getTime() > WIDGET_CARD_BACK_MS;
}
export const SPARE_RETRY_MS = 30 * 60_000; // a spare card whose content failed is tried again at most this often
const TOO_EASY = ['too_easy', 'known'];
const CHECK_KINDS = ['check_right', 'check_wrong'];
const PRACTICE_KINDS = ['got_it', 'easy', 'hard', ...CHECK_KINDS]; // a word that was swiped Got it or Hard, or answered
const DONE = ['right', 'wrong', 'skip']; // a practice check that was done
const GOT_IT = ['got_it', 'easy'];
const SEEN_MAX = 30; // seen words read to fill a short round (it needs at most 10)
const EARLY_MAX = 40; // words read for the early reviews of an extra round (it takes at most 10; today's words are passed over)
const ALL = 100_000;
// practiced[cardId][type] = value. keep: a value that is there stays.
const setPracticed = (cardId: string, type: string, value: string, keep = false) => {
  const had = sql`coalesce(${reviewDays.practiced} -> ${cardId}::text, '{}'::jsonb)`;
  const one = sql`jsonb_build_object(${type}::text, ${value}::text)`;
  return sql`jsonb_set(${reviewDays.practiced}, array[${cardId}::text], ${keep ? sql`${one} || ${had}` : sql`${had} || ${one}`})`;
};
const dropPracticed = (cardId: string, type: string) => sql`${reviewDays.practiced} #- array[${cardId}::text, ${type}::text]`;

export function createReviewStore(db: Db): ReviewStore {
  // The learner's history rows of one review day that were not taken back, oldest first.
  type Q = Pick<Db, 'select'>;
  const todaysEvents = (userId: string, day: string, q: Q = db) =>
    q
      .select({ cardId: reviewEvents.cardId, kind: reviewEvents.kind, before: reviewEvents.before })
      .from(reviewEvents)
      .where(and(eq(reviewEvents.userId, userId), eq(reviewEvents.reviewDay, day), isNull(reviewEvents.undoneAt)))
      .orderBy(asc(reviewEvents.createdAt));
  // New words that started today. A Too easy word left the deck: it does not use up one of today's new words.
  const startedToday = (events: { cardId: string; kind: string; before: ReviewEventState }[]) => new Set(events.filter((e) => wasUnseen(e.before) && !TOO_EASY.includes(e.kind)).map((e) => e.cardId)).size;
  async function dayRow(userId: string, day: string | undefined, q: Q = db) {
    const [profile] = await q.select({ wordsPerDay: profiles.wordsPerDay, level: profiles.level, cefr: profiles.cefr, v3: users.practiceV3 }).from(profiles).innerJoin(users, eq(users.id, profiles.userId)).where(eq(profiles.userId, userId));
    const [row] = day ? await q.select().from(reviewDays).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day))) : [];
    // V3 batch 0: the practice type fits the level. No profile: the rule before (A2). V3 batch 3: an app that shows
    // Spell it and Make a sentence gets the level's ladder.
    const level = profile ? levelCode({ level: profile.level as Profile['level'], cefr: profile.cefr }) : null;
    const from: From = level ? (profile!.v3 ? practiceLadder(level) : gapFrom(level)) : GAP_FROM;
    return { wordsPerDay: profile?.wordsPerDay ?? WORDS_PER_DAY, gapFrom: from, extraNew: row?.extraNew ?? 0, checked: row?.checked ?? [], next: (row?.next ?? null) as NextRound | null, practiced: (row?.practiced ?? {}) as Practiced, filled: row?.filled ?? false };
  }
  // The quick checks of these words, only of the types of the learner's ladder (an older app never sees a V3 type).
  // V3 batch 3: Spell it and Make a sentence need no model: their check is the word itself. A word that has none yet
  // gets one here, the first time a round needs it.
  const checksOf = async (cardIds: string[], from: From = GAP_FROM) => {
    const map = new Map<string, Check[]>();
    if (cardIds.length === 0) return map;
    const types = ladderOf(from).map((t) => t.type);
    const read = async () => db.select().from(quickChecks).where(and(inArray(quickChecks.cardId, cardIds), inArray(quickChecks.type, types))).orderBy(asc(quickChecks.createdAt), asc(quickChecks.id));
    let rows = await read();
    const plain = types.filter((t) => t === 'spell' || t === 'sentence');
    const missing = plain.flatMap((type) => cardIds.filter((id) => !rows.some((r) => r.cardId === id && r.type === type)).map((cardId) => ({ cardId, type })));
    if (missing.length) {
      const words = new Map((await db.select({ id: cards.id, word: cards.word }).from(cards).where(inArray(cards.id, [...new Set(missing.map((m) => m.cardId))]))).map((c) => [c.id, c.word]));
      // Spell it only for an item of 1 or 2 words (round.ts `spellable`).
      const made = missing.filter((m) => words.get(m.cardId) && (m.type !== 'spell' || spellable(words.get(m.cardId)!))).map((m) => ({ cardId: m.cardId, type: m.type, prompt: words.get(m.cardId)!, options: [], answer: 0, optionsIn: 'target' }));
      if (made.length) {
        await db.insert(quickChecks).values(made);
        rows = await read();
      }
    }
    // A Spell it row made before the 1-or-2-words rule is not used for a longer item.
    for (const q of rows) if (q.type !== 'spell' || spellable(q.prompt)) map.set(q.cardId, [...(map.get(q.cardId) ?? []), toCheck(q)]);
    return map;
  };
  const reviewedBefore = async (userId: string, day: string) => {
    const [row] = await db.select({ id: reviewEvents.id }).from(reviewEvents).where(and(eq(reviewEvents.userId, userId), lt(reviewEvents.reviewDay, day), isNull(reviewEvents.undoneAt))).limit(1);
    return row !== undefined;
  };
  const wordCount = (deckId: string) => sql`(select count(*)::int from cards c where c.deck_id = ${deckId} and c.removed_at is null)`;

  async function todayOf(q: Q, userId: string, cardId: string, day: string): Promise<Today> {
    const events = await todaysEvents(userId, day, q);
    const row = await dayRow(userId, day, q);
    const swipes = events.filter((e) => e.kind !== 'use_it');
    return {
      swipesToday: swipes.filter((e) => e.cardId === cardId).map((e) => e.kind),
      newStartedToday: startedToday(events),
      usedItToday: events.some((e) => e.cardId === cardId && e.kind === 'use_it'),
      newLimit: row.wordsPerDay + row.extraNew,
    };
  }

  // Taking a check answer back: the check can be asked again. A check of the normal round leaves `checked`; a
  // practice check only loses its mark, so it is back in its next round.
  // Round 3: a practice check that waited in the open round (not one of a kept next round) waits again (`later`).
  const unchecked = (days: typeof reviewDays.$inferSelect, cardId: string, check: Check | undefined) => {
    const practice = check !== undefined && DONE.includes(days.practiced[cardId]?.[check.type] ?? '');
    const waits = practice && !(days.next?.items ?? []).some((i) => i.checkId === check.id);
    return {
      ...(practice ? {} : { checked: sql`${reviewDays.checked} - ${cardId}::text` }),
      ...(check ? { practiced: waits ? setPracticed(cardId, check.type, 'later') : dropPracticed(cardId, check.type) } : {}),
      lastCheckCardId: null,
      lastCheckAt: null,
      lastCheckId: null,
    };
  };

  async function day(userId: string, now: Date, today?: ReviewDay, deckId?: string): Promise<DayRound> {
    // A card is due for its whole review day. Without `today` (callers with no history): due by the clock.
    const live = and(kept(userId), eq(decks.status, 'ready'), eq(cards.known, false), deckId ? eq(cards.deckId, deckId) : undefined);
    const lastKind = sql<string | null>`(select e.kind from review_events e where e.card_id = ${cards.id} and e.undone_at is null order by e.created_at desc limit 1)`;
    const [dueRows, freshRows, deckRows, waiting, kept_, events] = await Promise.all([
      db
        .select({ card: cards, deckTopic: decks.topic, deckTitleTranslation: decks.titleTranslation, lastKind })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(live, plantedSql, today ? lt(cards.dueAt, today.end) : lte(cards.dueAt, now)))
        .orderBy(asc(cards.dueAt), asc(cards.position)),
      // New (unseen) words of prepared decks. A spare word whose card is not made yet (translation '') waits.
      cardRows(db).where(and(live, unseenSql, sql`${cards.translation} <> ''`)).orderBy(asc(cards.position), asc(cards.createdAt)),
      db.select({ id: decks.id, title: decks.title, titleTranslation: decks.titleTranslation, kind: decks.kind, status: decks.status, planState: decks.planState, position: decks.position, createdAt: decks.createdAt }).from(decks).where(and(eq(decks.userId, userId), isNull(decks.removedAt))),
      // Decks that are not prepared yet and still hold new words: they keep their turn (pickNew).
      db
        .select({ deckId: cards.deckId })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(kept(userId), sql`${decks.status} <> 'ready'`, unseenSql, eq(cards.known, false)))
        .groupBy(cards.deckId),
      dayRow(userId, today?.day),
      today ? todaysEvents(userId, today.day) : [],
    ]);
    // The plan's order: single-word decks first, then the decks by their place. A deck idea Kai only showed is not a deck.
    const rows: (PlanRow & { ready: boolean; plan: boolean })[] = deckRows
      .filter((d) => d.planState || d.status !== 'proposed')
      .map((d) => ({ id: d.id, title: d.title, titleTranslation: d.kind === 'random' ? null : d.titleTranslation, kind: d.kind === 'random' ? 'random' : d.planState ? 'plan' : 'own', state: 'ready', position: d.position, createdAt: d.createdAt, pictureId: null, cards: [], ready: d.status === 'ready', plan: !!d.planState }));
    const order = listed(rows) as typeof rows;
    const holdsNew = new Set(waiting.map((w) => w.deckId));
    const inOrder = order.filter((d) => !deckId || d.id === deckId).map((d) => ({ ready: d.ready, plan: d.plan, cards: d.ready ? freshRows.filter((r) => r.card.deckId === d.id) : holdsNew.has(d.id) ? [null as never] : [] }));
    const room = Math.max(0, kept_.wordsPerDay + kept_.extraNew - startedToday(events));
    const picked = pickNew(inOrder, room);
    const pool = pickNew(inOrder, ALL).cards;
    // After the first "Continue" today's own round is done: new words come only through the next rounds.
    const due = dueRows.map(toCard), fresh = kept_.next ? [] : picked.cards.map((r) => toCard(r));
    // Today's words that can be practiced, in the order they first came.
    const doneIds = [...new Set(events.filter((e) => PRACTICE_KINDS.includes(e.kind)).map((e) => e.cardId))];
    const doneRows = doneIds.length
      ? await db
          .select({ card: cards, deckTopic: decks.topic, deckTitleTranslation: decks.titleTranslation, lastKind })
          .from(cards)
          .innerJoin(decks, eq(cards.deckId, decks.id))
          .where(and(kept(userId), eq(cards.known, false), inArray(cards.id, doneIds)))
      : [];
    const reviewed = doneIds.flatMap((id) => doneRows.filter((r) => r.card.id === id).map(toCard));
    // Round 3: words seen before that are not due today (a short round is filled with them), and the words of the
    // practice checks that wait in the open round.
    const seenRows =
      today && !deckId
        ? await db
            .select({ card: cards, deckTopic: decks.topic, deckTitleTranslation: decks.titleTranslation, lastKind })
            .from(cards)
            .innerJoin(decks, eq(cards.deckId, decks.id))
            .where(and(live, plantedSql, sql`${cards.dueAt} >= ${today.end}`))
            .orderBy(desc(cards.hard), asc(cards.stage), sql`${cards.lastReviewedAt} asc nulls first`, asc(cards.id))
            .limit(SEEN_MAX)
        : [];
    // Item 107 follow-up: the same words by their day, the nearest first, for the early reviews of an extra round.
    const earlyRows =
      today && !deckId
        ? await db
            .select({ card: cards, deckTopic: decks.topic, deckTitleTranslation: decks.titleTranslation, lastKind })
            .from(cards)
            .innerJoin(decks, eq(cards.deckId, decks.id))
            .where(and(live, plantedSql, sql`${cards.dueAt} >= ${today.end}`))
            .orderBy(asc(cards.dueAt), asc(cards.position), asc(cards.id))
            .limit(EARLY_MAX)
        : [];
    // (The words of a kept next round's practice checks too: a word seen before that fills it is not in `reviewed`.)
    const waitIds = [...new Set([...waitingOf(kept_.practiced).map(([id]) => id), ...(kept_.next?.items ?? []).filter((i) => i.checkId || i.again).map((i) => i.cardId)])];
    const waitRows = waitIds.length
      ? await db
          .select({ card: cards, deckTopic: decks.topic, deckTitleTranslation: decks.titleTranslation, lastKind })
          .from(cards)
          .innerJoin(decks, eq(cards.deckId, decks.id))
          .where(and(kept(userId), eq(cards.known, false), inArray(cards.id, waitIds)))
      : [];
    const seen = seenRows.map(toCard), waitingCards = waitRows.map(toCard);
    const nextIds = new Set((kept_.next?.items ?? []).map((i) => i.cardId));
    const from = fresh[0] && rows.find((d) => d.id === fresh[0]!.deckId);
    // The very first round: nothing reviewed before today, and no "5 more" yet (its 2 checks belong to today's own words).
    let first: RoundCard[] | null = null;
    if (today && !deckId && kept_.extraNew === 0 && !(await reviewedBefore(userId, today.day))) {
      const ids = [...new Set(events.filter((e) => wasUnseen(e.before)).map((e) => e.cardId))];
      const seen = ids.length ? (await cardRows(db).where(and(kept(userId), inArray(cards.id, ids)))).map(toCard) : [];
      first = ids.flatMap((id) => seen.filter((c) => c.id === id));
    }
    return {
      due,
      fresh,
      more: picked.more,
      ...(from ? { fromDeckTitle: randomTitles(rows).get(from.id) ?? from.title } : {}),
      ...(from?.titleTranslation ? { fromDeckTitleTranslation: from.titleTranslation } : {}),
      checks: await checksOf([...new Set([...due, ...(first ?? []), ...fresh, ...reviewed, ...seen, ...waitingCards, ...pool.filter((c) => nextIds.has(c.card.id)).map((c) => c.card)].map((c) => c.id))], kept_.gapFrom),
      checked: kept_.checked,
      first,
      next: kept_.next,
      practiced: kept_.practiced,
      reviewed,
      pool: pool.map((r) => toCard(r)),
      spareIds: pool.filter((r) => r.card.replacesCardId).map((r) => r.card.id),
      room,
      seen,
      waiting: waitingCards,
      early: earlyRows.map(toCard),
      filled: kept_.filled,
      gapFrom: kept_.gapFrom,
      newToday: startedToday(events),
      started: events.some((e) => e.kind !== 'use_it'),
      cap: dailyCap(kept_.wordsPerDay),
      making: order.some((d) => d.plan && !d.ready),
    };
  }

  return {
    day,
    async round(userId, now, today, deckId) {
      const d = await day(userId, now, today, deckId);
      return [...d.due, ...d.fresh];
    },
    today: (userId, cardId, day) => todayOf(db, userId, cardId, day),
    async saveSwipe(userId, cardId, event, guard) {
      // The card and its history row land together or not at all. One swipe per learner at a time: two sends of the
      // same swipe (a retry, a double tap), or two new words when one is left today, are judged one after the other,
      // on what is saved, so the second one is refused (false).
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        if (guard && !guard(await todayOf(tx, userId, cardId, event.day))) return false;
        const [card] = await tx.select({ last: cards.lastReviewedAt }).from(cards).where(eq(cards.id, cardId));
        await tx.update(cards).set({ ...stateOf(event.after), lastReviewedAt: event.at }).where(eq(cards.id, cardId));
        const before = { ...toState(event.before), lastReviewedAt: card?.last ? card.last.toISOString() : null };
        await tx.insert(reviewEvents).values({ userId, cardId, kind: event.kind, reviewDay: event.day, before, after: toState(event.after), createdAt: event.at });
        return true;
      });
    },
    async undoLast(userId, day) {
      return db.transaction(async (tx) => {
        // One undo (or swipe) per learner at a time: two taps on Undo take back one row each, never the same row twice.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        // The newest row of the day, undone or not: right after an undo there is nothing more to take back.
        const [last] = await tx
          .select()
          .from(reviewEvents)
          .where(and(eq(reviewEvents.userId, userId), eq(reviewEvents.reviewDay, day)))
          .orderBy(desc(reviewEvents.createdAt))
          .limit(1);
        // A check answer (or skip) that moved nothing has no row: the first round's checks come right after their
        // card's swipe. When the day's newest answer is newer than the newest row, Undo takes back only that answer, and
        // the check can be asked again. The next Undo takes back the swipe before it.
        const [days] = await tx.select().from(reviewDays).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        const { gapFrom: from } = await dayRow(userId, day, tx); // the check type by the learner's level
        // (A second answer to a check whose first answer has its row changes nothing: Undo takes back that row, below.)
        const answeredRow = last && !last.undoneAt && CHECK_KINDS.includes(last.kind) && last.cardId === days?.lastCheckCardId;
        if (days?.lastCheckCardId && days.lastCheckAt && !answeredRow && (!last || days.lastCheckAt > last.createdAt)) {
          const checkedId = days.lastCheckCardId;
          const [row] = await cardRows(tx).where(and(kept(userId), eq(cards.id, checkedId)));
          if (!row) return null;
          // Round 5 (part D): a word card shown again, swiped Got it or Too easy (no history row): it is back in its round.
          if (days.lastCheckId === checkedId) {
            await tx.update(reviewDays).set({ practiced: dropPracticed(checkedId, 'card'), lastCheckCardId: null, lastCheckAt: null, lastCheckId: null }).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
            return toCard(row);
          }
          const checks = (await tx.select().from(quickChecks).where(eq(quickChecks.cardId, checkedId)).orderBy(asc(quickChecks.createdAt), asc(quickChecks.id))).map(toCheck);
          const check = checks.find((c) => c.id === days.lastCheckId) ?? checks.find((c) => c.type === typeFor(row.card.stage, from)) ?? checks[0];
          await tx.update(reviewDays).set(unchecked(days, checkedId, check)).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
          return { ...toCard(row), ...(check ? { check } : {}) };
        }
        if (!last || last.undoneAt || last.kind === 'use_it') return null;
        // A card removed after the swipe: nothing is taken back (and nothing is changed).
        const [live] = await cardRows(tx).where(and(kept(userId), eq(cards.id, last.cardId)));
        if (!live) return null;
        const b = last.before;
        // lastReviewedAt goes back too (rows from 2026-12-02 keep it): a deck swiped once by mistake and undone is not "started".
        // Item 107: the planted day and the misses go back too, so the undo of a first sight makes the word unseen again.
        // A row from before item 107 has none of them: a word that was at stage 0 was unseen.
        const date = (s: string | null) => (s ? new Date(s) : null);
        const growth = b.plantedAt !== undefined ? { plantedAt: date(b.plantedAt), misses: b.misses ?? 0, lastMissAt: date(b.lastMissAt ?? null) } : b.stage === 0 ? { plantedAt: null, misses: 0, lastMissAt: null } : {};
        await tx.update(cards).set({ stage: b.stage, known: b.known, hard: b.hard, dueAt: date(b.dueAt), ...growth, ...(b.lastReviewedAt !== undefined ? { lastReviewedAt: date(b.lastReviewedAt) } : {}) }).where(eq(cards.id, last.cardId));
        await tx.update(reviewEvents).set({ undoneAt: new Date() }).where(eq(reviewEvents.id, last.id));
        if (TOO_EASY.includes(last.kind)) {
          // The word is back in its deck: its spare word goes back to the deck's spares, unless the learner already met it.
          const [spare] = await tx.select().from(cards).where(and(eq(cards.replacesCardId, last.cardId), isNull(cards.removedAt), unseenSql, eq(cards.known, false), isNull(cards.lastReviewedAt)));
          if (spare) {
            await tx.update(cards).set({ removedAt: new Date() }).where(eq(cards.id, spare.id));
            await tx.update(decks).set({ spares: sql`${JSON.stringify([{ text: spare.word, kind: spare.kind ?? 'word' }])}::jsonb || coalesce(${decks.spares}, '[]'::jsonb)`, wordCount: wordCount(spare.deckId) }).where(eq(decks.id, spare.deckId));
          }
        }
        // Round 5 (part D): a Hard on a word card shown again: the card is back in its round.
        if (days && days.lastCheckId === last.cardId && days.lastCheckCardId === last.cardId && days.practiced[last.cardId]?.card) {
          await tx.update(reviewDays).set({ practiced: dropPracticed(last.cardId, 'card'), lastCheckCardId: null, lastCheckAt: null, lastCheckId: null }).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        }
        // Round 3: a Got it swipe taken back takes back the practice check that waited for its word (V3 batch 0: a Hard too).
        const waits = days?.practiced[last.cardId];
        if ([...GOT_IT, 'hard'].includes(last.kind) && waits && Object.values(waits).includes('later')) {
          const kept = Object.fromEntries(Object.entries(waits).filter(([, v]) => v !== 'later'));
          await tx.update(reviewDays).set({ practiced: sql`jsonb_set(${reviewDays.practiced}, array[${last.cardId}::text], ${JSON.stringify(kept)}::jsonb)` }).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        }
        const answer = CHECK_KINDS.includes(last.kind);
        const [row] = await cardRows(tx).where(and(kept(userId), eq(cards.id, last.cardId)));
        const checks = answer ? (await tx.select().from(quickChecks).where(eq(quickChecks.cardId, last.cardId)).orderBy(asc(quickChecks.createdAt), asc(quickChecks.id))).map(toCheck) : [];
        const check = (days?.lastCheckCardId === last.cardId ? checks.find((c) => c.id === days.lastCheckId) : undefined) ?? checks.find((c) => c.type === typeFor(b.stage, from)) ?? checks[0];
        // The answered check can be asked again today.
        if (answer && days) await tx.update(reviewDays).set(unchecked(days, last.cardId, check)).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        if (!row) return null; // the card was removed after the swipe
        return { ...toCard(row), ...(check ? { check } : {}) };
      });
    },
    reviewedBefore,
    async takeSpare(userId, cardId) {
      return db.transaction(async (tx) => {
        const [row] = await tx.select({ deckId: cards.deckId, word: cards.word, spares: decks.spares }).from(cards).innerJoin(decks, eq(cards.deckId, decks.id)).where(and(kept(userId), eq(cards.id, cardId))).for('update', { of: decks });
        if (!row) return null;
        // Too easy, restored, Too easy again: the word already has its spare.
        const [had] = await tx.select({ id: cards.id, word: cards.word, stage: cards.stage, plantedAt: cards.plantedAt }).from(cards).where(and(eq(cards.replacesCardId, cardId), isNull(cards.removedAt)));
        if (had) return { id: had.id, deckId: row.deckId, word: had.word, planted: isPlanted(had) };
        // Too easy, undone, Too easy again: the same spare card comes back with the content it already has, so a
        // swipe-and-undo loop never makes (and pays for) a new card each time. Its word leaves the deck's spares again.
        const [undone] = await tx
          .select({ id: cards.id, word: cards.word })
          .from(cards)
          .where(and(eq(cards.replacesCardId, cardId), eq(cards.deckId, row.deckId), isNotNull(cards.removedAt), unseenSql, isNull(cards.lastReviewedAt)))
          .orderBy(desc(cards.createdAt))
          .limit(1);
        if (undone) {
          const spares = row.spares ?? [];
          const at = spares.findIndex((s) => s.text === undone.word);
          await tx.update(cards).set({ removedAt: null }).where(eq(cards.id, undone.id));
          await tx.update(decks).set({ spares: at < 0 ? spares : [...spares.slice(0, at), ...spares.slice(at + 1)], wordCount: wordCount(row.deckId) }).where(eq(decks.id, row.deckId));
          return { id: undone.id, deckId: row.deckId, word: undone.word, planted: false };
        }
        // Item 107 (point 6): the word that takes the place is harder than the word that left (harder.ts), not just the
        // deck's next spare. The card is saved in the top band.
        const all = row.spares ?? [];
        const [learner] = await tx.select({ language: profiles.learningLanguage }).from(profiles).where(eq(profiles.userId, userId));
        const at = pickSpare(row.word, all, isEnglish(learner?.language ?? ''));
        const next = all[at];
        if (!next) return null;
        const rest = [...all.slice(0, at), ...all.slice(at + 1)];
        const [{ last } = { last: null }] = await tx.select({ last: sql<number | null>`max(${cards.position})` }).from(cards).where(eq(cards.deckId, row.deckId));
        // A skeleton card: only its word. Its content is made in the background (spare.ts); until then it is in no round.
        const [made] = await tx
          .insert(cards)
          .values({ deckId: row.deckId, position: (last ?? -1) + 1, word: next.text, translation: '', example: '', exampleTranslation: '', kind: next.kind, band: 'stretch', replacesCardId: cardId })
          .returning({ id: cards.id });
        await tx.update(decks).set({ spares: rest, wordCount: wordCount(row.deckId) }).where(eq(decks.id, row.deckId));
        return { id: made!.id, deckId: row.deckId, word: next.text, planted: false };
      });
    },
    async spare(userId, cardId) {
      const [row] = await cardRows(db).where(and(kept(userId), eq(cards.id, cardId)));
      if (!row || row.card.translation !== '') return null;
      const others = await db.select({ translation: cards.translation }).from(cards).where(and(eq(cards.deckId, row.card.deckId), isNull(cards.removedAt), sql`${cards.translation} <> ''`));
      return { deckId: row.card.deckId, word: row.card.word, kind: row.card.kind, others: others.map((o) => o.translation) };
    },
    async staleSpares(userId, before) {
      const rows = await cardRows(db).where(and(kept(userId), isNotNull(cards.replacesCardId), eq(cards.translation, ''), lt(cards.createdAt, before)));
      if (rows.length === 0) return [];
      // Each card is tried again at most once per SPARE_RETRY_MS, and only by one caller: rounds read at the same time
      // (or a model that keeps failing) never queue the same card again and again.
      const tried = await db
        .update(cards)
        .set({ prepareTriedAt: new Date() })
        .where(and(inArray(cards.id, rows.map((r) => r.card.id)), or(isNull(cards.prepareTriedAt), lt(cards.prepareTriedAt, new Date(Date.now() - SPARE_RETRY_MS)))))
        .returning({ id: cards.id });
      return tried.map((r) => r.id);
    },
    async check(userId, checkId) {
      const [row] = await db
        .select({ check: quickChecks, card: cards, deckTopic: decks.topic, deckTitleTranslation: decks.titleTranslation })
        .from(quickChecks)
        .innerJoin(cards, eq(quickChecks.cardId, cards.id))
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(kept(userId), eq(quickChecks.id, checkId)));
      return row ? { check: toCheck(row.check), card: toCard(row) } : null;
    },
    async markChecked(userId, day, cardId, at = new Date(), check) {
      const one = sql`${JSON.stringify([cardId])}::jsonb`;
      await db
        .insert(reviewDays)
        .values({ userId, reviewDay: day, checked: [cardId], lastCheckCardId: cardId, lastCheckAt: at, lastCheckId: check?.id ?? null, practiced: check ? { [cardId]: { [check.type]: 'first' } } : {} })
        .onConflictDoUpdate({
          target: [reviewDays.userId, reviewDays.reviewDay],
          set: { checked: sql`(${reviewDays.checked} - ${cardId}::text) || ${one}`, lastCheckCardId: cardId, lastCheckAt: at, lastCheckId: check?.id ?? null, ...(check ? { practiced: setPracticed(cardId, check.type, 'first', true) } : {}) },
        });
    },
    async startNext(userId, day, prevN, next, extraNew, clear = []) {
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        const [row] = await tx.select({ next: reviewDays.next }).from(reviewDays).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        if ((row?.next?.n ?? 1) !== prevN) return false;
        await tx
          .insert(reviewDays)
          .values({ userId, reviewDay: day, extraNew, next })
          .onConflictDoUpdate({ target: [reviewDays.userId, reviewDays.reviewDay], set: { next, extraNew: sql`${reviewDays.extraNew} + ${extraNew}` } });
        for (const cardId of clear) await tx.update(reviewDays).set({ practiced: dropPracticed(cardId, 'card') }).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        return true;
      });
    },
    async practiceState(userId, day) {
      const row = await dayRow(userId, day);
      return { next: row.next, practiced: row.practiced };
    },
    async practice(userId, day, answer, at, event) {
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        const [row] = await tx.select({ practiced: reviewDays.practiced }).from(reviewDays).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        if (!row || DONE.includes(row.practiced[answer.cardId]?.[answer.type] ?? '')) return false;
        await tx
          .update(reviewDays)
          .set({ practiced: setPracticed(answer.cardId, answer.type, answer.result), lastCheckCardId: answer.cardId, lastCheckAt: at, lastCheckId: answer.checkId })
          .where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        if (event) {
          const [card] = await tx.select({ last: cards.lastReviewedAt }).from(cards).where(eq(cards.id, answer.cardId));
          await tx.update(cards).set({ ...stateOf(event.after), lastReviewedAt: event.at }).where(eq(cards.id, answer.cardId));
          const before = { ...toState(event.before), lastReviewedAt: card?.last ? card.last.toISOString() : null };
          await tx.insert(reviewEvents).values({ userId, cardId: answer.cardId, kind: event.kind, reviewDay: event.day, before, after: toState(event.after), createdAt: event.at });
        }
        return true;
      });
    },
    async addNew(userId, day, count) {
      await db
        .insert(reviewDays)
        .values({ userId, reviewDay: day, extraNew: count })
        .onConflictDoUpdate({ target: [reviewDays.userId, reviewDays.reviewDay], set: { extraNew: sql`${reviewDays.extraNew} + ${count}` } });
    },
    async fill(userId, day, list) {
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        const [row] = await tx.select({ filled: reviewDays.filled }).from(reviewDays).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        if (row?.filled) return false;
        await tx.insert(reviewDays).values({ userId, reviewDay: day, filled: true }).onConflictDoUpdate({ target: [reviewDays.userId, reviewDays.reviewDay], set: { filled: true } });
        // A mark that is there stays (a word can have only one check of a type a day).
        for (const c of list) await tx.update(reviewDays).set({ practiced: setPracticed(c.cardId, c.type, 'later', true) }).where(and(eq(reviewDays.userId, userId), eq(reviewDays.reviewDay, day)));
        return true;
      });
    },
    async practiceLater(userId, day, cardId) {
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        const row = await dayRow(userId, day, tx);
        // The learner's very first round keeps its exactly 2 checks (round 2).
        if (!row.next && row.extraNew === 0) {
          const [before] = await tx.select({ id: reviewEvents.id }).from(reviewEvents).where(and(eq(reviewEvents.userId, userId), lt(reviewEvents.reviewDay, day), isNull(reviewEvents.undoneAt))).limit(1);
          if (!before) return null;
        }
        const [found] = await cardRows(tx).where(and(kept(userId), eq(cards.id, cardId), eq(cards.known, false)));
        if (!found) return null;
        const card = toCard(found);
        const checks = (await tx.select().from(quickChecks).where(eq(quickChecks.cardId, cardId)).orderBy(asc(quickChecks.createdAt), asc(quickChecks.id))).map(toCheck);
        // Build 12 (102): the checks that wait in the round take turns between the types.
        const check = practiceCheck(card, checks, row.practiced[cardId], row.gapFrom, crowded(row.practiced));
        if (!check) return null;
        await tx
          .insert(reviewDays)
          .values({ userId, reviewDay: day, practiced: { [cardId]: { [check.type]: 'later' } } })
          .onConflictDoUpdate({ target: [reviewDays.userId, reviewDays.reviewDay], set: { practiced: setPracticed(cardId, check.type, 'later', true) } });
        return { check, card };
      });
    },
    async widgetCardOpen(userId, now = new Date()) {
      const [row] = await db.select({ closedAt: users.widgetCardClosedAt, closes: users.widgetCardCloses, addedAt: users.widgetAddedAt }).from(users).where(eq(users.id, userId));
      if (!row) return true;
      return widgetCardOpenRule(row, now);
    },
    async closeWidgetCard(userId, now = new Date()) {
      // A row from before the count has closedAt set and 0 closes: that close counts as the first.
      await db
        .update(users)
        .set({ widgetCardClosedAt: now, widgetCardCloses: sql`case when ${users.widgetCardClosedAt} is not null and ${users.widgetCardCloses} = 0 then 2 else ${users.widgetCardCloses} + 1 end` })
        .where(eq(users.id, userId));
    },
    async nextNew(userId, now, count) {
      // The learner's review day is the one of their newest swipe (Kai's notice comes right after it): with it, the
      // words swiped today count, so "today's own new words" are only the ones still to do (2026-12-08 content check).
      const [last] = await db.select({ day: reviewEvents.reviewDay }).from(reviewEvents).where(and(eq(reviewEvents.userId, userId), isNull(reviewEvents.undoneAt))).orderBy(desc(reviewEvents.createdAt)).limit(1);
      const d = await day(userId, now, last ? { day: last.day, end: now } : undefined);
      const today = new Set([...d.fresh.map((c) => c.id), ...(d.next?.items ?? []).map((i) => i.cardId)]);
      const next = d.pool.filter((c) => !today.has(c.id) && !c.known).slice(0, count);
      if (next.length === 0) return [];
      const kinds = await db.select({ id: cards.id, kind: cards.kind }).from(cards).where(inArray(cards.id, next.map((c) => c.id)));
      return next.map((c) => ({ id: c.id, deckId: c.deckId, word: c.word, kind: kinds.find((k) => k.id === c.id)?.kind ?? null }));
    },
    async planWords(userId) {
      const rows = await db.select({ word: cards.word }).from(cards).innerJoin(decks, eq(cards.deckId, decks.id)).where(and(eq(decks.userId, userId), isNull(cards.removedAt)));
      return rows.map((r) => r.word);
    },
    async swapWord(userId, cardId, word, content, checks) {
      return db.transaction(async (tx) => {
        const [row] = await cardRows(tx).where(and(kept(userId), eq(cards.id, cardId), unseenSql, eq(cards.known, false), isNull(cards.lastReviewedAt)));
        if (!row) return false;
        const [met] = await tx.select({ id: reviewEvents.id }).from(reviewEvents).where(and(eq(reviewEvents.cardId, cardId), isNull(reviewEvents.undoneAt))).limit(1);
        if (met) return false;
        // The old picture and sound belong to the old word: the new ones are made after this (next-cards.ts).
        await tx
          .update(cards)
          .set({ word: word.text, kind: word.kind, translation: content.translation, example: content.example, exampleTranslation: content.exampleTranslation, meaning: content.meaning ?? null, pictureHint: content.pictureHint ?? null, pictureId: null, voiceId: null })
          .where(eq(cards.id, cardId));
        await tx.delete(quickChecks).where(eq(quickChecks.cardId, cardId));
        if (checks.length) await tx.insert(quickChecks).values(checks.map((c) => ({ ...c, cardId })));
        return true;
      });
    },
    async practiceV3(userId) {
      await db.update(users).set({ practiceV3: true }).where(and(eq(users.id, userId), eq(users.practiceV3, false)));
    },
    async widgetAdded(userId, now = new Date()) {
      await db.update(users).set({ widgetAddedAt: now }).where(and(eq(users.id, userId), isNull(users.widgetAddedAt)));
    },
  };
}
