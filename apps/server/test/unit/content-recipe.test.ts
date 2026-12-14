import { expect, test } from 'vitest';

import { CONTENT_RULES, MIX, mixCounts, mixText } from '../../src/plan/content-rules.js';
import { askJson, JUDGE_MODEL, WRITER_MODEL } from '../../src/plan/model.js';
import { tailorPrompt, claudePlanTailor } from '../../src/llm/tailor-plan.js';
import { claudeContentMaker } from '../../src/plan/card-content.js';
import { claudeLevelJudge } from '../../src/plan/level.js';
import { deckPrompt } from '../../src/llm/make-deck.js';
import { LEVEL_CODES } from '../../src/plan/template.js';
import type { Learner } from '../../src/plan/learner.js';
import { makeTemplate } from '../fixtures/plan.js';

// The content recipe (docs/content-recipe.md, Hamid 2026-12-07): one set of rules and one mix table for every deck,
// gpt-6.2-astra writes all content, the old Claude model is the backup, Claude Fable checks the level.

test('the mix table is Hamid’s: beginners mostly words and no idioms, advanced mostly collocations and phrases', () => {
  expect(MIX.a1).toEqual({ word: 14, collocation: 2, phrase: 4, idiom: 0 });
  expect(MIX.a0).toEqual(MIX.a1);
  expect(MIX.a2).toEqual({ word: 12, collocation: 4, phrase: 4, idiom: 0 });
  expect(MIX.b1).toEqual({ word: 9, collocation: 5, phrase: 5, idiom: 1 });
  expect(MIX.b2).toEqual({ word: 7, collocation: 6, phrase: 5, idiom: 2 });
  expect(MIX.c1).toEqual({ word: 5, collocation: 7, phrase: 6, idiom: 2 });
  expect(MIX.c2).toEqual({ word: 4, collocation: 8, phrase: 6, idiom: 2 });
});

test('the mix scales to any deck size and always adds up to it', () => {
  for (const level of LEVEL_CODES)
    for (let size = 10; size <= 30; size++) {
      const m = mixCounts(level, size);
      expect(m.word + m.collocation + m.phrase + m.idiom).toBe(size);
      if (level === 'a0' || level === 'a1' || level === 'a2') expect(m.idiom).toBe(0);
    }
  expect(mixCounts('c2', 20)).toEqual(MIX.c2);
  expect(mixText('a1', 10)).toContain('7 words');
  expect(mixText('a1', 10)).toContain('no idioms');
});

test('the rules name the bad A1 item and the bad C2 word, and ask for daily-life language', () => {
  expect(CONTENT_RULES).toContain('la cesta de la compra');
  expect(CONTENT_RULES).toContain('perspicacious');
  expect(CONTENT_RULES).toMatch(/daily life/i);
  expect(CONTENT_RULES).toContain('at most 12 words');
});

const learner: Learner = { learningLanguage: 'es', nativeLanguage: 'fa', level: 'beginner', knownWords: 300, cefr: 'A1', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: 'Hamid', occupation: null, targetDate: null, targetNote: null, firstWords: 'shopping' };

test('plan decks: the mix counts, the rules, no old quarter-stretch mix (since 2026-12-14 beginners from A1 have bit-above items; test/unit/word-mix.test.ts)', () => {
  const p = tailorPrompt({ learner, from: 'a1', to: 'a2', template: makeTemplate('es-a1-a2', 3, 12) });
  expect(p).not.toContain('a quarter stretch');
  expect(p).toContain('no idioms');
  expect(p).toContain('words,');
  expect(p).not.toContain('harder items');
});

test('the old deck prompt ("Make your own deck") uses the same rules and mix, not the stretch mix', () => {
  const p = deckPrompt({ topic: 'shopping', learningLanguage: 'es', nativeLanguage: 'fa', cefr: 'A1', level: 'beginner', knownWords: null, goal: 'travel', goalOther: null, interests: [], wordCount: 20 });
  expect(p).toContain('14 words');
  expect(p).not.toContain('stretch');
  expect(p).not.toContain('surely knows already');
  expect(p).toContain('la cesta de la compra');
});

const openAi = (text: string) => ({ output: [{ type: 'message', content: [{ type: 'output_text', text }] }], status: 'completed' });
const claude = (text: string) => ({ content: [{ type: 'text', text }] });

