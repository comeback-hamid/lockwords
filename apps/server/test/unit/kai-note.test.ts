import { expect, test } from 'vitest';

import { BAND_KINDS, checkNote, MAX_CANDIDATES, noteBand, pickNote, praiseStep, type NoteDraft, type NoteWord, type PastMessage, type PickInput } from '../../src/kai/note.js';

// Kai chat step 1, part A (openspec/changes/kai-daily-note, design D2 to D5): the pure rules of the daily note. Which
// message a day gets, which kind and which words a word note may use, and what the code checks on what the model wrote.

const word = (w: string, over: Partial<NoteWord> = {}): NoteWord => ({ cardId: `id-${w}`, word: w, translation: `${w} (es)`, example: `I like **${w}**.`, exampleTranslation: `Me gusta ${w}.`, hard: false, due: false, age: 5, ...over });
const WORDS = ['trip', 'ticket', 'bag', 'train', 'hotel', 'map', 'key'].map((w) => word(w));
const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n)).toISOString().slice(0, 10);
const note = (n: number, noteKind: string, w: string, over: Partial<PastMessage> = {}): PastMessage => ({ day: day(n), kind: 'note', noteKind, cardId: `id-${w}`, word: w, asks: false, read: true, learned: 5, ...over });
const input = (over: Partial<PickInput> = {}): PickInput => ({ day: day(20), cefr: 'A2', streak: 0, lesson: null, firstDay: false, learned: 5, typedDayBefore: false, past: [], words: WORDS, ...over });
const kindOf = (i: PickInput) => {
  const p = pickNote(i);
  if (p.what !== 'note') throw new Error(`not a note: ${p.what}`);
  return p;
};

test('the level band: A0 and A1 low, A2 and B1 mid, B2 and higher high (C2 gets the B2–C1 kinds)', () => {
  expect(['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', null].map(noteBand)).toEqual(['low', 'low', 'mid', 'mid', 'high', 'high', 'high', 'low']);
  expect(BAND_KINDS.low).toEqual(['partner', 'opposite', 'phrase']);
  expect(BAND_KINDS.mid).toEqual(['close_word', 'second_meaning', 'common_mistake', 'family']);
  expect(BAND_KINDS.high).toEqual(['other_meaning', 'idiom', 'register', 'origin', 'culture']);
});

test('the kind follows the level, and the first one is the first of the band', () => {
  expect(kindOf(input({ cefr: 'A1' })).kind).toBe('partner');
  expect(kindOf(input({ cefr: 'B1' })).kind).toBe('close_word');
  expect(kindOf(input({ cefr: 'C1' })).kind).toBe('other_meaning');
  expect(kindOf(input({ cefr: 'C2' })).kind).toBe('other_meaning');
});

test('no kind two days in a row: the kind used longest ago comes next, a never used one first', () => {
  const past = [note(19, 'close_word', 'trip')];
  expect(kindOf(input({ past })).kind).toBe('second_meaning');
  // All four used: the one used longest ago.
  const all = [note(19, 'second_meaning', 'a'), note(18, 'close_word', 'b'), note(17, 'family', 'c'), note(16, 'common_mistake', 'd')];
  expect(kindOf(input({ past: all })).kind).toBe('common_mistake');
  // 30 days in a row: never yesterday's kind, never a quiz.
  let history: PastMessage[] = [];
  for (let n = 0; n < 30; n++) {
    const p = kindOf(input({ day: day(n), past: history, words: Array.from({ length: 40 }, (_, i) => word(`w${i}`)) }));
    expect(p.kind).not.toBe(history[0]?.noteKind);
    expect(['quiz', 'which_right', 'fill_gap']).not.toContain(p.kind);
    history = [note(n, p.kind, p.candidates[0]!.word), ...history];
  }
});

test('a word history that became "how people use it today" counts as the origin kind in the turn', () => {
  const past = [note(19, 'usage', 'a'), note(18, 'register', 'b'), note(17, 'idiom', 'c'), note(16, 'other_meaning', 'd')];
  expect(kindOf(input({ cefr: 'B2', past })).kind).toBe('culture');
});

test('no word twice: a word with a read note is not used again; a note never read frees its word', () => {
  const past = [note(19, 'close_word', 'trip'), note(18, 'family', 'ticket', { read: false })];
  const p = kindOf(input({ past }));
  expect(p.candidates.map((w) => w.word)).not.toContain('trip');
  expect(p.candidates.map((w) => w.word)).toContain('ticket');
});

