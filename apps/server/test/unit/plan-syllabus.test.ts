import { expect, test } from 'vitest';

import { applyTailoring, claudePlanTailor, outlinePrompt, tailorPrompt } from '../../src/llm/tailor-plan.js';
import { checkSkeleton } from '../../src/plan/check.js';
import type { Learner } from '../../src/plan/learner.js';
import { checkLevel, claudeLevelJudge, judgePrompt, tooRare, type LevelJudge } from '../../src/plan/level.js';
import { placeCore, SYLLABUS, syllabusRule, themeShare } from '../../src/plan/syllabus.js';
import type { SkeletonDeck, Template } from '../../src/plan/template.js';

// Hamid, 2026-12-13: his cousin (A1) studies electrical power engineering, asked for words of his major and got
// "light bulb" in deck 1. A0–A2 plans follow a teacher's core syllabus, the same for everyone at that level; the theme
// is a light flavour. Changed 2026-12-23 (Hamid: "personalization backfires"): the first deck may be personal (not at
// A0, where nothing is), and at every level at most 40% of the decks are about what the learner told us.
const cousin: Learner = { learningLanguage: 'en', nativeLanguage: 'fa', level: 'beginner', knownWords: 500, cefr: 'A1', goal: 'school', goalOther: null, exam: null, wordsPerDay: 10, name: 'Reza', occupation: 'university student of electrical power engineering', targetDate: null, targetNote: null, firstWords: 'words for my major, power engineering', goalAnswer: 'understand my engineering classes' };

const deck = (title: string, items: string[], over: Partial<SkeletonDeck> = {}): SkeletonDeck => ({
  title,
  situation: 's',
  items: items.map((text) => ({ text, kind: 'word' as const, band: 'easy' as const })),
  spares: ['spare a', 'spare b', 'spare c', 'spare d', 'spare e'].map((text) => ({ text: `${title} ${text}`, kind: 'word' as const })),
  ...over,
});
const fill = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => `${prefix} ${i + 1}`);
const core = (n: number) => deck(`Core ${n}`, fill(10, `core${n}`), { core: n, theme: false });
const theme = (n: number) => deck(`Theme ${n}`, fill(10, `theme${n}`), { core: 0, theme: true });
const everyday = (n: number) => deck(`Everyday ${n}`, fill(10, `day${n}`), { core: 0, theme: false });

test('the rule: A0–A2 name the same core topics in order; A0 nothing personal; B1 a short core block; from B1 at most 40% theme decks', () => {
  const a1 = syllabusRule('a1');
  expect(a1).toContain('1. meeting new people');
  expect(a1).toMatch(/same core syllabus/);
  expect(a1).toMatch(/At most 3 theme decks in the whole plan/);
  expect(a1).toMatch(/never before deck 16/);
  expect(a1).toMatch(/voltage/); // the trap named as a bad example
  expect(syllabusRule('a0')).toContain('numbers 1 to 20');
  expect(syllabusRule('a0')).toMatch(/Nothing in this plan is personal/);
  expect(syllabusRule('a2')).toContain('asking for help politely');
  expect(syllabusRule('b1')).toMatch(/next 4 decks are these core topics/);
  for (const from of ['b1', 'b2', 'c1'] as const) expect(syllabusRule(from)).toMatch(/At most 16 of 40 decks are theme decks \(40%\).*at least 24 decks are generic/);
});

