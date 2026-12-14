import { band } from '../llm/kai-voice.js';
import { writtenIn, type Languages } from './one-language.js';
import { withTaughtWords } from './taught-word.js';
import type { TeachWhat } from './teach.js';

// Kai chat step 1, part A (Hamid, 2026-12-14; openspec/changes/kai-daily-note, design D2 to D5): the daily note.
// Once a day Kai gives one small new thing about a word the learner already learned. The server, not the prompt,
// decides what the day's message is, which kind of note it is, which words may be used, and that it is short.
// Pure rules: nothing here reads the clock, the database or a model.

export type NoteBand = 'low' | 'mid' | 'high';
// A0, A1 = low · A2, B1 = mid · B2, C1, C2 = high (C2 gets the B2–C1 kinds). No level yet reads as A1.
export function noteBand(cefr: string | null): NoteBand {
  const b = band(cefr);
  return b === 'a0' || b === 'a1' ? 'low' : b === 'a2b1' ? 'mid' : 'high';
}

// The kinds of a band take turns in this order. `memory_trick` is only for a Hard word, at every level.
// `usage` ("how people use it today") is what a word history becomes when the fact check is not sure; `safe` is the
// note the server makes with no model. Neither is picked.
export const BAND_KINDS = {
  low: ['partner', 'opposite', 'phrase'],
  mid: ['close_word', 'second_meaning', 'common_mistake', 'family'],
  high: ['other_meaning', 'idiom', 'register', 'origin', 'culture'],
} as const satisfies Record<NoteBand, readonly string[]>;
export const NOTE_KINDS = [...BAND_KINDS.low, ...BAND_KINDS.mid, ...BAND_KINDS.high, 'memory_trick', 'usage', 'safe'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
export const isNoteKind = (k: unknown): k is NoteKind => typeof k === 'string' && (NOTE_KINDS as readonly string[]).includes(k);

export const MAX_CANDIDATES = 5; // the words the writer may pick from
export const MIN_AGE_DAYS = 3; // a note is about a word planted 3 or more review days ago
export const ASK_EVERY = 4; // Kai asks for a sentence in about 1 note in 4
export const PRAISE_STEPS = [10, 25, 50, 100];
export const PICKUP_GAP_DAYS = 7; // picking up the last talk: at most once in 7 days
export const RARE_GAP_DAYS = 4; // at most one of praise and the pick-up in any 4 days

// A word a note can be about. age: review days since it was planted.
export type NoteWord = { cardId: string; word: string; translation: string; example: string; exampleTranslation: string; hard: boolean; due: boolean; age: number };
// An earlier daily message, newest first. noteKind: for a word note. read: the Kai tab was opened while it was there
// (or it was answered). learned: the learned-word count when it was made (null: made before this rule).
export type PastMessage = { day: string; kind: string; noteKind: string | null; cardId: string | null; word: string | null; asks: boolean; read: boolean; learned: number | null };
export type PickInput = {
  day: string; // today's review day
  cefr: string | null; // the plan level
  streak: number; // the streak when today is a streak day (7, 30, 100…), else 0
  lesson: TeachWhat | null; // the teaching moment that is due by src/kai/teach.ts
  firstDay: boolean; // the learner's first message ever
  learned: number; // the learned-word count now
  typedDayBefore: boolean; // the learner typed in the chat on the review day before
  past: PastMessage[]; // newest first
  words: NoteWord[]; // the learner's words, best first (Hard, due today, today's round, the rest)
};
export type NotePick =
  | { what: 'streak' }
  | { what: 'lesson'; lesson: TeachWhat }
  | { what: 'praise'; step: number }
  | { what: 'yesterday' }
  | { what: 'note'; kind: NoteKind; next: NoteKind | null; asks: boolean; candidates: NoteWord[] }
  | { what: 'new_word' };

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

// The praise step a learned-word count has reached: 10, 25, 50, 100, then every 100. 0 = none yet.
export function praiseStep(learned: number): number {
  if (learned >= 100) return Math.floor(learned / 100) * 100;
  return [...PRAISE_STEPS].reverse().find((s) => learned >= s) ?? 0;
}

// The kind a past note counts as in the turn: a word history that became `usage` was the `origin` turn.
const turnKind = (k: string | null) => (k === 'usage' ? 'origin' : k);

// What today's message is (design D2), and for a word note its kind, its words and whether it asks for a sentence.
export function pickNote(i: PickInput): NotePick {
  const last = i.past[0];
  if (i.firstDay && i.lesson) return { what: 'lesson', lesson: i.lesson }; // day 1 is always the lesson (step 1)
  if (i.streak && last?.kind !== 'streak') return { what: 'streak' };
  if (i.lesson) return { what: 'lesson', lesson: i.lesson };

  const rareLately = i.past.some((p) => (p.kind === 'praise' || p.kind === 'yesterday') && daysBetween(p.day, i.day) < RARE_GAP_DAYS);
  const step = praiseStep(i.learned);
  if (!rareLately && last && last.learned !== null && step > praiseStep(last.learned)) return { what: 'praise', step };
  const pickedUp = i.past.some((p) => p.kind === 'yesterday' && daysBetween(p.day, i.day) < PICKUP_GAP_DAYS);
  if (!rareLately && !pickedUp && i.typedDayBefore) return { what: 'yesterday' };

  return pickWordNote(i);
}

// A word note (or, with no word that qualifies, the fixed new-word message). Also what a day gets when its streak,
// praise or pick-up message could not be made.
export function pickWordNote(i: Pick<PickInput, 'cefr' | 'past' | 'words'>): Extract<NotePick, { what: 'note' | 'new_word' }> {
  const notes = i.past.filter((p) => p.kind === 'note');
  // Never the same word twice: a word with a note the learner read is out. A note never read frees its word.
  const had = new Set(notes.filter((n) => n.read && n.cardId).map((n) => n.cardId));
  const free = i.words.filter((w) => !had.has(w.cardId) && w.translation.trim() !== '');
  const old = free.filter((w) => w.age >= MIN_AGE_DAYS);
  // The first days no word is 3 days old: the words planted first.
  const pool = old.length ? old : free.map((w, n) => ({ w, n })).sort((a, b) => b.w.age - a.w.age || a.n - b.n).map((x) => x.w);
  if (!pool.length) return { what: 'new_word' };

  const band = noteBand(i.cefr);
  const kinds: readonly NoteKind[] = BAND_KINDS[band];
  // The kind used longest ago; a kind never used comes first, in the band's order.
  const lastUse = (k: NoteKind) => notes.findIndex((n) => turnKind(n.noteKind) === k);
  const turn = (k: NoteKind) => (lastUse(k) === -1 ? Infinity : lastUse(k));
  const byTurn = kinds.map((k, n) => ({ k, n })).sort((a, b) => (turn(a.k) === turn(b.k) ? a.n - b.n : turn(a.k) > turn(b.k) ? -1 : 1)).map((x) => x.k);
  const hard = pool.filter((w) => w.hard);
  const trick = hard.length > 0 && !notes.slice(0, 2).some((n) => n.noteKind === 'memory_trick');
  const kind: NoteKind = trick ? 'memory_trick' : byTurn[0]!;
  const next = trick ? byTurn[0]! : (byTurn[1] ?? null);

  // About 1 note in 4 asks for a sentence: from A2, never two days in a row, 3 notes between two asks.
  const sinceAsk = notes.findIndex((n) => n.asks);
  const asks = band !== 'low' && (sinceAsk === -1 ? notes.length : sinceAsk) >= ASK_EVERY - 1;

  const rank = (w: NoteWord) => (asks && w.due ? 0 : 1) * 2 + (w.hard ? 0 : 1);
  const ordered = (trick ? hard : pool).map((w, n) => ({ w, n })).sort((a, b) => rank(a.w) - rank(b.w) || a.n - b.n).map((x) => x.w);
  return { what: 'note', kind, next, asks, candidates: ordered.slice(0, MAX_CANDIDATES) };
}

// ---- What the code checks on a note the model wrote (design D5), before any second call ----
export type NoteLine = { text: string; translation: string };
export type NoteSecond = { word: string; translation: string; example: string; exampleTranslation: string };
export type NoteDraft = { lines: NoteLine[]; example: NoteLine; second: NoteSecond | null; about: NoteLine | null };
export const MAX_NOTE_LINES = 2;
export const MAX_NOTE_CHARS = 220; // from B2
const MAX_WORDS: Record<string, number> = { a0: 6, a1: 10, a2b1: 15 };

const plain = (t: string) => t.replaceAll('**', '');
const digits = (t: string) => t.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
// The words of a line: emoji, marks and signs are not words. A script with no spaces counts 2 letters as a word.
export function wordCount(text: string): number {
  const t = plain(text).replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, ' ');
  if (NO_SPACES.test(t)) return Math.ceil([...t.replace(/[\s\p{P}\p{S}]/gu, '')].length / 2);
  return t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}
