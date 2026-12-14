import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';

import { toChatDecks } from '../kai/abilities/decks.js';
import { toCard } from '../kai/abilities/plan.js';
import { STALE_MS } from './plan-changes.js';
import { nextRandomDeckTitle } from '../decks/random-words.js';
import { OPENING_GAP_MS, type KaiMessage, type KaiStore, type TalkSource } from '../kai/chat.js';
import type { createDb } from './client.js';
import { plantedSql, unseenSql } from './growth.js';
import { readMemory, readNotesAbout } from './kai-memory.js';
import { cards, decks, kaiEvents, kaiMessages, kaiNotes, kaiOpeners, planChanges, profiles, reviewEvents } from './schema.js';
import { reviewDay } from '../review/day.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// The chat's order, newest first: by time, then by the order the rows were saved in. Never by time and `position`
// alone: `position` starts at 0 in every turn, so two turns with the same time were read back mixed.
const newestFirst = [desc(kaiMessages.createdAt), desc(kaiMessages.seq)] as const;

// `clock`: only for how old a running plan change is (tests pass their own).
export function createKaiStore(db: ReturnType<typeof createDb>['db'], clock: () => Date = () => new Date()): KaiStore {
  type Row = typeof kaiMessages.$inferSelect;
  // Rows → messages. A word card also says which Random Words deck takes it now (or took it) and what happened to it.
  const toMessages = async (reader: Pick<typeof db, 'select'>, userId: string, rows: Row[]): Promise<KaiMessage[]> => {
    const next = rows.some((r) => (r.word && !r.word.result) || r.words?.some((w) => !w.result)) ? await nextRandomDeckTitle(reader, userId) : { title: '', label: '' };
    // Round 5 (the Kai tab): the opener a line ends, and the word a line asks a sentence with.
    const openerIds = [...new Set(rows.flatMap((r) => (r.openerId ? [r.openerId] : [])))];
    // Build 12 (95): the card a line is about (the word chip under it).
    const cardIds = [...new Set(rows.flatMap((r) => [r.sentenceCardId, r.cardId].filter((id): id is string => id !== null)))];
    const [openers, asked] = await Promise.all([
      openerIds.length ? reader.select({ id: kaiOpeners.id, kind: kaiOpeners.kind }).from(kaiOpeners).where(and(eq(kaiOpeners.userId, userId), inArray(kaiOpeners.id, openerIds))) : [],
      cardIds.length ? reader.select({ id: cards.id, word: cards.word, translation: cards.translation, stage: cards.stage }).from(cards).where(inArray(cards.id, cardIds)) : [],
    ]);
    type SavedWord = NonNullable<Row['word']>;
    const shown = ({ result, ...word }: SavedWord) => ({ ...word, addTo: result?.deckTitle ?? next.title, addToLabel: result?.deckLabel ?? result?.deckTitle ?? next.label, added: result ? !result.already : false, already: result?.already ?? false });
    return rows.map((r) => {
      const opener = openers.find((o) => o.id === r.openerId);
      const card = asked.find((c) => c.id === r.sentenceCardId);
      const about = asked.find((c) => c.id === r.cardId);
      return {
        ...toMessage(r),
        ...(opener ? { opener: { id: opener.id, kind: opener.kind } } : {}),
        ...(card ? { sentence: { cardId: card.id, word: card.word } } : {}),
        ...(about ? { card: { cardId: about.id, word: about.word, translation: about.translation, stage: about.stage } } : {}),
        ...(r.word ? { word: shown(r.word) } : {}),
        ...(r.words?.length ? { words: r.words.map(shown) } : {}),
      };
    });
  };
  // Ability "decks": the deck cards under each line. `current` = the user's newest line that has decks.
  async function withDecks(tx: Pick<typeof db, 'select'>, userId: string, rows: Row[]): Promise<KaiMessage[]> {
    const messages = await toMessages(tx, userId, rows);
    const ids = rows.flatMap((r) => r.deckIds);
    if (ids.length === 0) return withChanges(tx, userId, rows, messages);
    const [found, [newest]] = await Promise.all([
      tx.select().from(decks).where(and(eq(decks.userId, userId), inArray(decks.id, ids), isNull(decks.removedAt))), // a removed deck is left out of the chat
      tx
        .select({ id: kaiMessages.id })
        .from(kaiMessages)
        .where(and(eq(kaiMessages.userId, userId), sql`cardinality(${kaiMessages.deckIds}) > 0`))
        .orderBy(...newestFirst)
        .limit(1),
    ]);
    const byId = new Map(found.map((d) => [d.id, d]));
    return withChanges(tx, userId, rows, rows.map((r, i) => (r.deckIds.length ? { ...messages[i]!, decks: toChatDecks(r.deckIds, byId, r.id === newest?.id) } : messages[i]!)));
  }
  // Ability "plan": the line that started a change says how the change is doing; the line that ended it carries the card.
  async function withChanges(tx: Pick<typeof db, 'select'>, userId: string, rows: Row[], messages: KaiMessage[]): Promise<KaiMessage[]> {
    const ids = [...new Set(rows.flatMap((r) => [r.planChangeId, r.planChangedId]).filter((id): id is string => id !== null))];
    if (ids.length === 0) return messages;
    const [found, told] = await Promise.all([
      tx.select().from(planChanges).where(and(eq(planChanges.userId, userId), inArray(planChanges.id, ids))),
      tx.select({ id: kaiMessages.planChangedId }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), inArray(kaiMessages.planChangedId, ids))),
    ]);
    const stateOf = (c: (typeof found)[number]) => (c.state === 'working' && clock().getTime() - c.createdAt.getTime() > STALE_MS ? 'failed' : (c.state as 'working' | 'done' | 'failed'));
    return rows.map((r, i) => {
      const started = found.find((c) => c.id === r.planChangeId);
      const ended = found.find((c) => c.id === r.planChangedId);
      const endState = ended ? stateOf(ended) : 'working';
      return {
        ...messages[i]!,
        ...(started ? { planChange: { id: started.id, state: stateOf(started), told: told.some((t) => t.id === started.id) } } : {}),
        ...(ended && endState !== 'working' ? { planChanged: toCard(endState, ended.summary) } : {}),
      };
    });
  }
  const toMessage = (r: Row): KaiMessage => ({
    id: r.id,
    from: r.role === 'user' ? 'user' : 'kai',
    text: r.text,
    translation: r.translation,
    options: r.options,
    opening: r.opening,
    createdAt: r.createdAt,
    ...(r.choices ? { choices: r.choices } : {}),
    ...(r.source === 'onboarding' || r.source === 'card' || r.source === 'notice' ? { source: r.source } : {}),
  });
  // What a new row has when nothing special is on it.
  const PLAIN = { deckIds: [] as string[], readyDeckId: null as string | null, picturesDeckId: null as string | null, choices: null as KaiMessage['choices'] | null, planChangeId: null as string | null, planChangedId: null as string | null, sentenceCardId: null as string | null, quizCardId: null as string | null, words: null as Row['words'], source: null as TalkSource | null, cardId: null as string | null };
  return {
    async messages(userId, limit) {
      const rows = await db.select().from(kaiMessages).where(eq(kaiMessages.userId, userId)).orderBy(...newestFirst).limit(limit);
      return withDecks(db, userId, rows.reverse());
    },
    async byIds(userId, ids) {
      if (ids.length === 0) return [];
      const rows = await db.select().from(kaiMessages).where(and(eq(kaiMessages.userId, userId), inArray(kaiMessages.id, ids))).orderBy(asc(kaiMessages.createdAt), asc(kaiMessages.seq));
      return withDecks(db, userId, rows);
    },
    async older(userId, before, limit) {
      const [at] = await db.select({ createdAt: kaiMessages.createdAt, seq: kaiMessages.seq }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.id, before)));
      if (!at) return null;
      // Lines of one turn share a time, and two turns can: `seq` says which was saved first.
      const earlier = or(lt(kaiMessages.createdAt, at.createdAt), and(eq(kaiMessages.createdAt, at.createdAt), lt(kaiMessages.seq, at.seq)));
      const rows = await db.select().from(kaiMessages).where(and(eq(kaiMessages.userId, userId), earlier)).orderBy(...newestFirst).limit(limit);
      return withDecks(db, userId, rows.reverse());
    },
    async lastOpeningAt(userId) {
      const [row] = await db
        .select({ at: kaiMessages.createdAt })
        .from(kaiMessages)
        .where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.opening, true)))
        .orderBy(desc(kaiMessages.createdAt))
        .limit(1);
      return row?.at ?? null;
    },
    async userTurnsSince(userId, since) {
      const [row] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(kaiMessages)
        .where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.role, 'user'), gte(kaiMessages.createdAt, since)));
      return row?.n ?? 0;
    },
    async notes(userId) {
      const rows = await db.select({ text: kaiNotes.text }).from(kaiNotes).where(eq(kaiNotes.userId, userId)).orderBy(asc(kaiNotes.createdAt), asc(kaiNotes.id));
      return rows.map((r) => r.text);
    },
    notesAbout: (userId, text) => readNotesAbout(db, userId, text),
    async facts(userId, now, zone) {
      // Cards the learner can meet in Review: ready decks, not marked "I know it".
      const ready = and(eq(decks.userId, userId), eq(decks.status, 'ready'), isNull(decks.removedAt), isNull(cards.removedAt)); // removed cards and decks do not count
      const live = and(ready, eq(cards.known, false));
      const mine = () => db.select({ n: sql<number>`count(*)::int` }).from(cards).innerJoin(decks, eq(cards.deckId, decks.id));
      const [[p], [total], [reviewed], [due], [fresh], sample, memory] = await Promise.all([
        db.select({ name: profiles.name, on: profiles.kaiTranslationOn }).from(profiles).where(eq(profiles.userId, userId)),
        mine().where(live),
        // "I know it" is practice too, so known cards count here.
        mine().where(and(ready, gt(cards.lastReviewedAt, new Date(now.getTime() - DAY_MS)), lte(cards.lastReviewedAt, now))),
        mine().where(and(live, plantedSql, lte(cards.dueAt, now))),
        mine().where(and(live, unseenSql)),
        db
          .select({ word: cards.word, translation: cards.translation })
          .from(cards)
          .innerJoin(decks, eq(cards.deckId, decks.id))
          .where(live)
          .orderBy(desc(cards.hard), desc(cards.createdAt), asc(cards.position))
          .limit(10),
        // Build 12 (95): what Kai remembers. A failed read costs only the memory, never the turn.
        readMemory(db, userId, now).catch(() => undefined),
      ]);
      // Content test 2026-12-10: practice by the learner's own review day, so Kai says "yesterday" only when it was.
      const today = reviewDay(now, zone).day;
      const dayBefore = new Date(Date.parse(`${today}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);
      const byDay = await db
        .select({ day: reviewEvents.reviewDay, n: sql<number>`count(distinct ${reviewEvents.cardId})::int` })
        .from(reviewEvents)
        .where(and(eq(reviewEvents.userId, userId), isNull(reviewEvents.undoneAt), inArray(reviewEvents.reviewDay, [today, dayBefore])))
        .groupBy(reviewEvents.reviewDay);
      const onDay = (d: string) => byDay.find((r) => String(r.day) === d)?.n ?? 0;
      // Ability "decks": the newest topics the learner has, and the ideas that were only offered.
      const topics = (status: 'made' | 'offered') =>
        db
          .select({ topic: decks.topic })
          .from(decks)
          .where(and(eq(decks.userId, userId), isNull(decks.removedAt), status === 'made' ? inArray(decks.status, ['ready', 'generating']) : eq(decks.status, 'proposed')))
          .orderBy(desc(decks.createdAt))
          .limit(status === 'made' ? 30 : 15);
      const [made, offered] = await Promise.all([topics('made'), topics('offered')]);
      const deckFacts = { newWordsLeft: fresh?.n ?? 0, topics: made.map((d) => d.topic), offered: offered.map((d) => d.topic) };
      return { name: p?.name ?? null, translationOn: p?.on ?? null, decks: deckFacts, ...(memory ? { memory } : {}), words: { total: total?.n ?? 0, reviewedLastDay: reviewed?.n ?? 0, reviewedToday: onDay(today), reviewedDayBefore: onDay(dayBefore), dueNow: (due?.n ?? 0) + (fresh?.n ?? 0), sample } }; // what Review shows today: due cards plus the new ones of a round
    },
    async setTranslation(userId, on) {
      const rows = await db.update(profiles).set({ kaiTranslationOn: on }).where(eq(profiles.userId, userId)).returning({ id: profiles.userId });
      return rows.length > 0;
    },
    async saidReady(userId, deckId) {
      const [row] = await db.select({ id: kaiMessages.id }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.readyDeckId, deckId))).limit(1);
      return row !== undefined;
    },
    async saidPictures(userId, deckId) {
      const [row] = await db.select({ id: kaiMessages.id }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.picturesDeckId, deckId))).limit(1);
      return row !== undefined;
    },
    async saidChanged(userId, changeId) {
      const [row] = await db.select({ id: kaiMessages.id }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.planChangedId, changeId))).limit(1);
      return row !== undefined;
    },
    async menu(userId) {
      const rows = await db
        .select({ choices: kaiMessages.choices })
        .from(kaiMessages)
        .where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.opening, true), sql`jsonb_array_length(coalesce(${kaiMessages.choices}, '[]'::jsonb)) = 4`))
        .orderBy(...newestFirst)
        .limit(1);
      return rows[0]?.choices ?? null;
    },
    async addTurn(userId, turn, now) {
      // The learner's message, Kai's lines and the notes land together or not at all.
      return db.transaction(async (tx) => {
        // One turn at a time per user: two requests at once cannot both open the chat or save the same note twice.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        if (turn.opening) {
          const [last] = await tx
            .select({ at: kaiMessages.createdAt })
            .from(kaiMessages)
            .where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.opening, true)))
            .orderBy(desc(kaiMessages.createdAt))
            .limit(1);
          if (last && now.getTime() - last.at.getTime() < OPENING_GAP_MS) return { userMessage: null, messages: [] };
        }
        if (turn.readyDeckId) {
          // Two "ready" events at once: Kai says it once.
          const [said] = await tx.select({ id: kaiMessages.id }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.readyDeckId, turn.readyDeckId))).limit(1);
          if (said) return { userMessage: null, messages: [] };
        }
        if (turn.picturesDeckId) {
          const [said] = await tx.select({ id: kaiMessages.id }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.picturesDeckId, turn.picturesDeckId))).limit(1);
          if (said) return { userMessage: null, messages: [] };
        }
        if (turn.planChangedId) {
          const [said] = await tx.select({ id: kaiMessages.id }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.planChangedId, turn.planChangedId))).limit(1);
          if (said) return { userMessage: null, messages: [] };
        }
        // A plan change starts with this turn. One at a time: a second request while one runs starts nothing.
        let planChangeId: string | null = null;
        if (turn.planChange) {
          const running = await tx.select({ createdAt: planChanges.createdAt }).from(planChanges).where(and(eq(planChanges.userId, userId), eq(planChanges.state, 'working')));
          if (!running.some((c) => now.getTime() - c.createdAt.getTime() <= STALE_MS)) {
            const [row] = await tx.insert(planChanges).values({ userId, request: turn.planChange.request, createdAt: now, updatedAt: now }).returning({ id: planChanges.id });
            planChangeId = row!.id;
          }
        }
        // Deck ideas become proposed decks, in the order Kai gave them.
        const ideas = turn.decks?.ideas ?? [];
        const deckIds: string[] = [];
        for (const d of ideas) {
          const [row] = await tx.insert(decks).values({ userId, topic: d.topic, title: d.title, titleTranslation: d.titleTranslation, reason: d.reason, cefr: turn.decks!.cefr, wordCount: d.wordCount, createdAt: now }).returning({ id: decks.id });
          deckIds.push(row!.id);
        }
        const saved = new Set((await tx.select({ text: kaiNotes.text }).from(kaiNotes).where(eq(kaiNotes.userId, userId))).map((n) => n.text));
        const notesToAdd = turn.notes.add.filter((n) => !saved.has(n));
        const values = [
          ...(turn.asked && turn.user !== null ? [{ role: 'kai', text: turn.asked.text, translation: turn.asked.translation, options: [] as string[], word: null }] : []),
          ...(turn.user === null ? [] : [{ role: 'user', text: turn.user, translation: null as string | null, options: [] as string[], word: null }]),
          ...turn.kai.map((l, i) => ({ role: 'kai', text: l.text, translation: l.translation as string | null, options: i === turn.kai.length - 1 ? turn.options : [], word: i === turn.kai.length - 1 ? (turn.word ?? null) : null })),
        ].map((v, position) => ({ ...v, userId, position, opening: turn.opening, createdAt: now, ...PLAIN }));
        // Kai's fixed question: the card it is about, and the place it was said in (build 12, 95).
        if (turn.asked && turn.user !== null) {
          values[0]!.cardId = turn.asked.cardId ?? null;
          values[0]!.source = turn.asked.source ?? (turn.asked.cardId ? 'card' : null);
        }
        // Kai's last line carries the turn's deck cards and the "ready" mark.
        const last = values.at(-1)!;
        last.deckIds = deckIds;
        // "The pictures are ready": the deck card goes with Kai's first line of the turn (the app draws it above that line and
        // shows a deck's card once, at its newest place), so the card to tap is next to the words that say so.
        if (turn.picturesDeckId) values.find((v) => v.role === 'kai')!.deckIds = [turn.picturesDeckId];
        last.readyDeckId = turn.readyDeckId ?? null;
        last.picturesDeckId = turn.picturesDeckId ?? null;
        if (last.role === 'kai' && turn.choices?.length) last.choices = turn.choices;
        last.planChangeId = planChangeId;
        last.sentenceCardId = turn.sentenceCardId ?? null;
        last.quizCardId = turn.quizCardId ?? null;
        if (last.role === 'kai' && turn.words?.length) last.words = turn.words;
        // "I changed your plan": the card goes under Kai's first line of the turn (Figma K5).
        if (turn.planChangedId) values.find((v) => v.role === 'kai')!.planChangedId = turn.planChangedId;
        const rows = await withDecks(tx, userId, (await tx.insert(kaiMessages).values(values).returning()).sort((a, b) => a.seq - b.seq));
        if (turn.notes.drop > 0) {
          const oldest = await tx.select({ id: kaiNotes.id }).from(kaiNotes).where(eq(kaiNotes.userId, userId)).orderBy(asc(kaiNotes.createdAt), asc(kaiNotes.id)).limit(turn.notes.drop);
          if (oldest.length) await tx.delete(kaiNotes).where(inArray(kaiNotes.id, oldest.map((o) => o.id)));
        }
        // One millisecond apart, so "oldest first" is the order they were said in.
        if (notesToAdd.length) await tx.insert(kaiNotes).values(notesToAdd.map((text, i) => ({ userId, text, createdAt: new Date(now.getTime() + i) })));
        // A teaching moment Kai brought up in a talk (build 12, 94): counted like the opener's, so it is not taught again soon.
        if (turn.taught) await tx.insert(kaiEvents).values({ userId, name: 'taught', details: { what: turn.taught, by: 'kai' }, createdAt: now });
        // Kai's fixed question (round 5) is saved before the learner's line; the answer has only what came after it.
        const at = turn.user === null ? -1 : turn.asked ? 1 : 0;
        return { userMessage: at < 0 ? null : rows[at]!, messages: rows.slice(at + 1) };
      });
    },
    async addTalk(userId, talk, now) {
      if (talk.lines.length === 0) return [];
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        if (talk.once) {
          const [have] = await tx.select({ id: kaiMessages.id }).from(kaiMessages).where(and(eq(kaiMessages.userId, userId), eq(kaiMessages.source, talk.source))).limit(1);
          if (have) return [];
        }
        // Kai's line that opens the talk is said once: not when the newest line is about that card, and with no card
        // not when it is one of the newest lines already.
        let opens = false;
        if (talk.opens) {
          const newest = await tx.select({ role: kaiMessages.role, text: kaiMessages.text, cardId: kaiMessages.cardId }).from(kaiMessages).where(eq(kaiMessages.userId, userId)).orderBy(...newestFirst).limit(20);
          opens = talk.cardId ? newest[0]?.cardId !== talk.cardId : !newest.some((m) => m.role === 'kai' && m.text === talk.opens!.text);
        }
        const lines = [...(opens ? [{ from: 'kai' as const, ...talk.opens! }] : []), ...talk.lines];
        const values = lines.map((l, position) => ({ userId, role: l.from, text: l.text, translation: l.from === 'kai' ? (l.translation ?? null) : null, options: [] as string[], word: null, position, opening: false, createdAt: now, ...PLAIN, source: talk.source, cardId: talk.cardId ?? null }));
        return toMessages(tx, userId, (await tx.insert(kaiMessages).values(values).returning()).sort((a, b) => a.seq - b.seq));
      });
    },
  };
}