function fakeFetch(answers: Record<string, () => Response>, seen: { url: string; body: Record<string, unknown> }[]) {
  return (async (url: string, init?: { body?: string }) => {
    seen.push({ url, body: JSON.parse(init?.body ?? '{}') });
    const host = new URL(url).host;
    return answers[host]!();
  }) as unknown as typeof fetch;
}

test('with an OpenAI key, gpt-6.2-astra writes, with the JSON schema', async () => {
  const seen: { url: string; body: Record<string, unknown> }[] = [];
  const fetchFn = fakeFetch({ 'api.openai.com': () => new Response(JSON.stringify(openAi('{"a": 1}'))) }, seen);
  const out = await askJson({ apiKey: 'c', openaiKey: 'o', fetchFn, model: 'claude-sonnet-5-5', system: 's', prompt: 'p', schema: { type: 'object' }, maxTokens: 100, timeoutMs: 1000 });
  expect(out).toEqual({ a: 1 });
  expect(seen).toHaveLength(1);
  expect(seen[0]!.url).toBe('https://api.openai.com/v1/responses');
  expect(seen[0]!.body.model).toBe(WRITER_MODEL);
  expect(WRITER_MODEL).toBe('gpt-6.2-astra');
  expect((seen[0]!.body.text as { format: { type: string } }).format.type).toBe('json_schema');
});

test('when OpenAI fails, the Claude model of the task does it (the learner never waits on an error)', async () => {
  const seen: { url: string; body: Record<string, unknown> }[] = [];
  const fetchFn = fakeFetch({ 'api.openai.com': () => new Response('busy', { status: 503 }), 'api.anthropic.com': () => new Response(JSON.stringify(claude('{"b": 2}'))) }, seen);
  const out = await askJson({ apiKey: 'c', openaiKey: 'o', fetchFn, model: 'claude-sonnet-5-5', system: 's', prompt: 'p', schema: { type: 'object' }, maxTokens: 100, timeoutMs: 1000 });
  expect(out).toEqual({ b: 2 });
  expect(seen.map((s) => s.url)).toEqual(['https://api.openai.com/v1/responses', 'https://api.anthropic.com/v1/messages']);
  expect(seen[1]!.body.model).toBe('claude-sonnet-5-5');
});

test('an answer OpenAI cut off also goes to the backup', async () => {
  const seen: { url: string; body: Record<string, unknown> }[] = [];
  const fetchFn = fakeFetch({ 'api.openai.com': () => new Response(JSON.stringify({ ...openAi('{"a": '), status: 'incomplete' })), 'api.anthropic.com': () => new Response(JSON.stringify(claude('{"b": 2}'))) }, seen);
  expect(await askJson({ apiKey: 'c', openaiKey: 'o', fetchFn, model: 'claude-fable-5-2', system: 's', prompt: 'p', schema: { type: 'object' }, maxTokens: 100, timeoutMs: 1000 })).toEqual({ b: 2 });
});

test('the plan and the cards go to astra when the server has an OpenAI key', async () => {
  const seen: { url: string; body: Record<string, unknown> }[] = [];
  const fetchFn = fakeFetch({ 'api.openai.com': () => new Response(JSON.stringify(openAi('{"firstDeck": null, "order": [1,2,3], "titleTranslations": [], "cards": []}'))) }, seen);
  await claudePlanTailor('c', fetchFn, 'o').tailor({ learner, from: 'a1', to: 'a2', template: makeTemplate('es-a1-a2', 3, 12) });
  await claudeContentMaker('c', fetchFn, 'o').content(learner, { title: 'Shop', situation: null }, [{ text: 'el pan' }]);
  expect(seen.map((s) => s.body.model)).toEqual([WRITER_MODEL, WRITER_MODEL]);
});

test('the level check is Claude Fable: another company than the writer', async () => {
  const seen: { url: string; body: Record<string, unknown> }[] = [];
  const fetchFn = fakeFetch({ 'api.anthropic.com': () => new Response(JSON.stringify(claude('{"tooEasy": []}'))) }, seen);
  await claudeLevelJudge('c', fetchFn).judge({ language: 'Spanish', from: 'b1', knownWords: null, deck: { title: 'x', items: [{ text: 'el pan', kind: 'word', band: 'at_level' }] } });
  expect(seen[0]!.body.model).toBe(JUDGE_MODEL);
  expect(JUDGE_MODEL).toBe('claude-fable-5-2');
});