test('a word planted 3 or more review days ago; in the first days the words planted first', () => {
  const words = [word('new1', { age: 0 }), word('old1', { age: 5 }), word('new2', { age: 1 }), word('old2', { age: 3 })];
  expect(kindOf(input({ words })).candidates.map((w) => w.word)).toEqual(['old1', 'old2']);
  const young = [word('b', { age: 0 }), word('a', { age: 1 }), word('c', { age: 0 })];
  expect(kindOf(input({ words: young })).candidates.map((w) => w.word)).toEqual(['a', 'b', 'c']);
});

test('at most 5 words go to the writer, Hard words first', () => {
  const words = [...WORDS.slice(0, 6), word('hardone', { hard: true })];
  const p = kindOf(input({ words, past: [note(19, 'memory_trick', 'x'), note(18, 'close_word', 'y')] }));
  expect(p.candidates).toHaveLength(MAX_CANDIDATES);
  expect(p.candidates[0]!.word).toBe('hardone');
});

test('a Hard word gets a memory trick at every level, when neither of the last 2 notes was one', () => {
  const words = [...WORDS, word('difficult', { hard: true })];
  for (const cefr of ['A1', 'B1', 'C1']) {
    const p = kindOf(input({ cefr, words }));
    expect(p.kind).toBe('memory_trick');
    expect(p.candidates.map((w) => w.word)).toEqual(['difficult']); // only Hard words
  }
  expect(kindOf(input({ words, past: [note(19, 'close_word', 'a'), note(18, 'memory_trick', 'b')] })).kind).not.toBe('memory_trick');
  expect(kindOf(input({ words, past: [note(19, 'close_word', 'a'), note(18, 'family', 'c'), note(17, 'memory_trick', 'b')] })).kind).toBe('memory_trick');
});

test('Kai asks for a sentence about 1 note in 4: from A2, never two days in a row, 3 notes between two asks', () => {
  const three = [note(19, 'close_word', 'a'), note(18, 'family', 'b'), note(17, 'second_meaning', 'c')];
  expect(kindOf(input({ past: three })).asks).toBe(true);
  expect(kindOf(input({ past: three.slice(0, 2) })).asks).toBe(false); // too few notes yet
  expect(kindOf(input({ cefr: 'A1', past: three.map((n) => ({ ...n, noteKind: 'partner' })) })).asks).toBe(false); // a beginner is never asked
  const asked = [note(19, 'close_word', 'a', { asks: true }), ...three.map((n, i) => ({ ...n, day: day(18 - i) }))];
  expect(kindOf(input({ past: asked })).asks).toBe(false); // yesterday's note asked
  const longAgo = [...three, note(16, 'common_mistake', 'd', { asks: true })];
  expect(kindOf(input({ past: longAgo })).asks).toBe(true);
  // When it asks, words due today come first, so a good sentence can count.
  const words = [word('later'), word('duenow', { due: true })];
  expect(kindOf(input({ past: three, words })).candidates[0]!.word).toBe('duenow');
});

test('what the day is: a streak day first, then a lesson, rare praise, a rare pick-up, the note, and new_word with no word', () => {
  expect(pickNote(input({ streak: 7 })).what).toBe('streak');
  expect(pickNote(input({ lesson: 'add_word' }))).toEqual({ what: 'lesson', lesson: 'add_word' });
  expect(pickNote(input({ streak: 7, lesson: 'add_word' })).what).toBe('streak');
  expect(pickNote(input({ streak: 7, lesson: 'add_word', firstDay: true })).what).toBe('lesson'); // day 1 is always the lesson
  expect(pickNote(input({ streak: 7, past: [{ day: day(19), kind: 'streak', noteKind: null, cardId: null, word: null, asks: false, read: true, learned: 5 }] })).what).toBe('note'); // not two streak messages in a row
  expect(pickNote(input({ words: [] })).what).toBe('new_word');
  expect(pickNote(input()).what).toBe('note');
});