test('placeCore: the personal deck first, then the core topics in order, at most themeMax theme decks', () => {
  const decks = [theme(1), everyday(1), core(3), core(1), theme(2), core(2), theme(3), theme(4), everyday(2)];
  const out = placeCore(decks, 'a1');
  expect(out.slice(0, 4).map((d) => d.title)).toEqual(['Theme 1', 'Core 1', 'Core 2', 'Core 3']);
  // A plan shorter than the core block: every other theme deck comes after every other deck.
  expect(out.slice(1, 6).every((d) => !d.theme)).toBe(true);
  expect(out.filter((d) => d.theme)).toHaveLength(SYLLABUS.a1!.themeMax); // the 4th theme deck is left out
  expect(out.filter((d) => !d.theme)).toHaveLength(5); // no core or everyday deck is ever dropped
  // A full plan: after the first deck no theme deck before the end of the core block.
  const long = placeCore([theme(1), theme(2), ...Array.from({ length: 14 }, (_, i) => core(i + 1)), ...Array.from({ length: 20 }, (_, i) => everyday(i + 1))], 'a1');
  expect(themeShare(long, 1 + SYLLABUS.a1!.coreFirst)).toBe(1);
  expect(long.findIndex((d, i) => i > 0 && d.theme)).toBe(1 + SYLLABUS.a1!.coreFirst);
  // Untagged plans (templates, older drafts) are kept as they are.
  const plain = [deck('A', ['x']), deck('B', ['y'])];
  expect(placeCore(plain, 'a1')).toBe(plain);
  expect(placeCore(plain, 'b2')).toBe(plain);
});

test('A0: nothing is personal, no theme deck stays', () => {
  expect(placeCore([theme(1), core(2), core(1), theme(2), everyday(1)], 'a0').map((d) => d.title)).toEqual(['Core 1', 'Core 2', 'Everyday 1']);
});

test.each(['b1', 'b2', 'c1'] as const)('%s: a writer that makes the whole plan about the goal gets at most 40%% theme decks, at every point of the plan', (from) => {
  const decks = [...Array.from({ length: 30 }, (_, i) => theme(i + 1)), ...Array.from({ length: 24 }, (_, i) => everyday(i + 1))];
  const out = placeCore(decks, from);
  expect(out[0]!.title).toBe('Theme 1'); // the first deck is personal
  expect(out.filter((d) => !d.theme)).toHaveLength(24);
  expect(themeShare(out, out.length)).toBe(16); // 16 of 40
  for (let n = 5; n <= out.length; n++) expect(themeShare(out, n) / n).toBeLessThanOrEqual(0.4);
  expect(placeCore(out, from).map((d) => d.title)).toEqual(out.map((d) => d.title)); // running it again changes nothing
});

test('A1 outline: the prompt carries the core syllabus; the skeleton puts the personal deck first, then the core decks in order; core words never see the major', async () => {
  const prompts: string[] = [];
  const fetchFn = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { messages: { content: string }[] };
    const prompt = body.messages[0]!.content;
    prompts.push(prompt);
    const reply = (json: unknown) => new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(json) }], stop_reason: 'end_turn' }));
    if (!prompt.includes('Write the words'))
      // A writer that slips: the major first, then the core topics out of order.
      return reply({ decks: [{ title: 'Power engineering words', situation: 'my major', core: 0, theme: true }, { title: 'My family', situation: 'family', core: 3, theme: false }, { title: 'Meeting people', situation: 'greetings', core: 1, theme: false }, { title: 'Numbers and time', situation: 'numbers', core: 2, theme: false }] });
    const n = (prompt.match(/\n- /g) ?? []).length;
    return reply({ decks: Array.from({ length: n }, () => ({ items: [{ text: 'hello', kind: 'word', band: 'easy' }], spares: [] })) });
  }) as unknown as typeof fetch;
  const out = (await claudePlanTailor('k', fetchFn).skeleton({ learner: cousin, from: 'a1', to: 'a2' })) as { decks: SkeletonDeck[] };
  expect(prompts[0]).toContain('1. meeting new people');
  expect(prompts[0]).toMatch(/"core"/);
  expect(out.decks.map((d) => d.title)).toEqual(['Power engineering words', 'Meeting people', 'Numbers and time', 'My family']);
  expect(out.decks[1]).toMatchObject({ core: 1, theme: false });
  const words = prompts.slice(1);
  const coreCalls = words.filter((p) => p.includes('- Meeting people') || p.includes('- My family'));
  expect(coreCalls.length).toBeGreaterThan(0);
  for (const p of coreCalls) {
    expect(p).not.toContain('power engineering'); // the same words for every A1 learner
    expect(p).not.toContain('Power engineering words (my major)');
  }
  expect(words.find((p) => p.includes('- Power engineering words'))).toMatch(/never a word of experts/);
});

