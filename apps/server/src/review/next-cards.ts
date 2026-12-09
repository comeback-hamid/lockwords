import type { PgBoss } from 'pg-boss';

import type { LearnerPlanStore } from '../db/plan.js';
import type { WordPictureJobs } from '../decks/word-pictures.js';
import { checkSwaps, type NextWordsMaker, type Way } from '../llm/next-words.js';
import { buildChecks, shortRights, type QuickCheckMaker } from '../llm/quick-checks.js';
import { logFailure } from '../log.js';
import { checkContent, meaningFor, type CardContentMaker } from '../plan/card-content.js';
import { optionsIn } from '../plan/learner.js';
import { levelCode } from '../plan/template.js';
import type { VoiceJobs } from '../voice/jobs.js';
import type { ReviewStore } from './store.js';

// V3 batch 0 (Hamid, 2026-12-08, feedback F 23–25; docs/product.md 7.2): "too easy" / "too hard" changes only the next
// 10 cards, never the plan. Kai's notice (src/kai/notice.ts, session b0-kai) calls `adjust` when the learner's notice
// starts watching: 'harder' after "too easy", 'easier' after "too hard". The next 10 new words the learner has not met
// get one easier or harder word each, for the same deck and situation. A card keeps its place in its deck; its new
// content and checks are made first and saved with the new word in one go, so a failed try changes nothing. Then its
// picture and sound are made again. Decks, titles, order and the plan's sentence never change.
export const NEXT_CARDS = 10;

export type NextCardsDeps = {
  plan: Pick<LearnerPlanStore, 'learner' | 'words'>;
  cards: Pick<ReviewStore, 'nextNew' | 'planWords' | 'swapWord'>;
  wordsMaker: NextWordsMaker;
  contentMaker: CardContentMaker;
  checkMaker: QuickCheckMaker;
  wordPictures?: Pick<WordPictureJobs, 'start'>;
  voices?: Pick<VoiceJobs, 'start'>;
  now?: () => Date;
};
// `adjust` never throws and never waits for the models (it hands the work to a job). `idle`: the inline runner only.
export type NextCards = { adjust(userId: string, way: Way): Promise<void>; idle?(): Promise<void> };

const twice = async <T>(run: () => Promise<T>): Promise<T> => run().catch(() => run());

// The work. Returns how many cards got a new word. Never throws.
export async function adjustNext(deps: NextCardsDeps, userId: string, way: Way): Promise<number> {
  try {
    const learner = await deps.plan.learner(userId);
    if (!learner) return 0;
    const next = await deps.cards.nextNew(userId, deps.now ? deps.now() : new Date(), NEXT_CARDS);
    if (next.length === 0) return 0;
    const decks = new Map<string, { title: string; situation: string | null; cards: { id: string; word: string; kind: string | null }[] }>();
    for (const deckId of new Set(next.map((c) => c.deckId))) {
      const deck = await deps.plan.words(userId, deckId);
      if (deck) decks.set(deckId, deck);
    }
    const words = next.filter((c) => decks.has(c.deckId)).map((c) => ({ ...c, deck: decks.get(c.deckId)!.title, situation: decks.get(c.deckId)!.situation }));
    const taken = await deps.cards.planWords(userId);
    const swaps = checkSwaps(words, await twice(() => deps.wordsMaker.swaps(learner, way, words, taken)), taken, learner);
    const lang = optionsIn(levelCode(learner));
    let done = 0;
    // One deck at a time: the content maker writes for a deck and its situation.
    for (const [deckId, deck] of decks) {
      const mine = swaps.flatMap((s) => {
        const card = words.find((w) => w.word === s.from && w.deckId === deckId);
        return card ? [{ card, swap: s }] : [];
      });
      if (mine.length === 0) continue;
      const items = mine.map((m) => ({ text: m.swap.text, kind: m.swap.kind }));
      const [content, raw] = await Promise.all([
        twice(async () => checkContent(items, await deps.contentMaker.content(learner, deck, items), meaningFor(learner))),
        twice(() => deps.checkMaker.checks(learner, items.map((i) => ({ word: i.text })), lang)).catch(() => []),
      ]);
      const others = content.map((c) => c.translation);
      const shorts = await shortRights(deps.checkMaker, learner, content.map((c, i) => ({ word: mine[i]!.swap.text, translation: c.translation, meaning: c.meaning })), lang); // item 112
      for (const [i, { card, swap }] of mine.entries()) {
        const c = content[i]!;
        const checks = buildChecks({ word: swap.text, translation: c.translation, meaning: c.meaning, short: shorts[i] }, raw[i], lang, others.filter((o) => o !== c.translation));
        if (!(await deps.cards.swapWord(userId, card.id, swap, c, checks))) continue;
        done++;
        await deps.wordPictures?.start(deckId, card.id).catch(() => {});
        await deps.voices?.start({ cardId: card.id }).catch(() => {});
      }
    }
    return done;
  } catch (error) {
    logFailure('next-cards', userId, error);
    return 0;
  }
}

// No queue (tests and local runs): the work runs in this process, after `adjust` returns.
export function inlineNextCards(deps: NextCardsDeps): NextCards {
  let working: Promise<unknown> = Promise.resolve();
  return {
    async adjust(userId, way) {
      working = working.then(() => adjustNext(deps, userId, way));
    },
    idle: () => working.then(() => {}),
  };
}

export const NEXT_CARDS_QUEUE = 'next-cards';

// The real queue (pg-boss). One try more on a failure; a learner never waits for it.
export async function createQueuedNextCards(boss: PgBoss, deps: NextCardsDeps): Promise<NextCards> {
  await boss.createQueue(NEXT_CARDS_QUEUE);
  await boss.work<{ userId: string; way: Way }>(NEXT_CARDS_QUEUE, { pollingIntervalSeconds: 1, batchSize: 2 }, async (jobs) => {
    await Promise.all(jobs.map((job) => adjustNext(deps, job.data.userId, job.data.way)));
  });
  return {
    async adjust(userId, way) {
      await boss.send(NEXT_CARDS_QUEUE, { userId, way }, { retryLimit: 1, expireInSeconds: 600 }).catch((error) => logFailure('next-cards', userId, error));
    },
  };
}
