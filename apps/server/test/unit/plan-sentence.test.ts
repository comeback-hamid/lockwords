import { expect, test } from 'vitest';

import { tailorPrompt } from '../../src/llm/tailor-plan.js';
import type { Learner } from '../../src/plan/learner.js';
import { checkSentence, claudeSentenceWriter, fixtureSentenceWriter, sentenceInput, sentencePrompt, writeSentence, type PlanSentenceWriter } from '../../src/plan/sentence.js';
import { makeTemplate } from '../fixtures/plan.js';

// Round 2, part 8 (docs/v2/round-2.md): the sentence on the plan band is written from the goal answer, the goal picked
// before the chat, the level and the date. Never from `firstWords`.

const founder: Learner = { learningLanguage: 'en', nativeLanguage: 'fa', level: 'advanced', knownWords: 4600, cefr: 'C1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'Hamid', occupation: 'founder', targetDate: null, targetNote: null, firstWords: 'Pitch to investors', goalAnswer: 'Speak like a native in meetings' };
const exam: Learner = { ...founder, level: 'intermediate', cefr: 'B1', goal: 'exam', exam: 'ielts', targetDate: '2027-03-14', targetNote: 'IELTS exam', goalAnswer: 'Get band 7', firstWords: 'Academic words' };

test('what the writer gets: the goal answer, the picked goal, the level and the date. Never the first words or the job', () => {
  const input = sentenceInput(founder, 'c1', 'c2');
  expect(JSON.stringify(input)).not.toMatch(/pitch|investor|founder/i);
  const { prompt } = sentencePrompt(input);
  for (const part of ['Speak like a native in meetings', 'work', 'C1', 'C2', 'English', 'Persian']) expect(prompt).toContain(part);
  expect(prompt).not.toMatch(/pitch|investor|founder/i);
  expect(prompt).toMatch(/no date/i);
});

test('with a date the prompt carries it; without a goal answer (an older app) it says so and still has the goal and the level', () => {
  const { prompt } = sentencePrompt(sentenceInput(exam, 'b1', 'b2'));
  for (const part of ['Get band 7', 'IELTS', '2027-03-14', '14 March']) expect(prompt).toContain(part);
  const old = sentencePrompt(sentenceInput({ ...founder, goalAnswer: undefined }, 'c1', 'c2')).prompt;
  expect(old).toMatch(/not said/i);
  expect(old).toContain('work');
  expect(old).toContain('C2');
});

test('the tailoring model, which reads the first words, is no longer asked for the sentence', () => {
  const p = tailorPrompt({ learner: founder, from: 'c1', to: 'c2', template: makeTemplate('en-c1-c2', 5, 20) });
  expect(p).toContain('Pitch to investors');
  expect(p).not.toMatch(/"sentence"/);
});

test('a good answer is kept with its translation', () => {
  const input = sentenceInput(founder, 'c1', 'c2');
  expect(checkSentence(input, { sentence: ' Grow your English to C2. ', sentenceTranslation: 'انگلیسی‌ات را به C2 برسان.' })).toEqual({ sentence: 'Grow your English to C2.', sentenceNative: 'انگلیسی‌ات را به C2 برسان.' });
  expect(checkSentence(input, { sentence: 'Talk with clients without stress.', sentenceTranslation: '' }).sentenceNative).toBeNull();
});

test('a bad answer is refused: empty, too long, or a date or a number of months the learner never gave', () => {
  const input = sentenceInput(founder, 'c1', 'c2');
  for (const sentence of ['', 'x'.repeat(91), 'Ready by 20 January.', 'Fluent meetings in 6 months.', 'Ready in 2027.']) expect(() => checkSentence(input, { sentence })).toThrow();
  expect(checkSentence(sentenceInput(exam, 'b1', 'b2'), { sentence: 'Ready for your IELTS on 14 March.' }).sentence).toBe('Ready for your IELTS on 14 March.');
});

test('writeSentence: asks once more after a bad answer, then falls back to the built-in sentence; never throws', async () => {
  let calls = 0;
  const flaky: PlanSentenceWriter = { write: async () => (++calls === 1 ? { sentence: '' } : { sentence: 'Talk with clients without stress.', sentenceTranslation: 'با مشتری‌ها بدون استرس حرف بزن.' }) };
  expect(await writeSentence(flaky, founder, 'c1', 'c2')).toEqual({ sentence: 'Talk with clients without stress.', sentenceNative: 'با مشتری‌ها بدون استرس حرف بزن.' });
  expect(calls).toBe(2);
  const down: PlanSentenceWriter = { write: async () => Promise.reject(new Error('down')) };
  expect(await writeSentence(down, founder, 'c1', 'c2')).toEqual({ sentence: 'You can reach C2.', sentenceNative: null });
  expect(await writeSentence(undefined, exam, 'b1', 'b2')).toEqual({ sentence: 'Ready for your IELTS on 14 March.', sentenceNative: null });
  expect(await writeSentence(fixtureSentenceWriter, founder, 'c1', 'c2')).toEqual({ sentence: 'You can reach C2.', sentenceNative: null });
});

test('the real writer sends only the allowed facts to the strongest model', async () => {
  const seen: string[] = [];
  const fetchFn = (async (_url: unknown, init?: { body?: string }) => {
    seen.push(init?.body ?? '');
    return new Response(JSON.stringify({ content: [{ type: 'text', text: '{"sentence":"Grow your English to C2.","sentenceTranslation":""}' }] }), { status: 200 });
  }) as unknown as typeof fetch;
  expect(await writeSentence(claudeSentenceWriter('k', fetchFn), founder, 'c1', 'c2')).toEqual({ sentence: 'Grow your English to C2.', sentenceNative: null });
  expect(JSON.parse(seen[0]!).model).toBe('claude-fable-5-2');
  expect(seen[0]).not.toMatch(/pitch|investor/i);
});