test('C1 outline: the first deck follows the learner, the rest is mostly generic, and a generic deck never sees the job', async () => {
  const learner = { ...cousin, level: 'advanced' as const, cefr: 'C1' };
  const p = outlinePrompt({ learner, from: 'c1', to: 'c2' });
  expect(p).toMatch(/first deck follows what the learner typed/);
  expect(p).toMatch(/at least 24 decks are generic/);
  expect(p).not.toMatch(/core syllabus|situations they need most for their goal/);
  const prompts: string[] = [];
  let outlines = 0;
  const fetchFn = (async (_url: string, init: RequestInit) => {
    const prompt = (JSON.parse(String(init.body)) as { messages: { content: string }[] }).messages[0]!.content;
    const reply = (json: unknown) => new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(json) }], stop_reason: 'end_turn' }));
    if (!prompt.includes('Write the words')) {
      outlines++;
      // The first answer is all about the goal: it is asked for once more.
      const goal = outlines === 1 ? 9 : 4;
      return reply({ decks: Array.from({ length: 10 }, (_, i) => ({ title: i < goal ? `Goal ${i}` : `General ${i}`, situation: 's', theme: i < goal })) });
    }
    prompts.push(prompt);
    return reply({ decks: Array.from({ length: (prompt.match(/\n- /g) ?? []).length }, () => ({ items: [{ text: 'hello', kind: 'word', band: 'easy' }], spares: [] })) });
  }) as unknown as typeof fetch;
  const out = (await claudePlanTailor('k', fetchFn).skeleton({ learner, from: 'c1', to: 'c2' })) as { decks: SkeletonDeck[] };
  expect(outlines).toBe(2);
  expect(out.decks).toHaveLength(10);
  expect(out.decks[0]!.title).toBe('Goal 0');
  for (const words of prompts) expect(words.includes('power engineering')).toBe(!!words.match(/\n- Goal/));
});

const draft = (from: string): Template => ({ id: 'draft', learning: 'en', from, to: 'a2', decks: [core(1), core(2), core(3), everyday(1), everyday(2)] });
const firstDeck = (c: number | undefined) => ({ ...deck('Power engineering basics', fill(12, 'pe')), ...(c === undefined ? {} : { core: c }) });

test('A1 tailoring: a theme first deck (core 0) is deck 1 (Hamid, 2026-12-23), then the core block', () => {
  const t = applyTailoring({ ...draft('a1') }, { firstDeck: firstDeck(0), order: [1, 2, 3, 4, 5], titleTranslations: [] });
  expect(t.decks.slice(0, 4).map((d) => d.title)).toEqual(['Power engineering basics', 'Core 1', 'Core 2', 'Core 3']);
  expect(t).toMatchObject({ personal: true, personalAt: 0 });
  expect(t.decks[0]!.theme).toBe(true);
});

test('A0 tailoring: a deck made for the learner is not used; the core topic they like most may lead', () => {
  const t = applyTailoring(draft('a0'), { firstDeck: firstDeck(0), order: [3, 1, 2, 4, 5], titleTranslations: ['x', 'Kern 3', 'Kern 1', 'Kern 2', 'Alltag 1', 'Alltag 2'] });
  expect(t.decks.map((d) => [d.title, d.titleTranslation ?? null])).toEqual([['Core 3', null], ['Core 1', null], ['Core 2', null], ['Everyday 1', null], ['Everyday 2', null]]);
  expect(t).toMatchObject({ personal: false, personalAt: null });
  const p = tailorPrompt({ learner: { ...cousin, cefr: null, level: 'brand_new' }, from: 'a0', to: 'a1', template: draft('a0') });
  expect(p).toMatch(/"firstDeck": always null/);
});

