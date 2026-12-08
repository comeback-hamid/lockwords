import { expect, test } from 'vitest';

import { applyChange, changePrompt, claudePlanChanger, editPrompt, fixturePlanChanger, newDecksPrompt, type ChangeDeck, type ChangeInput } from '../../src/llm/change-plan.js';
import { afterChangeChoices, MENU, toChoices } from '../../src/kai/abilities/plan.js';
import { buildKaiPrompt, KaiAnswerSchema, type KaiContext } from '../../src/llm/kai-chat.js';
import { checkSkeleton } from '../../src/plan/check.js';
import type { Learner } from '../../src/plan/learner.js';

// Stream H: Kai changes the plan. The rules that need no database and no model.

const deck = (n: number, title = `Deck ${n}`, size = 20): ChangeDeck => ({
  id: `d${n}`,
  title,
  titleTranslation: null,
  situation: `When you need deck ${n}.`,
  items: Array.from({ length: size }, (_, i) => ({ text: `word ${n}-${i + 1}`, kind: 'word' as const, band: (['easy', 'at_level', 'at_level', 'stretch'] as const)[i % 4]! })),
  spares: Array.from({ length: 5 }, (_, i) => ({ text: `spare ${n}-${i + 1}`, kind: 'word' as const })),
});
const decks = [deck(1), deck(2, 'Travel problems'), deck(3), deck(4)];
const newDeck = (title: string, size = 20) => ({ title, titleTranslation: 'T', situation: 'S', items: Array.from({ length: size }, (_, i) => ({ text: `${title} ${i + 1}`, kind: 'phrase', band: 'at_level' })), spares: Array.from({ length: 5 }, (_, i) => ({ text: `${title} spare ${i + 1}`, kind: 'phrase' })) });
const apply = (raw: unknown, taken: string[] = []) => applyChange({ decks, from: 'b1', taken }, raw);
const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 2000, cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'Maya', occupation: 'designer', targetDate: null, targetNote: null, firstWords: null };

test('the check takes words the learner already has: they are dropped from the checked decks', () => {
  const [d] = checkSkeleton([{ title: 'New', items: Array.from({ length: 20 }, (_, i) => ({ text: `w${i}`, kind: 'word' as const, band: 'easy' as const })) }], 'b1', { taken: ['W3', 'w7 '] });
  expect(d!.items.map((i) => i.text)).not.toContain('w3');
  expect(d!.items).toHaveLength(18);
});

test('remove: the deck leaves, the others are kept as they are', () => {
  const r = apply({ remove: [2] });
  expect(r.decks).toEqual([{ kind: 'keep', id: 'd1' }, { kind: 'remove', id: 'd2' }, { kind: 'keep', id: 'd3' }, { kind: 'keep', id: 'd4' }]);
  expect(r.adds).toEqual([]);
  expect(r.summary).toEqual({ added: [], harder: [], changed: [], removed: ['Travel problems'] });
});

test('edit: dropped words leave, new words join, "harder" is counted as harder', () => {
  const r = apply({ edit: [{ deck: 1, harder: true, drop: ['WORD 1-1', 'word 1-5'], add: [{ text: 'follow up', kind: 'phrasal_verb', band: 'stretch' }] }, { deck: 3, add: [{ text: 'run into', kind: 'phrasal_verb', band: 'at_level' }] }] });
  const first = r.decks[0]!;
  expect(first.kind).toBe('edit');
  const words = first.kind === 'edit' ? first.deck.items.map((i) => i.text) : [];
  expect(words).toHaveLength(19);
  expect(words).toContain('follow up');
  expect(words).not.toContain('word 1-1');
  expect(first.kind === 'edit' && first.deck.spares).toHaveLength(5);
  expect(r.summary).toEqual({ added: [], harder: ['Deck 1'], changed: ['Deck 3'], removed: [] });
});

