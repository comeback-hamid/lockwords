import { expect, test } from 'vitest';

import { claudeUseItJudge } from '../../src/llm/claude.js';
import { fixtureUseItJudge } from '../../src/llm/fixture.js';
import { levelCheckedCheckMaker } from '../../src/llm/gap-level.js';
import { buildChecks, checksPrompt, claudeQuickCheckMaker, fits, fixtureQuickCheckMaker, MAX_WORDS, shortPrompt, shortRights, type QuickCheckMaker } from '../../src/llm/quick-checks.js';
import { practiceIn, type Learner } from '../../src/plan/learner.js';

// Build 18 (Hamid, 2026-12-09, feedback items 110 to 112).
const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'fa', level: 'advanced', knownWords: 6000, cefr: 'B2', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'Hamid', occupation: null, targetDate: null, targetNote: null, firstWords: null };
const first = () => 0;
const words = (s: string) => s.trim().split(/\s+/).length;

// 110: a strong learner whose own language is Persian got Persian on Make a sentence. From B1 everything the server
// writes for a practice is in the learned language, whatever the chat language says.
test('110: practice is in the learned language from B1; below it the chat language decides', () => {
  for (const level of ['b1', 'b2', 'c1', 'c2'] as const) {
    expect(practiceIn(level, null)).toBe('target');
    expect(practiceIn(level, 'native')).toBe('target');
  }
  for (const level of ['a0', 'a1', 'a2'] as const) {
    expect(practiceIn(level, null)).toBe('native');
    expect(practiceIn(level, 'target')).toBe('target');
  }
  // No level known (no profile): the rule before.
  expect(practiceIn(null, null)).toBe('native');
  expect(practiceIn(null, 'target')).toBe('target');
});

function catcher(reply: unknown) {
  const sent: string[] = [];
  const fetchFn = (async (_url: unknown, init?: { body?: unknown }) => {
    sent.push(String(init?.body));
    return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(reply) }] }), { status: 200 });
  }) as unknown as typeof fetch;
  return { sent, fetchFn };
}

// 111: the feedback is two parts. `verdict` = the feedback line: short praise, or a kind "Next time, …" for a poor
// sentence. `tip` = one short tip, only when really needed.
test('111: the judge is asked for a praise or "Next time" line, and a tip only when really needed', async () => {
  const judge = catcher({ good: true, verdict: 'Well done! 👏', tip: null, fix: null });
  const input = { word: 'intuitive', translation: 'شهودی', sentence: 'Our design was so intuitive.', learningLanguage: 'English', nativeLanguage: 'Persian' };
  expect(await claudeUseItJudge('key', judge.fetchFn).short!({ ...input, chat: 'target' })).toEqual({ good: true, verdict: 'Well done! 👏', tip: null, fix: null });
  const body = judge.sent[0]!;
  for (const part of ['Great!', 'Amazing!', 'Well done!', 'Next time, ', 'only when it is really needed', 'NOT strict', 'reads well alone']) expect(body).toContain(part);
  expect(body).toContain('Everything you write is in English.'); // chat 'target': nothing is asked for in the learner's own language
  await claudeUseItJudge('key', judge.fetchFn).short!(input);
  expect(judge.sent[1]).toContain('Everything you write is in Persian.');
  expect(body).not.toContain('Almost!');
});

test('111: the stand-in gives the same two parts', async () => {
  const input = { word: 'the negotiation', translation: 'la negociación', sentence: '', learningLanguage: 'en', nativeLanguage: 'es' };
  expect(await fixtureUseItJudge.short!({ ...input, sentence: 'The negotiation was long.' })).toEqual({ good: true, verdict: 'Great! 👍', fix: null, tip: null });
  expect(await fixtureUseItJudge.short!({ ...input, sentence: 'We was in a negotiation.' })).toEqual({ good: true, verdict: 'Almost! 💪', fix: 'We were in a negotiation.', tip: 'Use **were**, not **was**.' });
  expect(await fixtureUseItJudge.short!({ ...input, sentence: 'I like tea.' })).toEqual({ good: false, verdict: 'Next time, use the word 🙂', fix: null, tip: null });
});

// 112: every option of pick the meaning is 5 words at most.
test('112: an option of at most 5 words fits; a longer one does not', () => {
  expect(MAX_WORDS).toBe(5);
  expect(fits('One trusted place for facts')).toBe(true);
  expect(fits('One trusted place where everyone gets the correct, current information.')).toBe(false);
  expect(fits('یک منبع واحد برای حقیقت')).toBe(true);
  expect(fits('')).toBe(false);
  expect(fits('一个所有人都信任并且随时可以查到最新正确信息的地方')).toBe(false); // no spaces: by length
  expect(fits('唯一可信的信息来源')).toBe(true);
});

const long = { word: 'a single source of truth', translation: 'منبع واحد حقیقت', meaning: 'One trusted place where everyone gets the correct, current information.' };
const raw = { word: long.word, gap_sentence: 'The wiki is ______ for the team.', gap_answer: long.word, gap_wrong: 'a waste of time', gap_wrongs: ['a long story'], meaning_wrong: ['Copy kept in case the original disappears.', 'A spare copy', 'A finding from many studies and tests', 'A shared plan'] };