// Hamid, 2026-12-14 (TestFlight build 25): "deck pictures look shifted by one deck". The pictures were right: the deck
// NAMES in his language were shifted. The model listed "titleTranslations" in the plan's final order (core decks first,
// the theme deck after them, as its prompt says the plan goes), and the code read the first name as the first deck's.
// So "Hello and Goodbye" was called "About me", "About Me" was called "From one to twenty", and so on.
// Since 2026-12-23 that deck is deck 1, so the list and the plan have one order. A list of another length is not used.
test('A1 tailoring with a theme first deck: each deck gets its own name; a list that does not fit is not used', () => {
  const t = applyTailoring(draft('a1'), { firstDeck: firstDeck(0), order: [1, 2, 3, 4, 5], titleTranslations: ['Energietechnik', 'Kern 1', 'Kern 2', 'Kern 3', 'Alltag 1', 'Alltag 2'] });
  expect(t.decks.map((d) => d.titleTranslation)).toEqual(['Energietechnik', 'Kern 1', 'Kern 2', 'Kern 3', 'Alltag 1', 'Alltag 2']);
  const short = applyTailoring(draft('a1'), { firstDeck: firstDeck(0), order: [1, 2, 3, 4, 5], titleTranslations: ['Kern 1', 'Kern 2'] });
  expect(short.decks.every((d) => !d.titleTranslation)).toBe(true);
});

test('tailoring keeps the names where the order is clear: no first deck (A1), a core first deck (A1), any first deck (B2)', () => {
  const none = applyTailoring(draft('a1'), { firstDeck: null, order: [1, 2, 3, 4, 5], titleTranslations: ['Kern 1', 'Kern 2', 'Kern 3', 'Alltag 1', 'Alltag 2'] });
  expect(none.decks.map((d) => d.titleTranslation)).toEqual(['Kern 1', 'Kern 2', 'Kern 3', 'Alltag 1', 'Alltag 2']);
  const coreFirst = applyTailoring(draft('a1'), { firstDeck: { ...deck('Ordering coffee', fill(12, 'cafe')), core: 2 }, order: [1, 3, 4, 5], titleTranslations: ['Kaffee bestellen', 'Kern 1', 'Kern 3', 'Alltag 1', 'Alltag 2'] });
  expect(coreFirst.decks.map((d) => [d.title, d.titleTranslation])).toEqual([['Ordering coffee', 'Kaffee bestellen'], ['Core 1', 'Kern 1'], ['Core 3', 'Kern 3'], ['Everyday 1', 'Alltag 1'], ['Everyday 2', 'Alltag 2']]);
  const b2 = applyTailoring({ ...draft('b2'), from: 'b2' }, { firstDeck: firstDeck(0), order: [1, 2, 3, 4, 5], titleTranslations: ['Energietechnik', 'Kern 1', 'Kern 2', 'Kern 3', 'Alltag 1', 'Alltag 2'] });
  expect(b2.decks.map((d) => d.titleTranslation)).toEqual(['Energietechnik', 'Kern 1', 'Kern 2', 'Kern 3', 'Alltag 1', 'Alltag 2']);
});

test('A1 tailoring: a wish that is a core topic may lead, and the plan\'s own deck of that topic is left out', () => {
  const t = applyTailoring(draft('a1'), { firstDeck: { ...deck('Ordering coffee', fill(12, 'cafe')), core: 2 }, order: [1, 2, 3, 4, 5], titleTranslations: [] });
  expect(t.decks.map((d) => d.title)).toEqual(['Ordering coffee', 'Core 1', 'Core 3', 'Everyday 1', 'Everyday 2']);
  expect(t).toMatchObject({ personal: true, personalAt: 0 });
});

test('the tailor cannot move the core block: an order that puts everyday decks first is put back', () => {
  const t = applyTailoring(draft('a2'), { firstDeck: null, order: [5, 4, 3, 2, 1], titleTranslations: [] });
  expect(t.decks.slice(0, 3).map((d) => d.title)).toEqual(['Core 1', 'Core 2', 'Core 3']);
});