test('add: a new deck goes after the deck it names (0 = first); a deck that is too small is left out', () => {
  const r = apply({ add: [{ after: 2, deck: newDeck('Cooking at home') }, { after: 0, deck: newDeck('In the kitchen') }, { after: 4, deck: newDeck('Tiny', 4) }] });
  expect(r.adds.map((a) => [a.after, a.deck.title])).toEqual([[null, 'In the kitchen'], ['d2', 'Cooking at home']]);
  expect(r.adds[0]!.deck.items).toHaveLength(20);
  expect(r.summary.added).toEqual(['In the kitchen', 'Cooking at home']);
});

test('no word is in the plan twice: a new word the learner already has is dropped', () => {
  const r = apply({ edit: [{ deck: 1, add: [{ text: 'Word 2-3', kind: 'word', band: 'easy' }, { text: 'taken word', kind: 'word', band: 'easy' }, { text: 'fresh', kind: 'word', band: 'easy' }] }] }, ['Taken word']);
  const words = r.decks[0]!.kind === 'edit' ? r.decks[0]!.deck.items.map((i) => i.text) : [];
  expect(words).toContain('fresh');
  expect(words).not.toContain('Word 2-3');
  expect(words).not.toContain('taken word');
});

test('level rules: an A0 learner gets no idiom', () => {
  const r = applyChange({ decks: [deck(1, 'Deck 1', 12)], from: 'a0', taken: [] }, { edit: [{ deck: 1, add: [{ text: 'piece of cake', kind: 'idiom', band: 'stretch' }, { text: 'thanks', kind: 'word', band: 'easy' }] }] });
  const words = r.decks[0]!.kind === 'edit' ? r.decks[0]!.deck.items.map((i) => i.text) : [];
  expect(words).toContain('thanks');
  expect(words).not.toContain('piece of cake');
});

test('an edit that would empty a deck is not made: the deck stays as it is', () => {
  const r = apply({ edit: [{ deck: 1, drop: decks[0]!.items.map((i) => i.text) }, { deck: 3, harder: true, drop: ['word 3-1'], add: [{ text: 'tougher', kind: 'word', band: 'stretch' }] }] });
  expect(r.decks[0]).toEqual({ kind: 'keep', id: 'd1' });
  expect(r.summary.harder).toEqual(['Deck 3']);
});

test('a bad answer throws: wrong shape, nothing changed, or more than half of the decks removed', () => {
  expect(() => apply({ remove: 'all' })).toThrow();
  expect(() => apply({})).toThrow(/nothing/);
  expect(() => apply({ edit: [{ deck: 9, drop: ['x'] }], remove: [7] })).toThrow(/nothing/);
  expect(() => apply({ remove: [1, 2, 3] })).toThrow(/too many/);
  expect(apply({ remove: [1, 2] }).summary.removed).toHaveLength(2);
});

test('the prompt carries the request, the level, the decks that can change with their words, and the decks that cannot', () => {
  const input: ChangeInput = { learner, from: 'b1', to: 'b2', request: 'More phrasal verbs, no travel', decks, fixed: ['Your job interview'] };
  const p = changePrompt(input);
  for (const part of ['More phrasal verbs, no travel', 'B1', '2. Travel problems', 'word 2-3', 'Your job interview', 'designer']) expect(p).toContain(part);
});

test('the stand-in: harder changes every deck, "no travel" removes the travel deck, "about cooking" adds a deck', async () => {
  const input: ChangeInput = { learner, from: 'b1', to: 'b2', request: 'too easy, make it harder', decks, fixed: [] };
  expect(apply(await fixturePlanChanger.change(input)).summary.harder).toHaveLength(4);
  const r = apply(await fixturePlanChanger.change({ ...input, request: 'no travel decks, add decks about cooking' }));
  expect(r.summary.removed).toEqual(['Travel problems']);
  expect(r.summary.added).toHaveLength(1);
  expect(r.adds[0]!.deck.items.length).toBeGreaterThanOrEqual(20);
});

