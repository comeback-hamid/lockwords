import { expect, test } from 'vitest';

import { DEAD_ENDS, endOptions, fillFor, isDeadEnd, noteOptions, type Opt } from '../../src/kai/options.js';
import { closes, GO_ON_TURNS, nextTurns } from '../../src/kai/stop.js';

// Kai chat step 1, part B (openspec/changes/kai-note-talk; design D10 to D13 in kai-daily-note/design.md).
const kinds = (o: Opt[]) => o.map((x) => x.kind);
const note = { band: 'mid' as const, asks: false, example: true, word: 'trip', second: null as string | null, about: null as { text: string; translation: string } | null, day: '2026-12-14' };

// ---- the options under a note (D10) ----
test('a note has 2 or 3 options: the one-tap example first, then "try it", then one more', () => {
  // B1, a close word the learner does not have: example, a sentence, + Add journey.
  expect(noteOptions({ ...note, second: 'journey' })).toEqual([
    { kind: 'example', key: 'noteExample' },
    { kind: 'sentence', key: 'tabWordSentence', values: { word: 'trip' } },
    { kind: 'add', key: 'noteAdd', values: { word: 'journey' } },
  ]);
  // The same for C1.
  expect(kinds(noteOptions({ ...note, band: 'high', second: 'journey' }))).toEqual(['example', 'sentence', 'add']);
});

test('A0 and A1: the second option is "Fill the gap", and nothing asks for a typed sentence', () => {
  const o = noteOptions({ ...note, band: 'low' });
  expect(kinds(o).slice(0, 2)).toEqual(['example', 'gap']);
  expect(kinds(o)).not.toContain('sentence');
  expect(o[1]).toEqual({ kind: 'gap', key: 'noteGap' });
});

test('with no new word, "about me" and "Quiz me on …" take turns by day; with no "about me" it is the quiz', () => {
  const about = { text: 'I had a long trip once', translation: 'Una vez hice un viaje largo' };
  const a = noteOptions({ ...note, about, day: '2026-12-14' });
  const b = noteOptions({ ...note, about, day: '2026-12-15' });
  expect([kinds(a)[2], kinds(b)[2]].sort()).toEqual(['about', 'quiz']);
  expect([...a, ...b].find((x) => x.kind === 'about')).toEqual({ kind: 'about', text: about.text, translation: about.translation });
  expect([...a, ...b].find((x) => x.kind === 'quiz')).toEqual({ kind: 'quiz', key: 'noteQuiz', values: { word: 'trip' } });
  expect(kinds(noteOptions({ ...note, day: '2026-12-14' }))[2]).toBe('quiz');
  expect(kinds(noteOptions({ ...note, day: '2026-12-15' }))[2]).toBe('quiz');
});

test('a note that asks for a sentence leaves "Make a sentence" out; the safe note has no example option; never under 2', () => {
  expect(kinds(noteOptions({ ...note, asks: true }))).toEqual(['example', 'quiz']);
  expect(kinds(noteOptions({ ...note, asks: true, second: 'journey' }))).toEqual(['example', 'add']);
  // The safe note is its own example.
  expect(kinds(noteOptions({ ...note, example: false }))).toEqual(['sentence', 'quiz']);
  expect(kinds(noteOptions({ ...note, example: false, asks: true }))).toEqual(['quiz', 'more']);
  for (const band of ['low', 'mid', 'high'] as const) for (const asks of [true, false]) for (const example of [true, false]) {
    const n = noteOptions({ ...note, band, asks, example }).length;
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(3);
  }
});

// ---- never a dead end (D11) ----
test('an option that is only a thanks or an OK is a dead end, in English and in the script languages', () => {
  for (const t of ['Thanks!', 'thank you 🙏', 'OK', 'Okay.', 'Got it', 'Ok, thanks', 'ممنون', 'مرسی!', 'باشه', 'Gracias', 'Vale', 'Merci', 'شكرا', 'Danke', 'Спасибо', 'Teşekkürler']) expect(isDeadEnd(t), t).toBe(true);
  for (const t of ['Tell me more', 'Thanks, one more example?', 'OK, quiz me', 'What does it mean?', 'یه مثال بزن', 'I had a long trip once']) expect(isDeadEnd(t), t).toBe(false);
  expect(DEAD_ENDS.length).toBeGreaterThan(20);
});

test('the fill fits what just happened', () => {
  expect(kinds(fillFor('example', 'mid'))).toEqual(['sentence', 'more']);
  expect(kinds(fillFor('example', 'low'))).toEqual(['gap', 'more']);
  expect(kinds(fillFor('word', 'mid'))).toEqual(['sentence', 'quiz']);
  expect(kinds(fillFor('word', 'low'))).toEqual(['gap', 'quiz']);
  expect(kinds(fillFor('fix', 'mid'))).toEqual(['try_again', 'better_way', 'another_word']);
  expect(kinds(fillFor('good', 'mid'))).toEqual(['better_way', 'another_word']);
  expect(kinds(fillFor('ask', 'mid'))).toEqual(['example', 'skip']);
  expect(kinds(fillFor('talk', 'mid'))).toEqual(['more', 'quiz']);
});

