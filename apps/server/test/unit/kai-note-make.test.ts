import { expect, test } from 'vitest';

import { makeNote, type NoteMakeInput } from '../../src/kai/note-make.js';
import type { NoteWord } from '../../src/kai/note.js';
import { checkerPrompt, CHECKER_MODEL, fixtureNoteChecker, fixtureNoteWriter, NoteAnswerSchema, NoteCheckSchema, WRITER_MODEL, writerPrompt, type NoteCheckInput, type NoteWriterInput } from '../../src/llm/kai-note.js';

// Kai chat step 1, part A (design D5 to D7): what the writer and the checker are asked, and the chain that makes one
// note: writer → code checks → checker → one rewrite → the safe note. No real model here.

const word = (w: string, over: Partial<NoteWord> = {}): NoteWord => ({ cardId: `id-${w}`, word: w, translation: `${w} (es)`, example: `I like my **${w}**.`, exampleTranslation: `Me gusta mi ${w}.`, hard: false, due: false, age: 5, ...over });
const WORDS = ['trip', 'ticket', 'bag'].map((w) => word(w));
const input = (over: Partial<NoteMakeInput> = {}): NoteMakeInput => ({
  kind: 'close_word', next: 'second_meaning', asks: false, candidates: WORDS, cefr: 'B1', learningLanguage: 'English', nativeLanguage: 'Spanish', languages: { learning: 'en', own: 'es' },
  name: 'Maya', about: { goal: 'travel', job: 'nurse' }, given: [{ word: 'hotel', kind: 'family' }],
  safeLine: (w) => ({ text: `You know **${w}**. Here it is in a sentence:`, translation: `Ya conoces ${w}. Aquí está en una frase:` }),
  deadline: Date.now() + 40_000,
  ...over,
});
const good = (w = 'trip') => ({
  pick: 0,
  lines: [{ text: `You know **${w}**. A **journey** is a long ${w}.`, translation: `Ya conoces ${w}. Un journey es un ${w} largo.` }],
  example: { text: `Our ${w} to the hospital was short.`, translation: `Nuestro ${w} al hospital fue corto.` },
  second: { word: 'journey', translation: 'viaje largo', example: 'The journey took two days.', exampleTranslation: 'El viaje duró dos días.' },
  about: { text: 'I had a long journey once', translation: 'Una vez tuve un viaje largo' },
});
const pass = { ok: true, sure: true, levelOk: true, problem: null };
type Calls = { written: NoteWriterInput[]; checked: NoteCheckInput[] };
const models = (writes: unknown[], checks: unknown[]) => {
  const calls: Calls = { written: [], checked: [] };
  const next = (list: unknown[]) => {
    const v = list.shift();
    if (v instanceof Error) throw v;
    return v;
  };
  return { calls, deps: { writer: { write: async (i: NoteWriterInput) => (calls.written.push(i), next(writes)) }, checker: { check: async (i: NoteCheckInput) => (calls.checked.push(i), next(checks)) } } };
};