// ---- Kai's side: the prompt, the answer shape, the options ----
const kaiCtx = (over: Partial<KaiContext> = {}): KaiContext => ({ name: 'Maya', learningLanguage: 'English', nativeLanguage: 'Spanish', cefr: 'A1', knownWords: 300, goal: 'work', goalOther: null, interests: [], notes: [], history: [], words: { total: 0, reviewedLastDay: 0, dueNow: 0, sample: [] }, opening: false, firstVisit: false, userText: 'too easy', ...over });

test('Kai’s prompt: the plan rules, what can change, and the options in the learner’s language', () => {
  const p = buildKaiPrompt(kaiCtx({ plan: { goalWords: 550, decks: 40, canChange: 37, titles: ['Travel problems'], working: false } }));
  for (const rule of ['"planChange"', 'Only decks they have not started', 'Never say it is done', '"optionTranslations"', 'in Spanish']) expect(p.system).toContain(rule);
  expect(p.user).toContain('37 of the decks are not started and can change, for example "Travel problems"');
  // The plan's size is the number on the Decks tab's band, never a fixed 1,000.
  expect(p.user).toContain('their next 550 words, in 40 decks');
  expect(p.user).toContain('"Your next 550 words"');
  expect(`${p.system}\n${p.user}`).not.toContain('1,000');
  expect(buildKaiPrompt(kaiCtx({ plan: { goalWords: 1200, decks: 44, canChange: 40, titles: [], working: false } })).user).toContain('their next 1,200 words');
  expect(buildKaiPrompt(kaiCtx({ plan: { goalWords: 550, decks: 40, canChange: 37, titles: [], working: true } })).user).toContain('changing their plan right now');
  expect(buildKaiPrompt(kaiCtx({ plan: null })).user).toContain('no plan yet');
});

test('Kai’s prompt after a change: what changed, two lines, the two options; after a failed one: nothing is lost', () => {
  const done = buildKaiPrompt(kaiCtx({ userText: null, event: { planChanged: { state: 'done', added: ['Cooking at home'], harder: 8, changed: 0, removed: ['Travel problems'] } } })).user;
  for (const part of ['new decks: "Cooking at home"', '8 decks are one step harder', 'removed: "Travel problems"', 'did not change', '"Change something else", "Show my plan"']) expect(done).toContain(part);
  expect(done).not.toContain('The learner now says');
  const failed = buildKaiPrompt(kaiCtx({ userText: null, event: { planChanged: { state: 'failed', added: [], harder: 0, changed: 0, removed: [] } } })).user;
  expect(failed).toContain('did not work');
  expect(failed).toContain('nothing is lost');
});

test('the answer shape: "planChange" is text or nothing; option translations are extra and never fail the lines', () => {
  const lines = [{ text: 'On it!', translation: '¡Voy!' }];
  expect(KaiAnswerSchema.parse({ lines, planChange: '  Make it harder.  ' }).planChange).toBe('Make it harder.');
  expect(KaiAnswerSchema.parse({ lines, planChange: '' }).planChange).toBeUndefined();
  expect(KaiAnswerSchema.parse({ lines, planChange: null }).planChange).toBeUndefined();
  expect(KaiAnswerSchema.parse({ lines, options: ['a'], optionTranslations: ['b'] }).optionTranslations).toEqual(['b']);
  expect(KaiAnswerSchema.parse({ lines, options: ['a'], optionTranslations: 'no' }).optionTranslations).toBeUndefined();
});

test('options: a translation only when there is one for each; the opening always has its four; "Show my plan" carries its action', () => {
  expect(toChoices(['a', 'b'], ['x', 'y'])).toEqual([{ text: 'a', translation: 'x', action: null }, { text: 'b', translation: 'y', action: null }]);
  expect(toChoices(['a', 'b'], ['x'])).toEqual([{ text: 'a', translation: null, action: null }, { text: 'b', translation: null, action: null }]);
  expect(toChoices(['only one'], undefined, MENU).map((c) => c.text)).toEqual([...MENU]);
  expect(afterChangeChoices(['Otra cosa', 'Ver mi plan'], ['Change something else', 'Show my plan']).map((c) => c.action)).toEqual([null, 'show_plan']);
  expect(afterChangeChoices([], undefined).map((c) => c.text)).toEqual(['Change something else', 'Show my plan']);
});