test('112: a long right option takes the short form made for it; with none, the check is left out', () => {
  const meaning = buildChecks({ ...long, short: 'One trusted place for facts' }, raw, 'target', [], first).find((c) => c.type === 'meaning')!;
  expect(meaning.options).toEqual(['One trusted place for facts', 'Spare copy', 'Shared plan']); // the two long wrong options are left out (and the options look alike: no article)
  expect(meaning.options[meaning.answer]).toBe('One trusted place for facts');
  expect(meaning.options.every((o) => words(o) <= 5)).toBe(true);
  // No short form, or one that is too long itself: no pick the meaning (never cut, never guessed). The gap check stays.
  expect(buildChecks(long, raw, 'target', [], first).map((c) => c.type)).toEqual(['gap']);
  expect(buildChecks({ ...long, short: 'One trusted place where everyone gets facts' }, raw, 'target', [], first).map((c) => c.type)).toEqual(['gap']);
  // A right option that fits is the card's own, as before: the short form is not used.
  const own = buildChecks({ word: 'backup', translation: 'پشتیبان', meaning: 'A spare copy of data.', short: 'x' }, { ...raw, meaning_wrong: ['A shared plan', 'A trusted place'] }, 'target', [], first).find((c) => c.type === 'meaning')!;
  expect(own.options[own.answer]).toBe('A spare copy of data.');
});

test('112: a long list of translations keeps its first ones, by rule', () => {
  const card = { word: 'give up', translation: 'rendirse, dejar de intentar, abandonar algo por completo', meaning: null };
  const check = buildChecks(card, { ...raw, meaning_wrong: ['llegar tarde', 'seguir adelante'] }, 'native', [], first).find((c) => c.type === 'meaning')!;
  expect(check.options[check.answer]).toBe('rendirse, dejar de intentar');
});

test('112: the prompts ask for short options', () => {
  expect(checksPrompt(learner, [{ word: 'x' }], 'target')).toContain('at most 4 words');
  expect(checksPrompt(learner, [{ word: 'x' }], 'target')).not.toContain('12 words');
  const p = shortPrompt(learner, [{ word: long.word, meaning: long.meaning }], 'target');
  for (const part of ['at most 4 words', long.meaning, long.word, 'in English', 'never change']) expect(p).toContain(part);
  expect(shortPrompt(learner, [{ word: 'x', meaning: 'y' }], 'native')).toContain('in Persian');
});

test('112: shortRights asks only for the options that are too long, and never trusts a long answer', async () => {
  const asked: string[][] = [];
  const maker = (answer: (string | null)[]): QuickCheckMaker => ({ checks: async () => [], short: async (_l, items) => (asked.push(items.map((i) => i.word)), answer) });
  const cards = [long, { word: 'backup', translation: 'پشتیبان', meaning: 'A spare copy of data.' }, { word: 'audit', translation: 'حسابرسی', meaning: 'A careful official check of the accounts of a company.' }];
  expect(await shortRights(maker(['One trusted place for facts.', 'An official check of every single account']), learner, cards, 'target')).toEqual(['One trusted place for facts.', undefined, undefined]);
  expect(asked[0]).toEqual(['a single source of truth', 'audit']);
  expect(asked).toHaveLength(2); // the one still too long is asked once more, then left
  expect(asked[1]).toEqual(['audit']);
  // In the learner's language the card's translation is the right option: nothing to shorten here.
  asked.length = 0;
  expect(await shortRights(maker([]), learner, cards, 'native')).toEqual([undefined, undefined, undefined]);
  expect(asked).toEqual([]);
  // A maker that fails, or has no `short`: no short forms, never a throw.
  expect(await shortRights({ checks: async () => [], short: async () => Promise.reject(new Error('down')) }, learner, cards, 'target')).toEqual([undefined, undefined, undefined]);
  expect(await shortRights({ checks: async () => [] }, learner, cards, 'target')).toEqual([undefined, undefined, undefined]);
});

test('112: the real maker, the stand-in and the level-checked maker all shorten', async () => {
  const { sent, fetchFn } = catcher({ short: ['One trusted place for facts'] });
  expect(await claudeQuickCheckMaker('k', fetchFn).short!(learner, [{ word: long.word, meaning: long.meaning }], 'target')).toEqual(['One trusted place for facts']);
  expect(sent[0]).toContain('at most 4 words');
  const standIn = await fixtureQuickCheckMaker.short!(learner, [{ word: long.word, meaning: long.meaning }], 'target');
  expect(fits(standIn[0]!)).toBe(true);
  const wrapped = levelCheckedCheckMaker(fixtureQuickCheckMaker, { check: async () => [] });
  expect(await wrapped.short!(learner, [{ word: long.word, meaning: long.meaning }], 'target')).toEqual(standIn);
});