test('a deck of more than 15 words is written in two halves at the same time, and the cards come back in order', async () => {
  const seen: { url: string; body: Record<string, unknown> }[] = [];
  const fetchFn = (async (url: string, init?: { body?: string }) => {
    const body = JSON.parse(init?.body ?? '{}');
    seen.push({ url, body });
    const asked = [...String(body.input).matchAll(/^\d+\. (w\d+)$/gm)].map((m) => m[1]);
    return new Response(JSON.stringify(openAi(JSON.stringify({ cards: asked.map((w) => ({ word: w, translation: 't', example: `I use *${w}*.`, example_translation: 'x', picture: 'p' })) }))));
  }) as unknown as typeof fetch;
  const words = Array.from({ length: 25 }, (_, i) => ({ text: `w${i + 1}` }));
  const cards = await claudeContentMaker('c', fetchFn, 'o').content(learner, { title: 'Shop', situation: null }, words);
  expect(seen).toHaveLength(2);
  expect(cards.map((c) => c.word)).toEqual(words.map((w) => w.text));
  seen.length = 0;
  await claudeContentMaker('c', fetchFn, 'o').content(learner, { title: 'Shop', situation: null }, words.slice(0, 15));
  expect(seen).toHaveLength(1);
});

// Hamid, 2026-12-08: the strongest models make every piece of content. No Sonnet or Haiku for words, translations,
// examples, meanings, deck titles, the deck plan, Kai's script or the word test.
test('content is made with the strongest models only: Claude Fable when there is no OpenAI key, never Sonnet or Haiku', async () => {
  const { claudeDeckMaker, claudeDeckPlanner } = await import('../../src/llm/claude.js');
  const { claudeWordPackMaker } = await import('../../src/llm/word-pack.js');
  const models: string[] = [];
  const fetchFn = (async (_url: unknown, init?: { body?: unknown }) => {
    models.push((JSON.parse(String(init?.body)) as { model: string }).model);
    return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{}' }] }), { status: 200 });
  }) as unknown as typeof fetch;
  const deck = { topic: 'travel', learningLanguage: 'de', nativeLanguage: 'fa', cefr: 'A2', level: 'beginner', knownWords: null, goal: 'travel', goalOther: null, interests: [], wordCount: 10 } as Parameters<ReturnType<typeof claudeDeckMaker>['cards']>[0];
  await claudeDeckMaker('k', fetchFn).cards(deck).catch(() => null);
  await claudeDeckMaker('k', fetchFn).propose(deck).catch(() => null);
  await claudeDeckPlanner('k', fetchFn).plan({ learningLanguage: 'de', nativeLanguage: 'fa', level: 'beginner', knownWords: null, goal: 'travel', goalOther: null, interests: [], have: [] } as never).catch(() => null);
  await claudeWordPackMaker('k', fetchFn).make('Swahili');
  expect(models).toEqual(['claude-fable-5-2', 'claude-fable-5-2', 'claude-fable-5-2', 'claude-fable-5-2']);
});

test('the word test: gpt-6.2-astra writes it with an OpenAI key, Claude Fable is the backup', async () => {
  const { claudeWordPackMaker } = await import('../../src/llm/word-pack.js');
  const words = (p: string) => Array.from({ length: 20 }, (_, i) => `${p}${i}`);
  const answer = { known: true, A: words('a'), B: words('b'), C: words('c') };
  const seen: string[] = [];
  const fetchFn = (async (url: unknown, init?: { body?: unknown }) => {
    seen.push((JSON.parse(String(init?.body)) as { model: string }).model);
    if (String(url).includes('openai')) return new Response(JSON.stringify({ status: 'completed', output_text: JSON.stringify(answer) }), { status: 200 });
    return new Response('', { status: 500 });
  }) as unknown as typeof fetch;
  expect(await claudeWordPackMaker('k', fetchFn, 'o').make('Swahili')).toEqual({ A: answer.A, B: answer.B, C: answer.C });
  expect(seen).toEqual([WRITER_MODEL]);
});

test('A0–B1 items are everyday words: a topic never makes a hard word right (Hamid, 2026-12-08)', () => {
  expect(CONTENT_RULES).toMatch(/A0–B1/);
  expect(CONTENT_RULES).toContain('das Dachgeschoss');
  expect(CONTENT_RULES).toContain('die Miete');
});