const SMALL = new Set(['a', 'an', 'the', 'to', 'el', 'la', 'los', 'las', 'un', 'una', 'le', 'les', 'der', 'die', 'das', 'ein', 'eine', 'sich']);
// The parts of a word a text must have to "have the word": each long part, or a form of it ("trips", "beschwert").
const stems = (word: string) => {
  const parts = plain(word).toLocaleLowerCase().split(/[\s\-’']+/).filter((p) => p.length >= 3 && !SMALL.has(p));
  return (parts.length ? parts : [plain(word).toLocaleLowerCase().trim()]).map((p) => (p.length <= 4 ? p : p.slice(0, Math.max(4, p.length - 2))));
};
export const hasWord = (text: string, word: string) => {
  const t = plain(text).toLocaleLowerCase();
  return stems(word).every((s) => s !== '' && t.includes(s));
};
// The word in bold in a line: as the model wrote it when it is bold already, else the first place it stands.
function bold(text: string, word: string): string {
  if (text.includes('**')) return text;
  const at = text.toLocaleLowerCase().indexOf(word.toLocaleLowerCase());
  if (at === -1) return text;
  return `${text.slice(0, at)}**${text.slice(at, at + word.length)}**${text.slice(at + word.length)}`;
}

export type NoteCheck = { ok: true; note: NoteDraft } | { ok: false; problem: string };
// `word`: the learner's word the note is about. A failed check is a failed try: the note is written once more.
export function checkNote(d: NoteDraft, o: { cefr: string | null; word: string; languages: Languages }): NoteCheck {
  const fail = (problem: string): NoteCheck => ({ ok: false, problem });
  if (d.lines.length < 1 || d.lines.length > MAX_NOTE_LINES) return fail(`Write 1 or ${MAX_NOTE_LINES} lines, not ${d.lines.length}.`);
  const max = MAX_WORDS[band(o.cefr)];
  for (const l of d.lines) {
    if (writtenIn(l.text, o.languages) === 'own') return fail('Every line must be in the learned language; only its translation is in the learner’s own.');
    if (max !== undefined && wordCount(l.text) > max) return fail(`A line has ${wordCount(l.text)} words. At this level a line has ${max} words at most.`);
    if (max === undefined && plain(l.text).length > MAX_NOTE_CHARS) return fail(`A line is too long: ${MAX_NOTE_CHARS} characters at most.`);
    // No number the server did not give: a year or a count in a word fact is the first thing a model invents.
    const given: string[] = digits(`${o.word} ${d.second?.word ?? ''}`).match(/\d+/g) ?? [];
    if ((digits(l.text).match(/\d+/g) ?? []).some((n) => !given.includes(n))) return fail('Do not write numbers or years (no digits).');
  }
  if (!hasWord(d.lines[0]!.text, o.word)) return fail(`The first line must have the word "${o.word}".`);
  if (!hasWord(d.example.text, o.word)) return fail(`The example sentence must have the word "${o.word}".`);
  if (writtenIn(d.example.text, o.languages) === 'own') return fail('The example sentence must be in the learned language.');
  const taught = [o.word, ...(d.second ? [d.second.word] : [])];
  const lines = withTaughtWords(d.lines.map((l, n) => (n === 0 ? { ...l, text: bold(l.text, o.word) } : l)), taught);
  return { ok: true, note: { ...d, lines, example: withTaughtWords([d.example], [o.word])[0]! } };
}