test('the writer is given the 5 words, the kind’s ask, the level rules and the taught-word rule; the checker uses another, stronger model', () => {
  const { system, prompt } = writerPrompt({ kind: 'close_word', asks: false, learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'A2', name: 'Sara', words: WORDS.map((w) => ({ word: w.word, translation: w.translation, example: w.example, hard: w.hard })), about: { goal: 'travel', job: 'nurse', interests: ['cooking'] }, given: [{ word: 'hotel', kind: 'family' }] });
  for (const w of WORDS) expect(prompt).toContain(`"${w.word}"`);
  expect(prompt).toMatch(/close word[\s\S]*difference/i);
  expect(prompt).toContain('job: nurse');
  expect(prompt).toContain('hotel (family)'); // what was told before, so no fact comes twice
  expect(system).toContain('15 words at most'); // A2
  expect(system).toContain('keeps that word or phrase in English'); // the taught word stays in a translation
  expect(system).toContain(`Every line's "text" is in English`); // one language per bubble
  expect(system).toMatch(/"pick"/);
  expect(system).toMatch(/no digits/i);
  // A note that asks for a sentence says so in its second line; a beginner's note has 6 words a line.
  expect(writerPrompt({ kind: 'idiom', asks: true, learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'B2', name: null, words: [], given: [] }).prompt).toMatch(/second line asks them to write one sentence/i);
  expect(writerPrompt({ kind: 'partner', asks: false, learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'A0', name: null, words: [], given: [] }).system).toContain('6 words at most');
  // A rewrite is told what was wrong.
  expect(writerPrompt({ kind: 'idiom', asks: false, learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'B2', name: null, words: [], given: [], problem: 'That idiom does not exist.' }).prompt).toContain('That idiom does not exist.');
  // A word history is only for a sure fact.
  expect(writerPrompt({ kind: 'origin', asks: false, learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'C1', name: null, words: [], given: [] }).prompt).toMatch(/only[\s\S]*sure/i);
  const c = checkerPrompt({ kind: 'origin', learningLanguage: 'English', nativeLanguage: 'Persian', cefr: 'C1', word: 'trip', translation: 'سفر', lines: good().lines, example: good().example, second: null });
  expect(c.prompt).toContain('trip');
  expect(c.system).toMatch(/"sure"/);
  expect(c.system).toMatch(/word histor/i);
  expect(WRITER_MODEL).toBe('claude-haiku-5-5');
  expect(CHECKER_MODEL).toBe('claude-sonnet-5-5'); // Hamid, 2026-12-14: the fact check uses Sonnet 5.5
});

test('both answer shapes: a wrong one is refused, extras are dropped', () => {
  expect(NoteAnswerSchema.safeParse(good()).success).toBe(true);
  expect(NoteAnswerSchema.parse({ ...good(), pick: 'none' }).pick).toBe('none');
  expect(NoteAnswerSchema.parse({ ...good(), second: { word: 'x' }, about: 7 })).toMatchObject({ second: null, about: null }); // a bad extra never fails the note
  expect(NoteAnswerSchema.safeParse({ ...good(), lines: 'no' }).success).toBe(false);
  expect(NoteCheckSchema.parse({ ok: true, sure: false, levelOk: true })).toEqual({ ok: true, sure: false, levelOk: true, problem: null });
  expect(NoteCheckSchema.safeParse({ ok: 'yes' }).success).toBe(false);
});

test('the check passes: 2 calls, the verdict is pass', async () => {
  const m = models([good()], [pass]);
  const n = await makeNote(m.deps, input());
  expect(n).toMatchObject({ kind: 'close_word', word: { word: 'trip' }, check: { verdict: 'pass', tries: 1, model: CHECKER_MODEL }, second: { word: 'journey' } });
  expect(n.lines[0]!.text).toContain('**trip**');
  expect(n.example!.text).toContain('trip');
  expect(m.calls.written).toHaveLength(1);
  expect(m.calls.checked).toHaveLength(1);
  expect(m.calls.checked[0]).toMatchObject({ word: 'trip', kind: 'close_word' });
});

test('the check fails once: one rewrite with the problem, the verdict is rewritten', async () => {
  const m = models([good(), good()], [{ ok: false, sure: true, levelOk: true, problem: 'A journey is not always long.' }, pass]);
  const n = await makeNote(m.deps, input());
  expect(n.check).toMatchObject({ verdict: 'rewritten', tries: 2 });
  expect(m.calls.written[1]!.problem).toBe('A journey is not always long.');
});

test('a failed code check is a failed try: the note is written again, and the checker never read the bad one', async () => {
  const long = { ...good(), lines: [good().lines[0], good().lines[0], good().lines[0]] };
  const m = models([long, good()], [pass]);
  const n = await makeNote(m.deps, input());
  expect(n.check).toMatchObject({ verdict: 'rewritten', tries: 2 });
  expect(m.calls.checked).toHaveLength(1);
  expect(m.calls.written[1]!.problem).toMatch(/lines/);
});