// ---- The real changer: one strong call says what changes, the fast model writes the words in parallel ----
test('the real changer: one strong call, then the words in smaller calls; a word call that fails loses only its decks', async () => {
  const many = Array.from({ length: 8 }, (_, i) => deck(i + 1));
  const input: ChangeInput = { learner, from: 'b1', to: 'b2', request: 'harder, and add cooking', decks: many, fixed: ['Your job interview'] };
  const sent: { model: string; prompt: string }[] = [];
  const answer = (body: unknown) => new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(body) }] }), { status: 200 });
  const fake: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init!.body)) as { model: string; messages: { content: string }[] };
    const prompt = body.messages[0]!.content;
    sent.push({ model: body.model, prompt });
    if (sent.length === 1) return answer({ remove: [3], edit: [{ decks: [1, 2, 3, 4, 5, 6, 7, 8], harder: true, instruction: 'Swap easy words for harder ones.' }], add: [{ after: 0, title: 'Cooking at home', titleTranslation: 'Cocinar en casa', situation: 'When you cook.' }] });
    if (prompt.includes('new decks')) return answer({ decks: [{ items: Array.from({ length: 22 }, (_, i) => ({ text: `cook ${i}`, kind: 'word', band: 'at_level' })), spares: Array.from({ length: 5 }, (_, i) => ({ text: `chef ${i}`, kind: 'word' })) }] });
    if (prompt.includes('Deck 8')) return new Response('down', { status: 500 }); // the second group of decks fails
    const count = (prompt.match(/What to do:/g) ?? []).length;
    return answer({ decks: Array.from({ length: count }, (_, i) => ({ drop: [`word ${[1, 2, 4, 5, 6, 7][i]}-1`], add: [{ text: `tough ${i}`, kind: 'word', band: 'stretch' }], spares: [] })) });
  };
  const raw = await claudePlanChanger('key', fake).change(input);
  expect(sent[0]!.model).toBe('claude-fable-5-2');
  expect(sent.slice(1).map((s) => s.model)).toEqual(['claude-fable-5-2', 'claude-fable-5-2', 'claude-fable-5-2']); // Hamid, 2026-12-08: no Sonnet for content
  expect(sent[1]!.prompt + sent[2]!.prompt + sent[3]!.prompt).toContain('Swap easy words for harder ones.');
  const r = applyChange({ decks: many, from: 'b1', taken: [] }, raw);
  // Deck 3 is removed, so it is not edited; decks 1, 2, 4, 5, 6, 7 are one group (6 per call); deck 8 was alone in the failed call.
  expect(r.summary).toEqual({ added: ['Cooking at home'], harder: ['Deck 1', 'Deck 2', 'Deck 4', 'Deck 5', 'Deck 6', 'Deck 7'], changed: [], removed: ['Deck 3'] });
  expect(r.decks.at(-1)).toEqual({ kind: 'keep', id: 'd8' });
  expect(r.adds[0]).toMatchObject({ after: null, deck: { title: 'Cooking at home', titleTranslation: 'Cocinar en casa' } });
});

test('the word prompts: the decks with their words and what to do; a new deck is told the words the plan already has', () => {
  const input: ChangeInput = { learner, from: 'b1', to: 'b2', request: 'More phrasal verbs', decks, fixed: [] };
  const edit = editPrompt(input, [{ deck: decks[1]!, harder: false, instruction: 'Add phrasal verbs.' }]);
  for (const part of ['1. Travel problems', 'word 2-1 [easy]', 'What to do: Add phrasal verbs.', 'More phrasal verbs', 'B1']) expect(edit).toContain(part);
  const fresh = newDecksPrompt(input, [{ title: 'Cooking at home', situation: 'When you cook.' }]);
  for (const part of ['- Cooking at home (When you cook.)', 'word 4-20', 'exactly 5 "spares"', '30 items']) expect(fresh).toContain(part);
});
