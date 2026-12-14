import { expect, test } from 'vitest';

import { buildKaiPrompt, type KaiContext } from '../../src/llm/kai-chat.js';
import { openerPrompt, OpenerSchema } from '../../src/llm/kai-opener.js';
import { band, levelVoice } from '../../src/llm/kai-voice.js';

// The Kai chat review of 2026-12-07, proposals 5, 6, 10, 11 (Hamid: apply all of them, the same day).

const ctx = (over: Partial<KaiContext> = {}): KaiContext => ({
  name: 'Ali', learningLanguage: 'Spanish', nativeLanguage: 'Persian', cefr: 'A0', knownWords: 0, goal: 'travel', goalOther: null, interests: [], notes: [], history: [],
  words: { total: 0, reviewedLastDay: 0, dueNow: 0, sample: [] }, opening: false, firstVisit: false, userText: 'سلام', ...over,
});

// 2026-12-14 (Hamid: the translation switch wins): A0 is no longer answered in lines of the learner's own language, and
// no level switches language. Every line is in the learned language; the translation carries the meaning.
test('6: each level has its own voice; every level writes its lines in the learned language', () => {
  expect(['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', null].map(band)).toEqual(['a0', 'a1', 'a2b1', 'a2b1', 'b2', 'c', 'c', 'a1']);
  const a0 = buildKaiPrompt(ctx()).system;
  expect(a0).toContain('total beginner (A0)');
  expect(a0).not.toContain('When they write in Persian, answer in Persian');
  expect(a0).toContain('Every line\'s "text" is in Spanish, always');
  const b1 = buildKaiPrompt(ctx({ cefr: 'B1' })).system;
  expect(b1).toContain('Every line\'s "text" is in Spanish, always');
  expect(b1).toContain('B1: lines of 15 words at most');
  expect(levelVoice('C2', 'German', 'English').join(' ')).toContain('No childish praise');
});

test('11: Kai sees where a new day starts in the chat', () => {
  const p = buildKaiPrompt(ctx({ cefr: 'B1', today: '2026-12-08', history: [{ from: 'kai', text: '¿Cansado?', day: '2026-12-07' }, { from: 'user', text: 'Sí', day: '2026-12-07' }] })).user;
  expect(p).toContain('(today, a later day)');
  const q = buildKaiPrompt(ctx({ cefr: 'B1', today: '2026-12-08', history: [{ from: 'kai', text: 'a', day: '2026-12-07' }, { from: 'user', text: 'b', day: '2026-12-08' }] })).user;
  expect(q).toContain('(a later day)\nLearner: b');
});

test('5, 10: the opener gets the facts about the learner and asks for new kinds', () => {
  const base = { learningLanguage: 'German', nativeLanguage: 'English', cefr: 'B1', name: null, word: { word: 'die Schicht', translation: 'shift', example: 'x' } } as const;
  const p = openerPrompt({ ...base, kind: 'about_day', about: { goal: 'work', job: 'nurse', notes: ['Works night shifts'], lastTalk: [{ from: 'user', text: 'Ich bin müde' }] } });
  expect(p.prompt).toContain('About them: goal: work; job: nurse; note: Works night shifts.');
  expect(p.prompt).toContain('Learner: Ich bin müde');
  expect(p.system).toContain('Do not start with a greeting and their name');
  expect(openerPrompt({ ...base, kind: 'which_right' }).prompt).toContain('"right"');
  expect(openerPrompt({ ...base, kind: 'fill_gap' }).prompt).toContain('"___"');
  expect(openerPrompt({ ...base, kind: 'streak', streak: 30 }).prompt).toContain('30 days in a row');
  expect(OpenerSchema.parse({ lines: [{ text: 'Welcher Satz? 🤔', translation: 'Which?' }], right: 'Ich habe Schicht.', wrong: 'Ich bin Schicht.' })).toMatchObject({ right: 'Ich habe Schicht.' });
});

test('a real A0 opener with 3 lines is kept; ** marks leave the buttons', () => {
  const line = { text: 'x', translation: 'y' };
  const o = OpenerSchema.parse({ lines: [line, line, line], choices: [{ text: 'Sí, **sigo**', translation: 'Yes' }] });
  expect(o.lines).toHaveLength(3);
  expect(o.choices[0]!.text).toBe('Sí, sigo');
});

test('a long opener line is cut, not thrown away (a real C1 culture opener had 230 characters)', () => {
  const long = `${'Albeit sounds formal in British academic writing. '.repeat(6)}`.trim();
  const o = OpenerSchema.parse({ lines: [{ text: long, translation: 'x' }] });
  expect(o.lines[0]!.text.length).toBeLessThanOrEqual(240);
});

test('a long "right" the model adds to another kind never fails the opener (2 of 147 in the eval)', () => {
  const o = OpenerSchema.parse({ lines: [{ text: 'x', translation: 'y' }], right: 'r'.repeat(80), wrong: null });
  expect(o.right).toBeUndefined();
  expect(o.wrong).toBeUndefined();
});