test('two fails: the safe note with the card’s own example, verdict fallback, 4 calls at most', async () => {
  const bad = { ok: false, sure: false, levelOk: true, problem: 'Wrong.' };
  const m = models([good(), good()], [bad, bad]);
  const n = await makeNote(m.deps, input());
  expect(n.check).toMatchObject({ verdict: 'fallback', tries: 2 });
  expect(n.kind).toBe('safe');
  expect(n.lines).toEqual([{ text: 'You know **trip**. Here it is in a sentence:', translation: 'Ya conoces trip. Aquí está en una frase:' }, { text: 'I like my **trip**.', translation: 'Me gusta mi trip.' }]);
  expect(n.second).toBeNull();
  expect(m.calls.written.length + m.calls.checked.length).toBe(4);
});

test('a word history the check is not sure of is written again as "how people use it today"', async () => {
  const m = models([good(), good()], [{ ok: true, sure: false, levelOk: true, problem: null }, pass]);
  const n = await makeNote(m.deps, input({ kind: 'origin', cefr: 'C1' }));
  expect(n.kind).toBe('usage');
  expect(n.check.verdict).toBe('rewritten');
  expect(m.calls.written.map((w) => w.kind)).toEqual(['origin', 'usage']);
  // A sure one is kept.
  const sure = await makeNote(models([good()], [pass]).deps, input({ kind: 'origin', cefr: 'C1' }));
  expect(sure).toMatchObject({ kind: 'origin', check: { verdict: 'pass' } });
  // Another kind needs no "sure".
  expect((await makeNote(models([good()], [{ ok: true, sure: false, levelOk: true, problem: null }]).deps, input())).check.verdict).toBe('pass');
});

test('a note too hard for the level is written again', async () => {
  const m = models([good(), good()], [{ ok: true, sure: true, levelOk: false, problem: 'Too hard for B1.' }, pass]);
  expect((await makeNote(m.deps, input())).check).toMatchObject({ verdict: 'rewritten', tries: 2 });
});

test('the model names a word it was not given, or none: that answer is not used; "none" tries the next kind once', async () => {
  const m = models([{ ...good(), pick: 7 }, good('ticket')], [pass]);
  const n = await makeNote(m.deps, input());
  expect(n.check.tries).toBe(2);
  const none = models([{ ...good(), pick: 'none' }, { ...good('ticket'), pick: 1 }], [pass]);
  const k = await makeNote(none.deps, input());
  expect(none.calls.written.map((w) => w.kind)).toEqual(['close_word', 'second_meaning']);
  expect(k).toMatchObject({ kind: 'second_meaning', word: { word: 'ticket' } });
});

test('the writer or the checker throws, or the time is up: the learner still gets the safe note', async () => {
  const down = await makeNote(models([new Error('down')], []).deps, input());
  expect(down).toMatchObject({ kind: 'safe', check: { verdict: 'fallback', tries: 1 } });
  const noCheck = await makeNote(models([good()], [new Error('timeout')]).deps, input());
  expect(noCheck.check.verdict).toBe('fallback'); // a note nobody checked is never shown
  const late = models([good()], [pass]);
  expect((await makeNote(late.deps, input({ deadline: Date.now() - 1 }))).check).toMatchObject({ verdict: 'fallback', tries: 0 });
  expect(late.calls.written).toHaveLength(0);
});

test('the stand-ins make a note that passes for every kind', async () => {
  for (const kind of ['partner', 'close_word', 'origin', 'memory_trick'] as const) {
    const n = await makeNote({ writer: fixtureNoteWriter, checker: fixtureNoteChecker }, input({ kind, cefr: 'A1' }));
    expect(n).toMatchObject({ kind, check: { verdict: 'pass', tries: 1 } });
    expect(n.lines.length).toBeLessThanOrEqual(2);
  }
  const asks = await makeNote({ writer: fixtureNoteWriter, checker: fixtureNoteChecker }, input({ asks: true }));
  expect(asks.lines).toHaveLength(2);
});
