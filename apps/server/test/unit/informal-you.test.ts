import { expect, test } from 'vitest';

import { ENGLISH_SCRIPT } from '../../src/kai/script.js';
import { ONBOARDING_SYSTEM } from '../../src/kai/onboarding.js';
import { claudeKaiReplier, claudeScriptTranslator, claudeUseItJudge, claudeWordAsker } from '../../src/llm/claude.js';
import { buildKaiPrompt, type KaiContext } from '../../src/llm/kai-chat.js';
import { openerPrompt } from '../../src/llm/kai-opener.js';
import { INFORMAL_YOU } from '../../src/llm/kai-voice.js';
import { TEXTS_SYSTEM } from '../../src/llm/plan-texts.js';

// Walkthrough 2026-12-08 (Sara, Persian): Kai's Persian used the formal "you" ("می‌خواهید"). Every prompt that writes
// to the learner, or translates a line for them, asks for the informal "you" (Persian تو, never شما).

test('the rule names the Persian informal and formal forms', () => {
  expect(INFORMAL_YOU).toMatch(/informal/);
  expect(INFORMAL_YOU).toContain('تو');
  expect(INFORMAL_YOU).toContain('شما');
});

const ctx: KaiContext = {
  name: 'Sara',
  learningLanguage: 'English',
  nativeLanguage: 'Persian',
  cefr: 'B2',
  knownWords: 4000,
  goal: 'work',
  goalOther: null,
  interests: [],
  notes: [],
  history: [],
  words: { total: 10, reviewedLastDay: 0, dueNow: 10, sample: [] },
  opening: false,
  firstVisit: false,
  userText: 'Hi',
};

test('the Kai chat, the daily opener, the onboarding chat and the plan texts ask for it', () => {
  expect(buildKaiPrompt(ctx).system).toContain(INFORMAL_YOU);
  expect(openerPrompt({ kind: 'streak', learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'B2', name: null, streak: 3 }).system).toContain(INFORMAL_YOU);
  expect(ONBOARDING_SYSTEM).toContain(INFORMAL_YOU);
  expect(TEXTS_SYSTEM).toContain(INFORMAL_YOU);
});

// The calls that build their prompt inline: catch what they send.
function catcher(reply: unknown) {
  const sent: string[] = [];
  const fetchFn = (async (_url: unknown, init?: { body?: unknown }) => {
    sent.push(String(init?.body));
    return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(reply) }] }), { status: 200 });
  }) as unknown as typeof fetch;
  return { sent, fetchFn };
}
const rule = JSON.stringify(INFORMAL_YOU).slice(1, -1); // as it is written inside the JSON body

test('the onboarding reply, Use it, the word question and the script translation ask for it', async () => {
  const reply = catcher({ onScript: false, answer: '', lines: ['Hi'], translations: ['سلام'] });
  await claudeKaiReplier('key', reply.fetchFn).reply({ step: 'topic', text: 'why?', options: [], learningLanguage: 'en', nativeLanguage: 'fa', name: 'Sara', chat: 'target' });
  expect(reply.sent[0]).toContain(rule);

  const judge = catcher({ good: true, lines: ['👍 Good'], verdict: 'Nice 👍' });
  await claudeUseItJudge('key', judge.fetchFn).check({ word: 'shift', translation: 'شیفت', sentence: 'I work a night shift.', learningLanguage: 'English', nativeLanguage: 'Persian', chat: 'target' });
  await claudeUseItJudge('key', judge.fetchFn).short!({ word: 'shift', translation: 'شیفت', sentence: 'I work a night shift.', learningLanguage: 'English', nativeLanguage: 'Persian' });
  expect(judge.sent).toHaveLength(2);
  for (const body of judge.sent) expect(body).toContain(rule);

  const asker = catcher({ lines: ['It means a work period.'] });
  await claudeWordAsker('key', asker.fetchFn).ask({ word: 'shift', translation: 'شیفت', question: 'What is it?', learningLanguage: 'English', nativeLanguage: 'Persian' });
  expect(asker.sent[0]).toContain(rule);

  const script = catcher({ lines: Object.fromEntries(Object.entries(ENGLISH_SCRIPT).map(([k, v]) => [k, v])) });
  await claudeScriptTranslator('key', script.fetchFn).translate('Persian', ENGLISH_SCRIPT);
  expect(script.sent[0]).toContain(rule);
});