test('praise is rare: only when the learned-word count passed 10, 25, 50, 100 or another 100 since the last message', () => {
  expect([9, 10, 24, 25, 60, 100, 199, 200, 950].map(praiseStep)).toEqual([0, 10, 10, 25, 50, 100, 100, 200, 900]);
  const last = (learned: number | null) => [note(19, 'close_word', 'a', { learned })];
  expect(pickNote(input({ learned: 26, past: last(24) }))).toEqual({ what: 'praise', step: 25 });
  expect(pickNote(input({ learned: 27, past: last(26) })).what).toBe('note'); // the one after it is not
  expect(pickNote(input({ learned: 26, past: last(null) })).what).toBe('note'); // a message from before this rule: no count to compare
  expect(pickNote(input({ learned: 26, past: [] })).what).toBe('note'); // the first message is never praise
  expect(pickNote(input({ learned: 9, past: last(4) })).what).toBe('note');
  expect(pickNote(input({ learned: 310, past: last(295) }))).toEqual({ what: 'praise', step: 300 });
});

test('picking up the last talk: only after the learner wrote the day before, at most once in 7 days', () => {
  expect(pickNote(input({ typedDayBefore: true })).what).toBe('yesterday');
  expect(pickNote(input({ typedDayBefore: false })).what).toBe('note');
  const pickup = (n: number): PastMessage => ({ day: day(n), kind: 'yesterday', noteKind: null, cardId: null, word: null, asks: false, read: true, learned: 5 });
  expect(pickNote(input({ typedDayBefore: true, past: [pickup(14)] })).what).toBe('note'); // 6 days ago
  expect(pickNote(input({ typedDayBefore: true, past: [pickup(13)] })).what).toBe('yesterday'); // 7 days ago
});

test('at most one of praise and the pick-up in any 4 days', () => {
  const praise: PastMessage = { day: day(18), kind: 'praise', noteKind: null, cardId: null, word: null, asks: false, read: true, learned: 26 };
  expect(pickNote(input({ typedDayBefore: true, past: [praise] })).what).toBe('note'); // praise 2 days ago
  expect(pickNote(input({ typedDayBefore: true, past: [{ ...praise, day: day(16) }] })).what).toBe('yesterday'); // 4 days ago
  const pickup: PastMessage = { ...praise, kind: 'yesterday', day: day(18), learned: 40 };
  expect(pickNote(input({ learned: 51, past: [pickup] })).what).toBe('note');
});

// ---- the code checks (design D5) ----
const draft = (over: Partial<NoteDraft> = {}): NoteDraft => ({
  lines: [{ text: 'You know **trip**. A **journey** is a long trip 🧳', translation: 'Ya conoces trip. Un journey es un viaje largo.' }],
  example: { text: 'Our trip to Rome was short.', translation: 'Nuestro viaje a Roma fue corto.' },
  second: null,
  about: null,
  ...over,
});
const about = { cefr: 'A2', word: 'trip', languages: { learning: 'en', own: 'es' } };

test('a good note passes the code checks; the word in line 1 is made bold when the model forgot', () => {
  expect(checkNote(draft(), about)).toMatchObject({ ok: true });
  const plainWord = checkNote(draft({ lines: [{ text: 'A trip can be short. A journey is long.', translation: 'Un trip puede ser corto.' }] }), about);
  expect(plainWord).toMatchObject({ ok: true });
  expect(plainWord.ok && plainWord.note.lines[0]!.text).toBe('A **trip** can be short. A journey is long.');
});

test('2 lines at most, and the note’s word is in the first line', () => {
  const line = { text: 'You know **trip**.', translation: 'Ya conoces trip.' };
  expect(checkNote(draft({ lines: [line, line, line] }), about)).toMatchObject({ ok: false });
  expect(checkNote(draft({ lines: [] }), about)).toMatchObject({ ok: false });
  expect(checkNote(draft({ lines: [{ text: 'A **journey** is long.', translation: 'Un journey es largo.' }, line] }), about)).toMatchObject({ ok: false });
  // A form of the word counts ("trips").
  expect(checkNote(draft({ lines: [{ text: 'Two **trips** this year!', translation: 'Dos trips este año.' }] }), { ...about, word: 'trip' })).toMatchObject({ ok: true });
});

