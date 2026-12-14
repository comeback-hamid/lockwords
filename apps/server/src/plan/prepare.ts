import type { PicturesStore } from '../app.js';
import type { LearnerPlanStore } from '../db/plan.js';
import { drawDeckPictures, type PictureTodo } from '../decks/pictures.js';
import type { SheetMaker } from '../llm/deck-pictures.js';
import type { PlanTexts } from '../llm/plan-texts.js';
import { checkGapLevel, type GapJudge } from '../llm/gap-level.js';
import { buildChecks, checkFor, shortRights, type NewCheck, type QuickCheckMaker, type RawCheck } from '../llm/quick-checks.js';
import { checkContent, meaningFor, type CardContentMaker } from './card-content.js';
import { applyCardFixes, type CardChecker } from './card-check.js';
import { checkLevel, type LevelJudge } from './level.js';
import type { VoiceJobs } from '../voice/jobs.js';
import { optionsIn, type Learner } from './learner.js';
import { planNextPictures } from './pictures.js';
import { levelCode, type SkeletonDeck, type SkeletonItem } from './template.js';
import { logFailure } from '../log.js';

// Turning a skeleton deck into a ready one: every word gets its card content and two quick checks (two model calls,
// at the same time), then the deck's pictures (one image call). A failed try saves nothing.
// `texts`: the plan's sentence and deck names in the learner's own language (src/plan/texts.ts).
// `picturesLater`: plans one more try for pictures that failed (src/plan/pictures.ts).
// `voices`: the word sounds (stream G, src/voice/jobs.ts). Started as soon as the deck's words are known, and linked when
// its cards are saved; a deck never waits for them.
// `level`: the level judge (src/plan/level.ts). Every deck is judged when it is prepared, unless the plan already judged
// it (`levelDone`). `cardChecker`: a second model checks and fixes the cards before they are saved (src/plan/card-check.ts).
// Both were added after the live-plan test (Hamid, 2026-12-08): before, only the first 3 decks were judged and no card was checked.
// `gapJudge`: the level check of the gap sentences (src/llm/gap-level.ts, walkthrough 2026-12-08). A deck prepared ahead
// waits for it; the first deck of a new plan (`gapLater`, the learner waits on "Making your plan") is saved without its
// gap checks, and they are added right after their sentences are checked, in the background.
export type PrepareDeps = { gapJudge?: GapJudge; level?: LevelJudge; cardChecker?: CardChecker; plan: LearnerPlanStore; contentMaker: CardContentMaker; checkMaker: QuickCheckMaker; pictures?: PicturesStore; sheetMaker?: SheetMaker; now?: () => number; voices?: Pick<VoiceJobs, 'start'>; texts?: PlanTexts; picturesLater?: (deckId: string, afterMs: number) => void };

const twice = async <T>(run: () => Promise<T>): Promise<T> => run().catch(() => run());

// The words: content and quick checks. true = saved. The deck must be claimed (`preparing`) by the caller.
// `onContent` (faster-plan, 2026-12-12): called once the words have their content, before the card check, the short
// answers and the save. The first deck of a new plan starts its pictures there, so they are drawn while the rest is made.
export async function prepareWords(deps: PrepareDeps, userId: string, deckId: string, { levelDone = false, gapLater = false, onContent }: { levelDone?: boolean; gapLater?: boolean; onContent?: (items: PictureTodo[]) => void } = {}): Promise<boolean> {
  try {
    const [learner, found] = await Promise.all([deps.plan.learner(userId), deps.plan.words(userId, deckId)]);
    if (!learner || !found || found.cards.length === 0) return false;
    // Template decks were judged once, when the template was made (scripts/level-eval.ts): a plan made from a template
    // is not judged again here. Live plans (every plan on the real server since #208) are.
    if (!levelDone && deps.level) levelDone = !!(await deps.plan.status(userId))?.templateId;
    const { deck, swapped, moved, spares } = levelDone || !deps.level ? { deck: found, swapped: new Map<string, SkeletonItem>(), moved: false, spares: null } : await judgeLevel(deps.level, learner, found);
    const words = deck.cards.map((c) => ({ text: c.word, kind: c.kind }));
    // The word sounds are made now, while the content is written (2026-12-14: a card should rarely be without one);
    // the deck's own sound job after the save only links them.
    void deps.voices?.start({ language: learner.learningLanguage, words: words.map((w) => w.text) }).catch(() => {});
    const lang = optionsIn(levelCode(learner));
    // Build 18 (item 112): a right option longer than 5 words gets a short form, made while the checks are still written.
    const [{ content, shorts }, rawChecks] = await Promise.all([
      twice(async () => checkContent(words, await deps.contentMaker.content(learner, deck, words), meaningFor(learner)))
        .then((made) => {
          onContent?.(made.map((c, at) => ({ cardId: deck.cards[at]!.id, word: deck.cards[at]!.word, translation: c.translation, pictureHint: c.pictureHint ?? null })));
          return made;
        })
        .then((made) => checkCards(deps.cardChecker, learner, deck, words.map((w) => w.text), made, deckId))
        .then(async (content) => ({ content, shorts: await shortRights(deps.checkMaker, learner, content.map((c, at) => ({ word: deck.cards[at]!.word, translation: c.translation, meaning: c.meaning })), lang) })),
      // The checks are extra: a deck whose checks failed is still a deck. Its cards just have none.
      twice(() => deps.checkMaker.checks(learner, deck.cards.map((c) => ({ word: c.word })), lang))
        .catch((): RawCheck[] => [])
        .then((raw) => (deps.gapJudge && !gapLater ? checkGapLevel(deps.gapJudge, learner, raw) : raw)),
    ]);
    const checks: (NewCheck & { cardId: string })[] = [];
    for (const [at, card] of deck.cards.entries()) {
      const mine = content[at]!;
      const others = content.filter((_, i) => i !== at).map((c) => c.translation).sort(() => Math.random() - 0.5);
      for (const check of buildChecks({ word: card.word, translation: mine.translation, meaning: mine.meaning, short: shorts[at] }, checkFor(rawChecks, deck.cards, at), lang, others)) checks.push({ ...check, cardId: card.id });
    }
    const cards = content.map((c, at) => {
      const id = deck.cards[at]!.id, swap = swapped.get(id);
      return { ...c, cardId: id, ...(swap ? { word: swap.text, kind: swap.kind } : {}), ...(moved ? { position: at } : {}) };
    });
    // gapLater: the gap checks are held back until their sentences are checked, so none is shown unchecked.
    const later = !!deps.gapJudge && gapLater && !!deps.plan.addGapChecks;
    await deps.plan.saveWords(deckId, cards, later ? checks.filter((c) => c.type !== 'gap') : checks, !!(deps.pictures && deps.sheetMaker), spares ?? undefined);
    void deps.voices?.start({ deckId }).catch(() => {});
    if (later) void gapChecksLater(deps, deps.gapJudge!, learner, deck.cards, rawChecks, deckId);
    return true;
  } catch (error) {
    logFailure('prepare-deck', deckId, error);
    return false;
  }
}