test('the end of an answer: dead ends dropped, 3 at most, filled up to 2, a question is not enough', () => {
  const m = (text: string) => ({ text, translation: null as string | null });
  const end = (given: string[], context: Parameters<typeof endOptions>[1] = 'talk') => endOptions(given.map(m), context, 'mid');
  // The model gave none: the fill.
  expect(end([]).map((o) => o.kind)).toEqual(['more', 'quiz']);
  // One of the model's and one of the fill.
  expect(end(['What about work?'])).toEqual([{ kind: 'model', text: 'What about work?', translation: null }, { kind: 'more', key: 'tabMore' }]);
  // "Thanks!" goes, and the count is still 2.
  expect(end(['Thanks!', 'Tell me a story'])).toEqual([{ kind: 'model', text: 'Tell me a story', translation: null }, { kind: 'more', key: 'tabMore' }]);
  // More than 3: the first 3.
  expect(end(['a b', 'c d', 'e f', 'g h']).map((o) => (o.kind === 'model' ? o.text : o.kind))).toEqual(['a b', 'c d', 'e f']);
  // After a sentence that needs a fix the three fixed options come, whatever the model gave.
  expect(end(['Thanks!'], 'fix').map((o) => o.kind)).toEqual(['try_again', 'better_way', 'another_word']);
  // After a good sentence: the judge's follow-up question first, then the two.
  expect(end(['Where did you go?'], 'good').map((o) => o.kind)).toEqual(['model', 'better_way', 'another_word']);
  // A fill option is never there twice.
  expect(end(['Tell me more']).map((o) => (o.kind === 'model' ? o.text : o.kind))).toEqual(['Tell me more', 'quiz']);
  // The app leaves the chat: nothing.
  expect(end(['x y'], 'moves')).toEqual([]);
});

// ---- a good stop (D12) ----
test('Kai closes on the third turn after the note; on the fourth when the third was a sentence that needs a fix', () => {
  expect([1, 2, 3, 4].map((t) => closes(t, 'talk'))).toEqual([false, false, true, true]);
  expect([1, 2, 3, 4, 5].map((t) => closes(t, 'fix'))).toEqual([false, false, false, true, true]);
  // Kai just asked for something the learner answers (a quiz, a gap, a sentence): never a closing on that line.
  expect([1, 2, 3, 4, 9].map((t) => closes(t, 'ask'))).toEqual([false, false, false, false, false]);
  // The app leaves the chat: no closing.
  expect(closes(5, 'moves')).toBe(false);
});

test('the count goes up by one a turn; "Keep going" starts it again, and the next closing is 4 turns later', () => {
  expect(nextTurns(0, false)).toBe(1);
  expect(nextTurns(2, false)).toBe(3);
  const after = nextTurns(3, true); // the tap on "Keep going" itself
  expect(after).toBe(GO_ON_TURNS);
  const seen: boolean[] = [];
  let t = after;
  for (let i = 0; i < 4; i++) {
    t = nextTurns(t, false);
    seen.push(closes(t, 'talk'));
  }
  expect(seen).toEqual([false, false, false, true]);
});

// ---- what Kai is told (src/kai/abilities/tab.ts) ----
test('the prompt: with the new rules Kai gives options made for what was said, need not ask, never starts a quiz; a closing asks nothing', async () => {
  const { tabAbility } = await import('../../src/kai/abilities/tab.js');
  const base = { learningLanguage: 'English', nativeLanguage: 'Persian' } as Parameters<typeof tabAbility.rules>[0];
  const before = tabAbility.rules({ ...base, tab: {} }).join('\n');
  expect(before).toContain('End every answer with a question, or give 2 or 3 "options"');
  const talk = tabAbility.rules({ ...base, tab: { talk: true } }).join('\n');
  expect(talk).not.toContain('End every answer with a question');
  expect(talk).toContain('Give 2 or 3 "options" with every answer');
  expect(talk).toContain('thanks, OK');
  expect(talk).toContain('need not be a question');
  expect(talk).toContain('Never start a quiz');
  expect(tabAbility.rules(base)).toEqual([]);
  expect(tabAbility.facts({ ...base, tab: { talk: true } }).join('\n')).not.toContain('ends today');
  const close = tabAbility.facts({ ...base, tab: { talk: true, close: true } }).join('\n');
  expect(close).toContain('must not be a question');
  expect(close).toContain('First answer their message in full');
  expect(tabAbility.facts({ ...base, tab: { talk: true, goOn: true } }).join('\n')).toContain('Keep going');
});

test('the lines of a closing: Kai\'s own when the last asks nothing; an asking last line gives way to the fixed line', async () => {
  const { closeLines, endsAsking } = await import('../../src/kai/stop.js');
  const c = { text: 'See you tomorrow!' };
  expect(closeLines([{ text: 'A journey is longer.' }, { text: 'Well done today 🌱' }], c).map((l) => l.text)).toEqual(['A journey is longer.', 'Well done today 🌱']);
  expect(closeLines([{ text: 'A journey is longer.' }, { text: 'Do you travel? ✈️' }], c).map((l) => l.text)).toEqual(['A journey is longer.', 'See you tomorrow!']);
  expect(closeLines([{ text: 'Do you travel?' }], c).map((l) => l.text)).toEqual(['Do you travel?', 'See you tomorrow!']);
  expect(endsAsking('واقعاً؟ 🙂')).toBe(true);
});