test('words per line by level: 6 at A0, 10 at A1, 15 at A2 and B1; 220 characters from B2', () => {
  const words = (n: number) => ({ text: `**trip** ${Array.from({ length: n - 1 }, () => 'word').join(' ')}`, translation: 'trip x' });
  const at = (cefr: string, n: number) => checkNote(draft({ lines: [words(n)] }), { ...about, cefr }).ok;
  expect([at('A0', 6), at('A0', 7)]).toEqual([true, false]);
  expect([at('A1', 10), at('A1', 14)]).toEqual([true, false]);
  expect([at('A2', 15), at('A2', 16), at('B1', 15), at('B1', 16)]).toEqual([true, false, true, false]);
  expect(at('B2', 30)).toBe(true); // 30 short words are under 220 characters
  expect(checkNote(draft({ lines: [{ text: `**trip** ${'x'.repeat(230)}`, translation: 'trip x' }] }), { ...about, cefr: 'C1' })).toMatchObject({ ok: false });
  // Emoji and marks are not words.
  expect(checkNote(draft({ lines: [{ text: '**trip** = a short visit 🧳 !', translation: 'trip = una visita corta' }] }), { ...about, cefr: 'A0' })).toMatchObject({ ok: true });
});

test('no number the server did not give; a translation that lost the taught word shows the line itself', () => {
  expect(checkNote(draft({ lines: [{ text: '**trip** comes from the year 1300.', translation: 'trip viene del año 1300.' }] }), about)).toMatchObject({ ok: false });
  expect(checkNote(draft({ lines: [{ text: '**trip** از سال ۱۳۰۰ است.', translation: 'x trip' }] }), about)).toMatchObject({ ok: false }); // Persian digits too
  const lost = checkNote(draft({ lines: [{ text: 'You know **trip**.', translation: 'Ya conoces viaje.' }] }), about);
  expect(lost.ok && lost.note.lines[0]!.translation).toBe('You know **trip**.');
});

test('the example has the word and is in the learned language', () => {
  expect(checkNote(draft({ example: { text: 'Rome was nice.', translation: 'Roma fue bonita.' } }), about)).toMatchObject({ ok: false });
  const fa = { cefr: 'A2', word: 'trip', languages: { learning: 'en', own: 'fa' } };
  expect(checkNote(draft({ example: { text: 'این trip خوب بود و ما خوشحال بودیم.', translation: 'x' } }), fa)).toMatchObject({ ok: false });
  expect(checkNote(draft({ example: { text: 'I took a **trip** to Rome.', translation: 'من یک trip به رم رفتم.' } }), fa)).toMatchObject({ ok: true });
});

test('a line written in the learner’s own language fails the check (the switch off must show the learned language)', () => {
  const fa = { cefr: 'A1', word: 'trip', languages: { learning: 'en', own: 'fa' } };
  expect(checkNote(draft({ lines: [{ text: 'کلمه **trip** یعنی سفر کوتاه و خوب', translation: 'x trip' }] }), fa)).toMatchObject({ ok: false });
});

// ---- Kai remembers its notes (design D9b) ----
test('Kai reads its last daily messages with read or not, and the lines of an old note about a word the learner names', async () => {
  const { memoryLines, MAX_ASKED } = await import('../../src/kai/memory.js');
  expect(MAX_ASKED).toBe(10);
  const text = memoryLines({
    now: '2026-12-14T10:00:00Z',
    onboarding: { job: null, goal: null, targetDate: null, targetNote: null, firstWords: null },
    asked: [
      { day: '2026-12-13', kind: 'note', word: 'trip', answered: false, read: true, note: 'close_word' },
      { day: '2026-12-12', kind: 'note', word: 'advice', answered: true, read: true, note: 'common_mistake' },
      { day: '2026-12-11', kind: 'note', word: 'careful', answered: false, read: false, note: 'safe' },
    ],
    notesAbout: [{ day: '2026-11-03', word: 'journey', lines: ['**journey** is a long trip.', 'A trip is short.'] }],
    behaviour: { activeDays: 3, swipes: { gotIt: 0, hard: 0, tooEasy: 0 }, openers: { shown: 0, answered: 0, tapped: 0, typed: 0 }, wordsAdded: 0, decksMade: 0 },
    teach: { addedWord: false, madeDeck: false, taught: [] },
  }).join('\n');
  expect(text).toContain('Your daily messages to them before (newest first): 2026-12-13 a note (close word) about "trip" (read, not answered); 2026-12-12 a note (common mistake) about "advice" (answered); 2026-12-11 a note (safe) about "careful" (not read).');
  expect(text).toContain('On 2026-11-03 you gave them this note about "journey": "**journey** is a long trip." "A trip is short." They may mean it now.');
});