test('B2: the first deck written for the learner stays deck 1 (personalization leads); an untagged one too at A1 (older stand-ins)', () => {
  const b2 = applyTailoring({ ...draft('b2'), from: 'b2' }, { firstDeck: firstDeck(0), order: [1, 2, 3, 4, 5], titleTranslations: [] });
  expect(b2.decks[0]!.title).toBe('Power engineering basics');
  const old = applyTailoring(draft('a1'), { firstDeck: firstDeck(undefined), order: [1, 2, 3, 4, 5], titleTranslations: [] });
  expect(old.decks[0]!.title).toBe('Power engineering basics');
});

test('A1 tailor prompt: the core syllabus, a "core" field for the first deck, and everyday words only', () => {
  const p = tailorPrompt({ learner: cousin, from: 'a1', to: 'a2', template: draft('a1') });
  expect(p).toContain('1. meeting new people');
  expect(p).toMatch(/"core" is 0: a theme deck of everyday words only/);
  expect(p).toContain('[core 1]');
});

test('code check: an English A1 theme deck loses its rare words ("voltage", "transformer"); a core deck keeps everyday ones the list misses', () => {
  expect(tooRare('voltage', 'a1')).toBe(true);
  expect(tooRare('electricity', 'a1')).toBe(false);
  expect(tooRare('light bulb', 'a1')).toBe(false); // a phrase: left to the judge
  expect(tooRare('voltage', 'b1')).toBe(false);
  const out = checkSkeleton(
    [
      deck('Core 1', ['carrot', 'toothbrush', ...fill(8, 'core1')], { core: 1, theme: false }),
      core(2),
      core(3),
      deck('My studies', ['voltage', 'transformer', 'electricity', 'engineer', ...fill(6, 'study')], { core: 0, theme: true, spares: ['class', 'teacher', 'exam', 'study', 'homework'].map((text) => ({ text, kind: 'word' as const })) }),
    ],
    'a1',
    { english: true },
  );
  expect(out[0]!.items.map((i) => i.text)).toContain('carrot');
  expect(out[0]!.items.map((i) => i.text)).toContain('toothbrush');
  const study = out[3]!.items.map((i) => i.text);
  expect(study).not.toContain('voltage');
  expect(study).not.toContain('transformer');
  expect(study.slice(0, 2)).toEqual(['class', 'teacher']);
  expect(study).toContain('electricity');
});

test('the judge as a teacher: an A1 deck is judged when asked (teacher check), theme traps are swapped, the verdict is reported', async () => {
  const seen: string[] = [];
  const judge: LevelJudge = {
    judge: async ({ deck: d }) => (seen.push(d.title), { verdicts: [{ text: 'voltage', replacement: { text: 'class', kind: 'word' }, way: 'theme' }], teacher: { fit: false, note: 'too technical for A1' } }),
  };
  const { decks, report } = await checkLevel([deck('My studies', ['voltage', 'university'])], { language: 'en', from: 'a1', judge, teacher: true });
  expect(seen).toEqual(['My studies']);
  expect(decks[0]!.items.map((i) => i.text)).toEqual(['class', 'university']); // the judge's everyday item, not a spare
  expect(report.teacher).toEqual([{ deck: 'My studies', fit: false, note: 'too technical for A1' }]);
  expect(report.traps).toEqual([{ deck: 'My studies', from: 'voltage', to: 'class' }]);
});

