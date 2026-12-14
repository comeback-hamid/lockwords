import { expect, test } from 'vitest';

import type { LearnerPlanStore } from '../../src/db/plan.js';
import type { Learner } from '../../src/plan/learner.js';
import { applyCardFixes, claudeCardChecker, type CardChecker } from '../../src/plan/card-check.js';
import type { LevelJudge } from '../../src/plan/level.js';
import { JUDGE_MODEL } from '../../src/plan/model.js';
import { prepareWords } from '../../src/plan/prepare.js';

// Live plans (Hamid, 2026-12-08, after docs/v2/template-vs-live-2026-12-08.md): every deck is checked before the learner
// sees it, not only the first three. 1. The level judge looks at the deck's words when the deck is prepared (a too-easy
// word takes a spare). 2. A second model, from another company than the writer, checks every card (translation,
// example, meaning) and fixes the ones with a real mistake. A check that fails or is slow never stops the deck.

const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 2500, cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'Elif', occupation: 'nurse', targetDate: null, targetNote: null, firstWords: null };

function fakeStore() {
  const saved: { content: { cardId: string; word?: string; kind?: string; position?: number; translation: string; example: string }[]; spares?: { text: string; kind: string }[] }[] = [];
  const plan = {
    learner: async () => learner,
    status: async () => ({ templateId: null }),
    words: async () => ({
      title: 'On the ward',
      situation: 'Talking with patients',
      cards: [
        { id: 'c1', word: 'hello', kind: 'word' },
        { id: 'c2', word: 'pain relief', kind: 'collocation' },
      ],
      spares: [{ text: 'bedside manner', kind: 'collocation' }, { text: 'discharge summary', kind: 'collocation' }],
    }),
    saveWords: async (_deckId: string, content: never[], _checks: unknown, _pictures: boolean, spares?: never[]) => void saved.push({ content, spares }),
  } as unknown as LearnerPlanStore;
  return { plan, saved };
}

const contentMaker = {
  content: async (_l: unknown, _d: unknown, words: { text: string }[]) =>
    words.map((w) => ({ word: w.text, translation: w.text === 'pain relief' ? 'dolor' : `es ${w.text}`, example: `I need *${w.text}* now.`, example_translation: 'x', picture: 'p' })),
};
const checkMaker = { checks: async () => [] };
const tooEasyHello: LevelJudge = { judge: async () => [{ text: 'hello', replacement: null }] };

// Hamid, 2026-12-14: the card of the new word moves to the end of the deck (it kept the old word's place before).
test('a deck is level-checked when it is prepared: a too-easy word takes the deck’s first spare at the end of the deck, and its card is made for the new word', async () => {
  const { plan, saved } = fakeStore();
  expect(await prepareWords({ plan, contentMaker, checkMaker, level: tooEasyHello }, 'u1', 'd1')).toBe(true);
  expect(saved[0]!.content.map((c) => [c.cardId, c.word ?? null, c.position])).toEqual([['c2', null, 0], ['c1', 'bedside manner', 1]]);
  expect(saved[0]!.content[1]!.translation).toBe('es bedside manner');
  expect(saved[0]!.spares).toEqual([{ text: 'discharge summary', kind: 'collocation' }]);
});

test('a deck already checked when the plan was made, or a deck of a template plan, is not judged again', async () => {
  const { plan, saved } = fakeStore();
  let asked = 0;
  const level: LevelJudge = { judge: async () => (asked++, []) };
  await prepareWords({ plan, contentMaker, checkMaker, level }, 'u1', 'd1', { levelDone: true });
  await prepareWords({ plan: { ...plan, status: async () => ({ templateId: 'en-b1-b2' }) } as unknown as LearnerPlanStore, contentMaker, checkMaker, level }, 'u1', 'd1');
  expect(asked).toBe(0);
  expect(saved[0]!.content.map((c) => c.word ?? null)).toEqual([null, null]);
  expect(saved[0]!.content.map((c) => c.position)).toEqual([undefined, undefined]); // no swap: the order is not touched
  await prepareWords({ plan, contentMaker, checkMaker, level }, 'u1', 'd1');
  expect(asked).toBe(1);
});

test('the card check fixes a wrong translation before the card is saved', async () => {
  const { plan, saved } = fakeStore();
  const cardChecker: CardChecker = { check: async () => [{ word: 'pain relief', translation: 'alivio del dolor' }] };
  await prepareWords({ plan, contentMaker, checkMaker, cardChecker }, 'u1', 'd1');
  expect(saved[0]!.content.map((c) => c.translation)).toEqual(['es hello', 'alivio del dolor']);
});

test('a card check that fails leaves the cards as the writer made them', async () => {
  const { plan, saved } = fakeStore();
  await prepareWords({ plan, contentMaker, checkMaker, cardChecker: { check: async () => Promise.reject(new Error('slow')) } }, 'u1', 'd1');
  expect(saved[0]!.content.map((c) => c.translation)).toEqual(['es hello', 'dolor']);
});

test('fixes change only the fields they give, only for words of the deck, never to empty text', () => {
  const cards = [
    { translation: 'a', example: 'I see a cat.', exampleTranslation: 'x' },
    { translation: 'b', example: 'I see a dog.', exampleTranslation: 'y' },
  ];
  const out = applyCardFixes(['cat', 'dog'], cards, [
    { word: 'Dog', example: 'I walk the *dog*.', exampleTranslation: 'z' },
    { word: 'cat', translation: '  ' },
    { word: 'bird', translation: 'p' },
  ]);
  expect(out).toEqual([cards[0], { translation: 'b', example: 'I walk the dog.', exampleTranslation: 'z' }]);
});

test('the card check is Claude Fable (another company than the writer) and sends the cards', async () => {
  const seen: { url: string; body: { model: string; messages: { content: string }[] } }[] = [];
  const fetchFn = (async (url: string, init?: { body?: string }) => {
    seen.push({ url, body: JSON.parse(init?.body ?? '{}') });
    return new Response(JSON.stringify({ content: [{ type: 'text', text: '{"fixes": [{"word": "pain relief", "problem": "wrong meaning", "translation": "alivio del dolor"}]}' }] }));
  }) as unknown as typeof fetch;
  const fixes = await claudeCardChecker('k', fetchFn).check(learner, { title: 'On the ward', situation: null }, [{ word: 'pain relief', translation: 'dolor', example: 'I need pain relief.', exampleTranslation: 'x' }]);
  expect(fixes).toEqual([{ word: 'pain relief', translation: 'alivio del dolor' }]);
  expect(seen[0]!.url).toBe('https://api.anthropic.com/v1/messages');
  expect(seen[0]!.body.model).toBe(JUDGE_MODEL);
  expect(JSON.stringify(seen[0]!.body)).toContain('pain relief');
});
