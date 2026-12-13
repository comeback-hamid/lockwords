import { expect, test } from 'vitest';

import { kaiTurn, type KaiStore, type KaiTurnToSave } from '../../src/kai/chat.js';
import { keepsTaughtWords, taughtWordRule, withTaughtWords } from '../../src/kai/taught-word.js';
import { claudeKaiReplier, claudeUseItJudge, claudeWordAsker } from '../../src/llm/claude.js';
import { buildKaiPrompt, type KaiChat, type KaiContext } from '../../src/llm/kai-chat.js';

// Hamid, 2026-12-13 (build 23): the chat shows one language at a time, so a translated line that teaches a word must
// still show that word: "it's Persian, but you use the English word like 'apple' inside the text".

test('the check: a line that names the taught word keeps it in its translation, else the line falls back to the original', () => {
  expect(keepsTaughtWords('This is an **apple** 🍎', 'این یه apple هست', ['apple'])).toBe(true);
  expect(keepsTaughtWords('This is an **apple** 🍎', 'این یه سیبه', ['apple'])).toBe(false);
  expect(keepsTaughtWords('This is an **Apple**', 'این یه apple هست', ['apple'])).toBe(true); // any case
  // A bold part of the word ("la manzana" taught, "manzana" said) counts too.
  expect(keepsTaughtWords('Se dice **manzana**', 'می‌گن manzana', ['la manzana'])).toBe(true);
  expect(keepsTaughtWords('Se dice **manzana**', 'می‌گن سیب', ['la manzana'])).toBe(false);
  // A line that does not name the word is not checked.
  expect(keepsTaughtWords('Tap the button to keep it', 'دکمه رو بزن', ['apple'])).toBe(true);
  expect(keepsTaughtWords('This is an **apple**', 'این یه سیبه', [])).toBe(true);

  const lines = [
    { text: 'This is an **apple** 🍎', translation: 'این یه سیبه' },
    { text: 'Want to keep it?', translation: 'می‌خوای نگهش داری؟' },
  ];
  expect(withTaughtWords(lines, ['apple'])).toEqual([{ text: 'This is an **apple** 🍎', translation: 'This is an **apple** 🍎' }, lines[1]]);
});

test('the rule is in every prompt that writes translations: Kai chat, the onboarding reply, Make a sentence and word questions', async () => {
  expect(taughtWordRule('Spanish')).toMatch(/keeps that word or phrase in Spanish/);
  const ctx: KaiContext = {
    name: 'Maya', learningLanguage: 'Spanish', nativeLanguage: 'Persian', cefr: 'A1', knownWords: 200, goal: 'travel', goalOther: null, interests: [], notes: [], history: [],
    words: { total: 0, reviewedLastDay: 0, dueNow: 0, sample: [] }, opening: false, firstVisit: false, userText: '¿Cómo se dice apple?',
  };
  expect(buildKaiPrompt(ctx).system).toContain(taughtWordRule('Spanish'));

  const prompts: string[] = [];
  const fake = (async (_url: string, init: RequestInit) => {
    prompts.push(String(init.body));
    return new Response(JSON.stringify({ content: [{ type: 'text', text: '{"onScript": false, "answer": "", "good": true, "lines": ["ok"], "followUp": null, "translations": ["ok"]}' }] }), { status: 200 });
  }) as unknown as typeof fetch;
  const spoken = { learningLanguage: 'Spanish', nativeLanguage: 'Persian', chat: 'target' as const };
  await claudeUseItJudge('k', fake).check({ ...spoken, word: 'la manzana', translation: 'سیب', sentence: 'Como una manzana.' });
  await claudeWordAsker('k', fake).ask({ ...spoken, word: 'la manzana', translation: 'سیب', question: '¿Por qué?' });
  await claudeKaiReplier('k', fake).reply({ ...spoken, step: 'name', text: 'Maya', options: [] } as never);
  expect(prompts).toHaveLength(3);
  for (const p of prompts.slice(0, 2)) expect(p).toContain('la manzana');
  for (const p of prompts) expect(p).toContain('keeps that word or phrase in Spanish');
});

// The whole turn, with a stand-in model that forgot the word in the translation.
test('a Kai turn with a word card saves a translation that keeps the word, or the line itself', async () => {
  const saved: KaiTurnToSave[] = [];
  const store: KaiStore = {
    messages: async () => [],
    lastOpeningAt: async () => null,
    userTurnsSince: async () => 0,
    notes: async () => [],
    facts: async () => ({ name: 'Maya', translationOn: null, words: { total: 0, reviewedLastDay: 0, dueNow: 0, sample: [] } }) as never,
    setTranslation: async () => true,
    addTurn: async (_u, turn) => (saved.push(turn), { userMessage: null, messages: [] }),
  };
  const profiles = { get: async () => ({ learningLanguage: 'es', nativeLanguage: 'fa', level: 'beginner', knownWords: 100, cefr: 'A1', goal: 'travel', goalOther: null, interests: [] }) } as never;
  const answer = (translation: string): KaiChat => ({
    answer: async () => ({
      lines: [{ text: 'Se dice **la manzana** 🍎', translation }, { text: '¿Te gusta la fruta?', translation: 'میوه دوست داری؟' }],
      word: { word: 'la manzana', translation: 'سیب', example: 'Como **la manzana**.', exampleTranslation: 'سیب می‌خورم.' },
    }),
  });
  await kaiTurn({ kai: store, profiles, kaiChat: answer('می‌گن سیب') }, 'u1', '¿Cómo se dice apple?', new Date());
  await kaiTurn({ kai: store, profiles, kaiChat: answer('می‌گن la manzana') }, 'u1', '¿Cómo se dice apple?', new Date());
  expect(saved[0]!.kai).toEqual([
    { text: 'Se dice **la manzana** 🍎', translation: 'Se dice **la manzana** 🍎' },
    { text: '¿Te gusta la fruta?', translation: 'میوه دوست داری؟' },
  ]);
  expect(saved[1]!.kai[0]).toEqual({ text: 'Se dice **la manzana** 🍎', translation: 'می‌گن la manzana' });
});
