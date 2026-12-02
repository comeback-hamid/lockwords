import type { PicturesStore } from '../app.js';
import type { LearnerPlanStore } from '../db/plan.js';
import { drawDeckPictures } from '../decks/pictures.js';
import type { SheetMaker } from '../llm/deck-pictures.js';
import type { PlanTexts } from '../llm/plan-texts.js';
import { buildChecks, checkFor, type NewCheck, type QuickCheckMaker } from '../llm/quick-checks.js';
import { checkContent, meaningFor, type CardContentMaker } from './card-content.js';
import type { VoiceJobs } from '../voice/jobs.js';
import { optionsIn } from './learner.js';
import { planNextPictures } from './pictures.js';
import { levelCode } from './template.js';
import { logFailure } from '../log.js';

// Turning a skeleton deck into a ready one: every word gets its card content and two quick checks (two model calls,
// at the same time), then the deck's pictures (one image call). A failed try saves nothing.
// `texts`: the plan's sentence and deck names in the learner's own language (src/plan/texts.ts).
// `picturesLater`: plans one more try for pictures that failed (src/plan/pictures.ts).
// `voices`: the word sounds (stream G, src/voice/jobs.ts). Started when a deck's cards are saved; a deck never waits for them.
export type PrepareDeps = { plan: LearnerPlanStore; contentMaker: CardContentMaker; checkMaker: QuickCheckMaker; pictures?: PicturesStore; sheetMaker?: SheetMaker; now?: () => number; voices?: Pick<VoiceJobs, 'start'>; texts?: PlanTexts; picturesLater?: (deckId: string, afterMs: number) => void };

const twice = async <T>(run: () => Promise<T>): Promise<T> => run().catch(() => run());

// The words: content and quick checks. true = saved. The deck must be claimed (`preparing`) by the caller.
export async function prepareWords(deps: PrepareDeps, userId: string, deckId: string): Promise<boolean> {
  try {
    const [learner, deck] = await Promise.all([deps.plan.learner(userId), deps.plan.words(userId, deckId)]);
    if (!learner || !deck || deck.cards.length === 0) return false;
    const words = deck.cards.map((c) => ({ text: c.word, kind: c.kind }));
    const lang = optionsIn(levelCode(learner));
    const [content, rawChecks] = await Promise.all([
      twice(async () => checkContent(words, await deps.contentMaker.content(learner, deck, words), meaningFor(learner))),
      // The checks are extra: a deck whose checks failed is still a deck. Its cards just have none.
      twice(() => deps.checkMaker.checks(learner, deck.cards.map((c) => ({ word: c.word })), lang)).catch(() => []),
    ]);
    const checks: (NewCheck & { cardId: string })[] = [];
    for (const [at, card] of deck.cards.entries()) {
      const mine = content[at]!;
      const others = content.filter((_, i) => i !== at).map((c) => c.translation).sort(() => Math.random() - 0.5);
      for (const check of buildChecks({ word: card.word, translation: mine.translation, meaning: mine.meaning }, checkFor(rawChecks, deck.cards, at), lang, others)) checks.push({ ...check, cardId: card.id });
    }
    await deps.plan.saveWords(deckId, content.map((c, at) => ({ ...c, cardId: deck.cards[at]!.id })), checks, !!(deps.pictures && deps.sheetMaker));
    void deps.voices?.start({ deckId }).catch(() => {});
    return true;
  } catch (error) {
    logFailure('prepare-deck', deckId, error);
    return false;
  }
}

// The pictures (they never fail the deck), then the deck is ready.
export async function finishDeck(deps: PrepareDeps, deckId: string): Promise<void> {
  if (deps.pictures && deps.sheetMaker) await drawDeckPictures({ pictures: deps.pictures, sheetMaker: deps.sheetMaker, now: deps.now }, deckId);
  await deps.plan.finish(deckId);
  // Pictures that failed are drawn again later, by themselves. The deck is ready now.
  await planNextPictures(deps, deckId).catch(() => {});
}

// The whole job for one claimed deck. false = nothing was saved and the deck is a skeleton again.
export async function prepareDeck(deps: PrepareDeps, userId: string, deckId: string): Promise<boolean> {
  if (!(await prepareWords(deps, userId, deckId))) {
    await deps.plan.release(deckId);
    return false;
  }
  await finishDeck(deps, deckId);
  return true;
}