type Found = NonNullable<Awaited<ReturnType<LearnerPlanStore['words']>>>;

// The level check of one deck, with the teacher check from A0 to B1 (theme traps; src/plan/level.ts). A too-easy word takes a spare (or the judge's harder word); a word with neither stays.
// The card keeps its row: only its word changes. A harder word that came in for a too-easy one moves to the end of the
// deck (Hamid, 2026-12-14): `moved`, and every card then gets its new place. Never throws (checkLevel never does).
async function judgeLevel(judge: LevelJudge, learner: Learner, found: Found) {
  const asDeck: SkeletonDeck = { title: found.title, situation: found.situation, items: found.cards.map((c) => ({ text: c.word, kind: (c.kind ?? 'word') as SkeletonItem['kind'], band: 'at_level' })), spares: (found.spares ?? []) as SkeletonDeck['spares'] };
  const { decks, report } = await checkLevel([asDeck], { language: learner.learningLanguage, from: levelCode(learner), knownWords: learner.knownWords, judge, teacher: true });
  const into = new Map(report.swapped.filter((s) => s.to).map((s) => [s.from, s] as const));
  const newItems = new Map(decks[0]!.items.map((i) => [i.text, i] as const));
  const swapped = new Map<string, SkeletonItem>();
  const toEnd = new Set<string>();
  const cards = found.cards.map((c) => {
    const swap = into.get(c.word), item = swap ? newItems.get(swap.to!) : undefined;
    if (!item) return c;
    swapped.set(c.id, item);
    if (swap!.atEnd) toEnd.add(c.id);
    return { ...c, word: item.text, kind: item.kind };
  });
  const ordered = [...cards.filter((c) => !toEnd.has(c.id)), ...cards.filter((c) => toEnd.has(c.id))];
  return { deck: { ...found, cards: ordered }, swapped, moved: toEnd.size > 0, spares: swapped.size ? (decks[0]!.spares ?? []).map((s) => ({ text: s.text, kind: s.kind })) : null };
}

// The card check. A failed or slow check keeps the cards as the writer made them.
async function checkCards<C extends Parameters<typeof applyCardFixes>[1][number]>(checker: CardChecker | undefined, learner: Parameters<CardChecker['check']>[0], deck: { title: string; situation: string | null }, words: string[], made: C[], deckId: string): Promise<C[]> {
  if (!checker) return made;
  try {
    const fixes = await checker.check(learner, deck, made.map((c, at) => ({ word: words[at]!, translation: c.translation, example: c.example, exampleTranslation: c.exampleTranslation, ...(c.meaning ? { meaning: c.meaning } : {}) })));
    return applyCardFixes(words, made, fixes);
  } catch (error) {
    logFailure('card-check', deckId, error);
    return made;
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

// The first deck's gap checks, added once their sentences are checked. Until then the deck has none: a round picks
// another check of the word (pick the meaning). A judge that fails keeps the sentences as written, as everywhere.
// Never throws.
async function gapChecksLater(deps: PrepareDeps, judge: GapJudge, learner: Parameters<GapJudge['check']>[0], cards: { id: string; word: string }[], raw: RawCheck[], deckId: string): Promise<void> {
  try {
    const fixed = await checkGapLevel(judge, learner, raw);
    const gaps = cards.flatMap((card, at) => buildChecks({ word: card.word, translation: '' }, checkFor(fixed, cards, at), 'native', []).filter((c) => c.type === 'gap').map((c) => ({ ...c, cardId: card.id })));
    if (gaps.length) await deps.plan.addGapChecks!(gaps);
  } catch (error) {
    logFailure('gap-level', deckId, error);
  }
}
