import { expect, test } from 'vitest';

import { tabAbility } from '../../src/kai/abilities/tab.js';
import { westernDigits } from '../../src/kai/tab.js';
import { buildKaiPrompt, fitLine, KaiAnswerSchema, MAX_LINE_HARD, type KaiContext } from '../../src/llm/kai-chat.js';
import { openerPrompt, OpenerSchema } from '../../src/llm/kai-opener.js';

// The small fixes from the Kai chat test of 2026-12-07 (docs/v2/kai-chat-review-2026-12-07.md, proposals 7, 8, 9,
// 12 to 16). Each test names the problem it found.

const ctx = (over: Partial<KaiContext> = {}): KaiContext => ({
  name: 'Maya', learningLanguage: 'German', nativeLanguage: 'English', cefr: 'A1', knownWords: 200, goal: 'work', goalOther: null, interests: [], notes: [], history: [],
  words: { total: 0, reviewedLastDay: 0, dueNow: 0, sample: [] }, opening: false, firstVisit: false, userText: 'hi', ...over,
});

test('7: a long line is cut at the end of a sentence, never thrown away (4 of 14 C1/C2 chats lost their answer)', () => {
  const long = `${'Das ist ein langer Satz über Gelassenheit und Heidegger. '.repeat(6)}`.trim();
  expect(long.length).toBeGreaterThan(MAX_LINE_HARD);
  const cut = fitLine(long);
  expect(cut.length).toBeLessThanOrEqual(MAX_LINE_HARD);
  expect(cut.endsWith('.')).toBe(true);
  const ok = KaiAnswerSchema.safeParse({ lines: [{ text: long, translation: 'x' }] });
  expect(ok.success).toBe(true);
  // 200 characters: kept as it is.
  expect(fitLine('a'.repeat(200))).toHaveLength(200);
  // No sentence end: cut at a space, with "…".
  expect(fitLine('wort '.repeat(80)).endsWith('…')).toBe(true);
  // From B2 Kai may write longer lines; below, 160.
  expect(buildKaiPrompt(ctx({ cefr: 'C1' })).system).toContain('at most 220 characters');
  expect(buildKaiPrompt(ctx({ cefr: 'A2' })).system).toContain('at most 160 characters');
});

test('8: Persian and Arabic digits are read as numbers (Persian praise always fell back)', () => {
  expect(westernDigits('۴۲۰ کلمه در ٨٠ روز')).toBe('420 کلمه در 80 روز');
});

test('9: a quiz answered with no meaning tapped is never called right (👍 was "right" for 4 of 7)', () => {
  const typed = tabAbility.facts(ctx({ tab: { opener: { kind: 'quiz', word: 'müde', answer: 'tired', tapped: false } } })).join('\n');
  expect(typed).toContain('did not tap a meaning');
  expect(typed).toContain('never say they were right');
  const tapped = tabAbility.facts(ctx({ tab: { opener: { kind: 'quiz', word: 'müde', answer: 'tired', tapped: true } } })).join('\n');
  expect(tapped).not.toContain('did not tap');
});

test('12, 13, 14, 16: less Review talk, no "I added it", no third language, the name as typed (#193)', () => {
  const s = buildKaiPrompt(ctx()).system;
  expect(s).toContain('Offer practice at most once in a chat');
  expect(s).toContain('Never write the English word "Practice" inside a line in another language');
  expect(s).toContain('Never say you added a word');
  expect(s).toContain('never in a third language');
  expect(s).not.toContain("letters of the language of the line");
  expect(JSON.stringify(buildKaiPrompt(ctx({ name: 'Hamid' })))).toContain('letter for letter');
});

test('15, 16: safer fun facts; opener translations have no ** marks', () => {
  const p = openerPrompt({ kind: 'fun_fact', learningLanguage: 'German', nativeLanguage: 'English', cefr: 'B1', name: 'Priya', word: { word: 'die Schicht', translation: 'shift', example: 'x' } });
  expect(p.prompt).toContain('Only a fact you are sure of');
  expect(p.system).not.toContain("German's letters");
  const o = OpenerSchema.parse({ lines: [{ text: 'Die **Schicht** 🏭', translation: 'The **shift**' }], choices: [{ text: 'Mehr', translation: '**More**' }] });
  expect(o.lines[0]!.translation).toBe('The shift');
  expect(o.choices[0]!.translation).toBe('More');
});