test('the judge prompt asks the teacher question from A0 to B1, with the theme-trap example; not from B2', () => {
  const input = { language: 'English', knownWords: null, deck: deck('My studies', ['voltage']) };
  for (const from of ['a0', 'a1', 'a2', 'b1'] as const) {
    const p = judgePrompt({ ...input, from });
    expect(p).toMatch(/"teacherFit"/);
    expect(p).toMatch(/"themeTrap"/);
    expect(p).toMatch(/voltage/);
  }
  // B1: the theme may grow, so a job deck in plain work words is fine; only experts' words are traps.
  expect(judgePrompt({ ...input, from: 'b1' })).toMatch(/At B1 a deck for the learner's job or field is fine/);
  expect(judgePrompt({ ...input, from: 'a1' })).not.toMatch(/At B1/);
  expect(judgePrompt({ ...input, from: 'b2' })).not.toMatch(/teacherFit/);
});

test('the real judge reads the teacher verdict and the theme traps; an A1 deck is never "too easy"', async () => {
  let schema: { properties: Record<string, unknown> } | null = null;
  const fetchFn = (async (_url: string, init: RequestInit) => {
    schema = JSON.parse(String(init.body)).output_config.format.schema;
    const text = JSON.stringify({ tooEasy: [{ text: 'hello', replacement: { text: 'greetings', kind: 'word' } }], tooHard: [], teacherFit: false, teacherNote: 'A teacher would not teach this at A1.', themeTrap: [{ text: 'voltage', replacement: { text: 'class', kind: 'word' } }] });
    return new Response(JSON.stringify({ content: [{ type: 'text', text }], stop_reason: 'end_turn' }));
  }) as unknown as typeof fetch;
  const answer = await claudeLevelJudge('k', fetchFn).judge({ language: 'English', from: 'a1', knownWords: null, deck: deck('My studies', ['hello', 'voltage']) });
  expect(Object.keys(schema!.properties)).toContain('themeTrap');
  expect(answer).toEqual({ verdicts: [{ text: 'voltage', replacement: { text: 'class', kind: 'word' }, way: 'theme' }], teacher: { fit: false, note: 'A teacher would not teach this at A1.' } });
});

// Coordinator, 2026-12-13 (seen in the trap eval): at A2 the judge's "too easy" list swapped core everyday words
// ("morgens", "heißen") for rarer ones ("plaudern", "der Smalltalk"). At A0–A2 the judge's too-easy list is not used:
// only the frequency floor of docs/vocab-engine.md 2.6 (English, A2: the 300 most common forms) makes a word too easy.
test('A2: the judge never swaps an everyday word as "too easy"; too-hard items and theme traps still are swapped', async () => {
  const judge: LevelJudge = {
    judge: async () => [
      { text: 'morgens', replacement: { text: 'plaudern', kind: 'word' }, way: 'easy' },
      { text: 'heißen', replacement: { text: 'der Smalltalk', kind: 'word' } }, // no way = too easy
      { text: 'das Dachgeschoss', replacement: { text: 'der Balkon', kind: 'word' }, way: 'hard' },
      { text: 'den Blutdruck messen', replacement: { text: 'Wie fühlen Sie sich?', kind: 'phrase' }, way: 'theme' },
    ],
  };
  const d = deck('Mein Alltag', ['morgens', 'heißen', 'das Dachgeschoss', 'den Blutdruck messen'], { core: 2, theme: false });
  const { decks } = await checkLevel([d], { language: 'de', from: 'a2', judge, teacher: true });
  expect(decks[0]!.items.map((i) => i.text)).toEqual(['morgens', 'heißen', 'der Balkon', 'Wie fühlen Sie sich?']);
  // From B1 the judge's too-easy list is used as before.
  const b1 = await checkLevel([d], { language: 'de', from: 'b1', judge });
  expect(b1.decks[0]!.items.map((i) => i.text)).not.toContain('morgens');
});

test('A2: the real judge is told nothing is too easy and its too-easy list is not read', async () => {
  const input = { language: 'German', knownWords: 1200, deck: deck('Mein Alltag', ['morgens']) };
  expect(judgePrompt({ ...input, from: 'a2' })).toMatch(/nothing is too easy: leave "tooEasy" empty/);
  expect(judgePrompt({ ...input, from: 'b1' })).not.toMatch(/leave "tooEasy" empty/);
  const fetchFn = (async () => new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ tooEasy: [{ text: 'morgens', replacement: { text: 'plaudern', kind: 'word' } }], tooHard: [], teacherFit: true, teacherNote: 'ok', themeTrap: [] }) }], stop_reason: 'end_turn' }))) as unknown as typeof fetch;
  expect(await claudeLevelJudge('k', fetchFn).judge({ ...input, from: 'a2' })).toEqual({ verdicts: [], teacher: { fit: true, note: 'ok' } });
});
