import { and, asc, eq, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';

import type { NewCheck } from '../llm/quick-checks.js';
import { infoOut, type WordInfo } from '../llm/word-info.js';
import type { CardContent } from '../plan/card-content.js';
import type { Learner } from '../plan/learner.js';
import { placeAfterInUse, type PlanRow } from '../plan/order.js';
import { OWN_PICTURE_TRIES, OWN_PICTURE_WAIT_MS } from '../plan/own-pictures.js';
import { PICTURE_TRIES, picturesWait, STALE_PICTURES_MS, type PictureTrigger } from '../plan/pictures.js';
import type { SkeletonDeck } from '../plan/template.js';
import type { createDb } from './client.js';
import { plantedSql } from './growth.js';
import { voicePath } from '../voice/store.js';
import { picturePath } from './pictures.js';
import { cardPictures, cards, decks, plans, profiles, quickChecks } from './schema.js';

// The learner's plan in the database (V2, src/plan/). The plan row holds the making status and the sentence;
// its decks are rows of `decks` with a `position`, their words rows of `cards`.
export const PLAN_STEPS = ['pick', 'tailor', 'check', 'level', 'first_deck', 'pictures'] as const;
// Round 3: 'level' (the level check, src/plan/level.ts). App builds before round 3 do not know it: GET /v1/plan/status
// sends it only to an app that asks for it (`?with=level`), src/plan/routes.ts.
export type PlanStep = (typeof PLAN_STEPS)[number];
export type PlanStatus = { state: 'making' | 'ready' | 'failed'; steps: PlanStep[]; sentence: string; sentenceNative: string | null; templateId: string | null };
export type PlanCardBack = { id: string; word: string; translation: string; meaning?: string; info?: WordInfo; example: string; exampleTranslation: string; picturePath?: string; voicePath?: string; stage: number; planted?: boolean };

export type LearnerPlanStore = {
  learner(userId: string): Promise<Learner | null>; // null = no profile yet
  status(userId: string): Promise<PlanStatus | null>;
  // Starts (or starts again after a failure, or after a try that died: "making" with no step for 15 minutes).
  // false = a plan is being made or is ready: nothing to do.
  begin(userId: string): Promise<boolean>;
  step(userId: string, step: PlanStep): Promise<void>;
  end(userId: string, state: 'ready' | 'failed'): Promise<void>;
  // Saves the checked skeleton as the learner's decks, in order. Returns the deck ids.
  saveSkeleton(userId: string, plan: { templateId: string | null; sentence: string; sentenceNative?: string | null; cefr: string; decks: SkeletonDeck[] }): Promise<string[]>;
  // The plan's texts in the learner's own language (src/plan/texts.ts). `claimTexts`: true for one caller a minute, so
  // many readers of the plan start one translation, and a failing model is not asked on every read.
  claimTexts(userId: string): Promise<boolean>;
  // A name is saved only for a deck that has none and still has the title it was made for.
  saveTexts(userId: string, texts: { sentenceNative: string | null; titles: { id: string; title: string; titleTranslation: string }[] }): Promise<void>;
  // Every deck the Decks tab shows, with what the order rules need. Own decks with no place yet get one first.
  decks(userId: string): Promise<PlanRow[]>;
  reorder(userId: string, deckIds: string[]): Promise<void>;
  learnedWords(userId: string): Promise<number>;
  // Preparation (src/plan/prepare.ts). `claim`: skeleton → preparing, true only for the one caller that moved it.
  // A deck whose last try started less than RETRY_AFTER_MS ago is not taken (a failed try waits, so a model that keeps
  // failing is not called on every look at the plan). A deck "preparing" for more than STALE_PREPARE_MS was left by a
  // job that died: it is taken again. `force` (the plan's own first deck): taken whatever its state and time.
  claim(deckId: string, force?: boolean): Promise<boolean>;
  release(deckId: string): Promise<void>; // preparing → skeleton (a failed try)
  words(userId: string, deckId: string): Promise<{ title: string; situation: string | null; spares?: { text: string; kind: string }[] | null; cards: { id: string; word: string; kind: string | null }[] } | null>;
  // `word`/`kind` on a card: the level check gave it another word (src/plan/prepare.ts). `spares`: the deck's spares left after that.
  // The first deck's gap checks, added after their sentences are checked (src/plan/prepare.ts gapChecksLater).
  addGapChecks?(checks: (NewCheck & { cardId: string })[]): Promise<void>;
  saveWords(deckId: string, content: (CardContent & { cardId: string; word?: string; kind?: string; position?: number })[], checks: (NewCheck & { cardId: string })[], pictures: boolean, spares?: { text: string; kind: string }[]): Promise<void>;
  finish(deckId: string): Promise<void>; // preparing → ready
  // Pictures that failed (src/plan/pictures.ts). `failedPictures`: the learner's decks to look at (failed, or "making"
  // for too long). `claimPictures`: failed → making, true only for the one caller that moved it and only when the
  // wait after the last run is over. `picturesState`: how the last run ended.
  // `wordsWithoutPicture`: single cards with no picture in ready decks (of the plan, or made with Kai) whose own picture
  // run ended well (a spare word, a swapped word) or has no run left, a few per look, in plan order.
  failedPictures(userId: string): Promise<string[]>;
  wordsWithoutPicture(userId: string): Promise<{ deckId: string; cardId: string }[]>;
  claimPictures(deckId: string, by: PictureTrigger): Promise<boolean>;
  picturesState(deckId: string): Promise<{ status: string; tries: number } | null>;
  // A deck's own picture (src/plan/own-pictures.ts). `ownPicturesTodo`: the learner's decks that have none and may be
  // drawn now (not a single-word deck, not a deck idea, tries left, the wait after the last try over).
  // `claimOwnPictures`: counts a try; gives back the decks this caller may draw, so two looks at once draw one sheet.
  // `saveOwnPictures`: a deck that got a picture meanwhile keeps it.
  ownPicturesTodo(userId: string): Promise<{ id: string; title: string; situation: string | null }[]>;
  claimOwnPictures(deckIds: string[]): Promise<string[]>;
  saveOwnPictures(pictures: { deckId: string; data: Buffer }[]): Promise<void>;
  card(userId: string, id: string): Promise<PlanCardBack | 'not_ready' | null>;
  // faster-plan part 2: the draft skeleton, made from the profile alone before the plan is asked for (src/plan/draft.ts).
  // `beginDraft`: true only for the one caller that should make it now: no plan was begun (or it failed), and there is
  // no draft of this key being made or ready (a draft "making" for DRAFT_STALE_MS was left by a job that died).
  // `saveDraft`: kept only while the row still has the same key; null = the draft failed.
  // Optional: older test doubles have none, and then there is no draft.
  beginDraft?(userId: string, key: string): Promise<boolean>;
  draft?(userId: string): Promise<Draft | null>;
  saveDraft?(userId: string, key: string, decks: SkeletonDeck[] | null): Promise<void>;
};
export type Draft = { state: 'making' | 'ready' | 'failed'; key: string; decks: SkeletonDeck[] | null };

type Db = ReturnType<typeof createDb>['db'];
export const RETRY_AFTER_MS = 10 * 60_000;
export const STALE_PREPARE_MS = 15 * 60_000;
// Single cards with no picture that one look at the plan starts again (`wordsWithoutPicture`): each is one image call.
export const HEAL_PER_LOOK = 10;
export const DRAFT_STALE_MS = 5 * 60_000;

export function createLearnerPlanStore(db: Db, clock: () => Date = () => new Date()): LearnerPlanStore {
  const live = (userId: string) => and(eq(decks.userId, userId), isNull(decks.removedAt));

  async function rows(userId: string): Promise<(PlanRow & { status: string })[]> {
    const [deckRows, cardRows] = await Promise.all([
      db.select().from(decks).where(live(userId)),
      db
        .select({ deckId: cards.deckId, stage: cards.stage, known: cards.known, planted: sql<boolean>`${plantedSql}`, reviewed: sql<boolean>`${cards.lastReviewedAt} is not null`, pictureId: cards.pictureId, word: cards.word })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(live(userId), isNull(cards.removedAt)))
        .orderBy(asc(cards.position)),
    ]);
    return deckRows
      // A deck idea Kai showed that was never made is not a deck yet.
      .filter((d) => d.planState || d.status !== 'proposed')
      .map((d) => {
        const mine = cardRows.filter((c) => c.deckId === d.id);
        return {
          id: d.id,
          title: d.title,
          titleTranslation: d.titleTranslation,
          kind: d.kind === 'random' ? ('random' as const) : d.planState ? ('plan' as const) : ('own' as const),
          state: (d.planState ?? (d.status === 'ready' ? 'ready' : 'preparing')) as PlanRow['state'],
          status: d.status,
          position: d.position,
          createdAt: d.createdAt,
          pictureId: mine.find((c) => c.pictureId)?.pictureId ?? null,
          ownPictureId: d.pictureId,
          words: mine.map((c) => c.word),
          cards: mine.map((c) => ({ stage: c.stage, known: c.known, planted: c.planted, reviewed: c.reviewed || c.planted || c.known })),
        };
      });
  }
  // Every transaction that writes several of one learner's deck rows takes the learner's lock first (the same lock as a
  // plan change, a chat turn and adding a word: src/db/plan-changes.ts), so two of them never wait on each other's rows.
  // Placing an own deck while the deck names were saved deadlocked, and the plan failed (found 2026-12-02).
  const lockDecks = (tx: Pick<Db, 'execute'>, userId: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
  // One statement after another: a transaction has one connection.
  const setOrder = async (tx: Pick<Db, 'update' | 'execute'>, userId: string, deckIds: string[]) => {
    await lockDecks(tx, userId);
    for (const [position, id] of deckIds.entries()) await tx.update(decks).set({ position }).where(and(eq(decks.id, id), eq(decks.userId, userId)));
  };

  // A deck whose own picture may be drawn now. A deck idea Kai only showed (no plan state, still "proposed") is not a deck yet.
  const drawable = () =>
    and(
      isNull(decks.pictureId),
      sql`${decks.kind} <> 'random'`,
      sql`(${decks.planState} is not null or ${decks.status} <> 'proposed')`,
      lt(decks.pictureTries, OWN_PICTURE_TRIES),
      or(isNull(decks.pictureTriedAt), lt(decks.pictureTriedAt, new Date(clock().getTime() - OWN_PICTURE_WAIT_MS))),
    );

  return {
    async learner(userId) {
      const [p] = await db.select().from(profiles).where(eq(profiles.userId, userId));
      if (!p) return null;
      return {
        learningLanguage: p.learningLanguage, nativeLanguage: p.nativeLanguage, level: p.level as Learner['level'], knownWords: p.knownWords, cefr: p.cefr,
        goal: p.goal as Learner['goal'], goalOther: p.goalOther, exam: p.exam, wordsPerDay: p.wordsPerDay, name: p.name,
        occupation: p.occupation, targetDate: p.targetDate, targetNote: p.targetNote, firstWords: p.firstWords, goalAnswer: p.goalAnswer, appLanguage: p.appLanguage,
      };
    },
    async status(userId) {
      const [row] = await db.select().from(plans).where(eq(plans.userId, userId));
      // A row with only a draft is not a plan yet (faster-plan part 2).
      return row && row.state !== 'draft' ? { state: row.state as PlanStatus['state'], steps: row.steps as PlanStep[], sentence: row.sentence, sentenceNative: row.sentenceNative, templateId: row.templateId } : null;
    },
    async begin(userId) {
      // One statement decides, so two taps make one plan.
      const started = await db
        .insert(plans)
        .values({ userId, state: 'making' })
        .onConflictDoUpdate({ target: plans.userId, set: { state: 'making', steps: [], updatedAt: new Date() }, setWhere: sql`${plans.state} in ('failed', 'draft') or (${plans.state} = 'making' and ${plans.updatedAt} < now() - interval '15 minutes')` })
        .returning({ userId: plans.userId });
      return started.length > 0;
    },
    async step(userId, step) {
      await db.update(plans).set({ steps: sql`array_append(array_remove(${plans.steps}, ${step}), ${step})`, updatedAt: new Date() }).where(eq(plans.userId, userId));
    },
    async end(userId, state) {
      await db.update(plans).set({ state, updatedAt: new Date() }).where(eq(plans.userId, userId));
    },
    async saveSkeleton(userId, plan) {
      return db.transaction(async (tx) => {
        await tx.update(plans).set({ templateId: plan.templateId, sentence: plan.sentence, sentenceNative: plan.sentenceNative ?? null, updatedAt: new Date() }).where(eq(plans.userId, userId));
        const ids: string[] = [];
        for (const [position, d] of plan.decks.entries()) {
          const [row] = await tx
            .insert(decks)
            .values({ userId, topic: d.title, title: d.title, titleTranslation: d.titleTranslation ?? null, reason: d.situation ?? '', cefr: plan.cefr, status: 'proposed', wordCount: d.items.length, planState: 'skeleton', position, situation: d.situation ?? null, spares: d.spares ?? [] })
            .returning({ id: decks.id });
          await tx.insert(cards).values(d.items.map((item, at) => ({ deckId: row!.id, position: at, word: item.text, translation: '', example: '', exampleTranslation: '', kind: item.kind, band: item.band })));
          ids.push(row!.id);
        }
        return ids;
      });
    },
    async claimTexts(userId) {
      const mine = await db
        .update(plans)
        .set({ textsTriedAt: new Date() })
        .where(and(eq(plans.userId, userId), sql`(${plans.textsTriedAt} is null or ${plans.textsTriedAt} < now() - interval '1 minute')`))
        .returning({ userId: plans.userId });
      return mine.length > 0;
    },
    async saveTexts(userId, texts) {
      await db.transaction(async (tx) => {
        await lockDecks(tx, userId);
        if (texts.sentenceNative) await tx.update(plans).set({ sentenceNative: texts.sentenceNative }).where(and(eq(plans.userId, userId), isNull(plans.sentenceNative)));
        for (const d of texts.titles)
          await tx.update(decks).set({ titleTranslation: d.titleTranslation }).where(and(eq(decks.id, d.id), eq(decks.userId, userId), eq(decks.title, d.title), isNull(decks.titleTranslation)));
      });
    },
    async decks(userId) {
      let all = await rows(userId);
      const unplaced = all.filter((d) => d.kind === 'own' && d.position == null).map((d) => d.id);
      if (unplaced.length && all.some((d) => d.kind === 'plan')) {
        await db.transaction((tx) => setOrder(tx, userId, placeAfterInUse(all, unplaced)));
        all = await rows(userId);
      }
      return all;
    },
    async reorder(userId, deckIds) {
      await db.transaction((tx) => setOrder(tx, userId, deckIds));
    },
    async learnedWords(userId) {
      // Words met at least once and still in the plan: planted (Got it, Hard, a good sentence; an undo makes the word
      // unseen again; a seed counts: item 107), not "Too easy", not removed. Counted from the cards, so V1 words and removed words come out right.
      const [row] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(live(userId), isNull(cards.removedAt), plantedSql, eq(cards.known, false)));
      return row?.n ?? 0;
    },
    async claim(deckId, force = false) {
      const now = clock();
      const before = (ms: number) => or(isNull(decks.prepareStartedAt), lt(decks.prepareStartedAt, new Date(now.getTime() - ms)));
      const free = force
        ? inArray(decks.planState, ['skeleton', 'preparing'])
        : or(and(eq(decks.planState, 'skeleton'), before(RETRY_AFTER_MS)), and(eq(decks.planState, 'preparing'), before(STALE_PREPARE_MS)));
      const moved = await db.update(decks).set({ planState: 'preparing', prepareStartedAt: now }).where(and(eq(decks.id, deckId), free, isNull(decks.removedAt))).returning({ id: decks.id });
      return moved.length > 0;
    },
    async release(deckId) {
      await db.update(decks).set({ planState: 'skeleton' }).where(and(eq(decks.id, deckId), eq(decks.planState, 'preparing')));
    },
    async words(userId, deckId) {
      const [deck] = await db.select({ title: decks.title, situation: decks.situation, spares: decks.spares }).from(decks).where(and(live(userId), eq(decks.id, deckId)));
      if (!deck) return null;
      const list = await db.select({ id: cards.id, word: cards.word, kind: cards.kind }).from(cards).where(and(eq(cards.deckId, deckId), isNull(cards.removedAt))).orderBy(asc(cards.position));
      return { ...deck, cards: list };
    },
    async saveWords(deckId, content, checks, pictures, spares) {
      // A deck's cards and quick checks land together or not at all. A second run replaces the checks, never doubles them.
      await db.transaction(async (tx) => {
        if (spares) await tx.update(decks).set({ spares }).where(eq(decks.id, deckId));
        // `position`: a word swapped for a harder one moved to the end of the deck (prepare.ts, 2026-12-14).
        for (const { cardId, word, kind, position, ...c } of content)
          await tx.update(cards).set({ ...(word ? { word, kind: kind ?? null } : {}), ...(position !== undefined ? { position } : {}), translation: c.translation, example: c.example, exampleTranslation: c.exampleTranslation, meaning: c.meaning ?? null, pictureHint: c.pictureHint ?? null, info: c.info ?? null }).where(and(eq(cards.id, cardId), eq(cards.deckId, deckId)));
        const ids = content.map((c) => c.cardId);
        if (ids.length) await tx.delete(quickChecks).where(inArray(quickChecks.cardId, ids));
        if (checks.length) await tx.insert(quickChecks).values(checks);
        if (pictures) await tx.update(decks).set({ picturesStatus: 'making', picturesTries: 1, picturesTriedAt: clock() }).where(eq(decks.id, deckId));
      });
    },
    async addGapChecks(checks) {
      // A second run replaces them, never doubles them.
      await db.transaction(async (tx) => {
        await tx.delete(quickChecks).where(and(inArray(quickChecks.cardId, checks.map((c) => c.cardId)), eq(quickChecks.type, 'gap')));
        await tx.insert(quickChecks).values(checks);
      });
    },
    async failedPictures(userId) {
      const stale = new Date(clock().getTime() - STALE_PICTURES_MS);
      const rows = await db
        .select({ id: decks.id })
        .from(decks)
        .where(and(live(userId), sql`${decks.kind} <> 'random'`, lt(decks.picturesTries, PICTURE_TRIES), or(eq(decks.picturesStatus, 'failed'), and(eq(decks.picturesStatus, 'making'), lt(decks.picturesTriedAt, stale)))));
      return rows.map((r) => r.id);
    },
    async wordsWithoutPicture(userId) {
      // A card with its content (a skeleton card and a spare word still being made have no translation yet) that the
      // learner can still meet (not "Too easy", not removed). A deck whose sheet failed or is being drawn is left to
      // the deck's own retry above, and "Random Words" decks to their backfill (scripts/word-pictures-backfill.ts).
      // Build 18 (item 124): a deck with no run left (all its tries failed, or the last one died) is healed here, card
      // by card: nothing else would ever draw it. A ready deck that is not of the plan (made with Kai) is healed too.
      const stale = new Date(clock().getTime() - STALE_PICTURES_MS);
      const gaveUp = and(gte(decks.picturesTries, PICTURE_TRIES), or(eq(decks.picturesStatus, 'failed'), and(eq(decks.picturesStatus, 'making'), lt(decks.picturesTriedAt, stale))));
      const readyDeck = or(eq(decks.planState, 'ready'), and(isNull(decks.planState), eq(decks.status, 'ready'), sql`${decks.kind} <> 'random'`));
      return db
        .select({ deckId: cards.deckId, cardId: cards.id })
        .from(cards)
        .innerJoin(decks, eq(cards.deckId, decks.id))
        .where(and(live(userId), readyDeck, or(eq(decks.picturesStatus, 'ready'), gaveUp), isNull(cards.removedAt), isNull(cards.pictureId), eq(cards.known, false), sql`${cards.translation} <> ''`))
        .orderBy(asc(decks.position), asc(cards.position))
        .limit(HEAL_PER_LOOK);
    },
    async claimPictures(deckId, by) {
      const now = clock();
      const [d] = await db.select({ status: decks.picturesStatus, tries: decks.picturesTries, triedAt: decks.picturesTriedAt }).from(decks).where(and(eq(decks.id, deckId), isNull(decks.removedAt)));
      if (!d) return false;
      const since = d.triedAt ? now.getTime() - d.triedAt.getTime() : Infinity;
      // A run that died is taken after STALE_PICTURES_MS; a failed one after its wait (longer each time, and an end).
      const wait = d.status === 'making' ? (d.tries < PICTURE_TRIES && d.triedAt ? STALE_PICTURES_MS : null) : d.status === 'failed' ? picturesWait(d.tries, by) : null;
      if (wait == null || since < wait) return false;
      // Only the caller who still sees the same run moves it, so two looks at once draw one sheet.
      const moved = await db
        .update(decks)
        .set({ picturesStatus: 'making', picturesTries: d.tries + 1, picturesTriedAt: now })
        .where(and(eq(decks.id, deckId), eq(decks.picturesStatus, d.status), eq(decks.picturesTries, d.tries)))
        .returning({ id: decks.id });
      return moved.length > 0;
    },
    async picturesState(deckId) {
      const [d] = await db.select({ status: decks.picturesStatus, tries: decks.picturesTries }).from(decks).where(eq(decks.id, deckId));
      return d ?? null;
    },
    async ownPicturesTodo(userId) {
      return db.select({ id: decks.id, title: decks.title, situation: decks.situation }).from(decks).where(and(live(userId), drawable())).orderBy(asc(decks.position), asc(decks.createdAt));
    },
    async claimOwnPictures(deckIds) {
      if (!deckIds.length) return [];
      const mine = await db
        .update(decks)
        .set({ pictureTries: sql`${decks.pictureTries} + 1`, pictureTriedAt: clock() })
        .where(and(inArray(decks.id, deckIds), isNull(decks.removedAt), drawable()))
        .returning({ id: decks.id });
      return mine.map((r) => r.id);
    },
    async saveOwnPictures(pictures) {
      for (const p of pictures)
        await db.transaction(async (tx) => {
          const [row] = await tx.insert(cardPictures).values({ data: p.data }).returning({ id: cardPictures.id });
          const set = await tx.update(decks).set({ pictureId: row!.id }).where(and(eq(decks.id, p.deckId), isNull(decks.pictureId))).returning({ id: decks.id });
          if (!set.length) await tx.delete(cardPictures).where(eq(cardPictures.id, row!.id));
        });
    },
    async finish(deckId) {
      // Ready for V1 readers too (the round reads status).
      await db.update(decks).set({ planState: 'ready', status: 'ready' }).where(and(eq(decks.id, deckId), eq(decks.planState, 'preparing')));
    },
    async beginDraft(userId, key) {
      // One statement decides, so two calls make one draft.
      const stale = new Date(clock().getTime() - DRAFT_STALE_MS);
      const started = await db
        .insert(plans)
        .values({ userId, state: 'draft', draftState: 'making', draftKey: key, draftStartedAt: clock() })
        .onConflictDoUpdate({
          target: plans.userId,
          set: { draft: null, draftState: 'making', draftKey: key, draftStartedAt: clock() },
          setWhere: sql`${plans.state} in ('draft', 'failed') and (${plans.draftState} is null or ${plans.draftState} = 'failed' or ${plans.draftKey} is distinct from ${key} or (${plans.draftState} = 'making' and ${plans.draftStartedAt} < ${stale}))`,
        })
        .returning({ userId: plans.userId });
      return started.length > 0;
    },
    async draft(userId) {
      const [row] = await db.select({ state: plans.draftState, key: plans.draftKey, decks: plans.draft }).from(plans).where(eq(plans.userId, userId));
      return row?.state && row.key ? { state: row.state as Draft['state'], key: row.key, decks: (row.decks as SkeletonDeck[] | null) ?? null } : null;
    },
    async saveDraft(userId, key, list) {
      await db
        .update(plans)
        .set({ draft: list, draftState: list ? 'ready' : 'failed' })
        .where(and(eq(plans.userId, userId), eq(plans.draftKey, key), eq(plans.draftState, 'making')));
    },
    async card(userId, id) {
      const [row] = await db.select({ card: cards }).from(cards).innerJoin(decks, eq(cards.deckId, decks.id)).where(and(live(userId), isNull(cards.removedAt), eq(cards.id, id)));
      if (!row) return null;
      const c = row.card;
      if (!c.translation) return 'not_ready';
      const path = picturePath(c.pictureId), voice = voicePath(c.voiceId);
      return { id: c.id, word: c.word, translation: c.translation, ...(c.meaning ? { meaning: c.meaning } : {}), ...(infoOut(c.info) ? { info: infoOut(c.info) } : {}), example: c.example, exampleTranslation: c.exampleTranslation, ...(path ? { picturePath: path } : {}), ...(voice ? { voicePath: voice } : {}), stage: c.stage, planted: c.plantedAt != null || c.stage > 0 };
    },
  };
}
