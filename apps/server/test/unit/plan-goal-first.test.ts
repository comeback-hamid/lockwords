import { expect, test } from 'vitest';
import { claudePlanTailor, fixturePlanTailor, tailorPrompt } from '../../src/llm/tailor-plan.js';
import type { Learner } from '../../src/plan/learner.js';
import { makeTemplate } from '../fixtures/plan.js';

// Content test 2026-12-10 (decided for Hamid by the lead session): the plan's first 2 decks follow what the learner
// typed as their goal, before their job. Case 2: "talk with my English neighbours" + "mother of two" gave decks about
// her children. Case 11: "read The Economist and talk about politics" + "journalist" gave memory and reading decks.
// Hamid, 2026-12-23: the first deck only (it was the first 2): a plan made around the goal puts people off.
const base: Learner = { learningLanguage: 'en', nativeLanguage: 'ar', level: 'beginner', knownWords: 400, cefr: 'A1', goal: 'family_friends', goalOther: null, exam: null, wordsPerDay: 10, name: 'T', occupation: 'mother of two', targetDate: null, targetNote: null, firstWords: null, goalAnswer: 'I want to talk with my English neighbours' };
const neighbours = base;
const economist: Learner = { ...base, nativeLanguage: 'ru', level: 'advanced', knownWords: 4600, cefr: 'C1', goal: 'brain', occupation: 'journalist', goalAnswer: 'read The Economist and talk about politics' };
const template = makeTemplate('en-a1-a2-general', 5, 20);

test.each([
  ['neighbours', neighbours, 'a1', 'talk with my English neighbours'],
  ['The Economist', economist, 'c1', 'read The Economist and talk about politics'],
] as const)('%s: the tailor prompt has the typed goal, and the first deck follows it before the job', (_, learner, from, typed) => {
  const p = tailorPrompt({ learner, from, to: 'b2', template });
  expect(p).toContain(typed);
  expect(p).toMatch(/the first deck follows what the learner typed/i);
  expect(p).toMatch(/job comes after/i);
});

test.each([
  ['neighbours', neighbours, 'a1', 'talk with my English neighbours'],
  ['The Economist', economist, 'c1', 'read The Economist and talk about politics'],
] as const)('%s: a plan made without a template asks for the typed goal in its first deck', async (_, learner, from, typed) => {
  const prompts: string[] = [];
  const fetchFn = (async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as { messages: { content: string }[] };
    prompts.push(body.messages[0]!.content);
    const text = prompts.length === 1 ? JSON.stringify({ decks: Array.from({ length: 4 }, (_, i) => ({ title: `D ${i}`, situation: 's' })) }) : JSON.stringify({ decks: [{ items: [], spares: [] }, { items: [], spares: [] }] });
    return new Response(JSON.stringify({ content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }));
  }) as unknown as typeof fetch;
  await claudePlanTailor('k', fetchFn).skeleton({ learner: { ...learner, learningLanguage: 'ar', nativeLanguage: 'en' }, from, to: 'b2' });
  expect(prompts[0]).toContain(typed);
  expect(prompts[0]).toMatch(/the first deck follows what the learner typed/i);
});

test('the stand-in tailor makes its first deck from the typed goal, not the job', async () => {
  const answer = (await fixturePlanTailor.tailor({ learner: neighbours, from: 'a1', to: 'a2', template })) as { firstDeck?: { title: string } | null };
  expect(answer.firstDeck?.title).toContain('neighbours');
});
