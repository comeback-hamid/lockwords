import { CHECKER_MODEL, NoteAnswerSchema, NoteCheckSchema, type NoteChecker, type NoteWriter, type NoteWriterInput } from '../llm/kai-note.js';
import type { AboutLearner } from '../llm/kai-opener.js';
import { checkNote, type NoteKind, type NoteLine, type NoteSecond, type NoteWord } from './note.js';
import type { Languages } from './one-language.js';

// Kai chat step 1, part A (design D6 and D7): the chain that makes one daily note.
//   writer → code checks → checker → (one rewrite → code checks → checker) → the safe note
// So 2 model calls normally and 4 at most. A note is shown only after the second model passed it. A word history
// (`origin`) is kept only when the checker is sure; if not, it is written again as `usage` (how people use the word
// today). A note that does not pass twice, a model that throws, or a job that runs out of time gives the safe note:
// a fixed line and the card's own example sentence, made with no model (deck content was checked when the card was made).

export const NOTE_JOB_MS = 40_000; // the whole job
export const MAX_TRIES = 2; // the first try and one rewrite

export type NoteCheckResult = { verdict: 'pass' | 'rewritten' | 'fallback'; tries: number; model: string | null; problem?: string };
export type MadeNote = { word: NoteWord; kind: NoteKind; asks: boolean; lines: NoteLine[]; example: NoteLine | null; second: NoteSecond | null; about: NoteLine | null; check: NoteCheckResult };
export type NoteMakeInput = {
  kind: NoteKind;
  next: NoteKind | null; // the kind tried once when the writer says no word fits
  asks: boolean;
  candidates: NoteWord[]; // 5 at most; the writer picks one
  cefr: string | null;
  learningLanguage: string; // the names, as the prompts take them
  nativeLanguage: string;
  languages: Languages; // as the profile keeps them
  name: string | null;
  about?: AboutLearner;
  given: { word: string; kind: string }[];
  safeLine(word: string): NoteLine; // the fixed line of the safe note ("You know **{word}**. Here it is in a sentence:")
  deadline: number; // a clock time in ms: no new model call after it
};
type Deps = { writer: NoteWriter; checker: NoteChecker; onFail?(what: 'writer' | 'checker', error: unknown): void };

// The note the server makes with no model call. Never asks for a sentence.
export function safeNote(word: NoteWord, safeLine: NoteMakeInput['safeLine'], tries: number, problem?: string): MadeNote {
  const example = word.example.trim() ? { text: word.example.trim(), translation: word.exampleTranslation.replaceAll('**', '').trim() || word.example.trim() } : null;
  return { word, kind: 'safe', asks: false, lines: [safeLine(word.word), ...(example ? [example] : [])], example, second: null, about: null, check: { verdict: 'fallback', tries, model: null, ...(problem ? { problem } : {}) } };
}

export async function makeNote(deps: Deps, i: NoteMakeInput): Promise<MadeNote> {
  let kind = i.kind;
  let problem: string | undefined;
  let tries = 0;
  const words = i.candidates.map((w) => ({ word: w.word, translation: w.translation, example: w.example, hard: w.hard }));
  while (tries < MAX_TRIES && Date.now() < i.deadline && kind !== 'safe') {
    tries++;
    const input: NoteWriterInput = { kind, asks: i.asks, learningLanguage: i.learningLanguage, nativeLanguage: i.nativeLanguage, cefr: i.cefr, name: i.name, words, about: i.about, given: i.given, ...(problem ? { problem } : {}) };
    let raw: unknown;
    try {
      raw = await deps.writer.write(input);
    } catch (error) {
      deps.onFail?.('writer', error); // the model is down or slow: never make the learner wait for a second try
      problem = 'the writer failed';
      break;
    }
    const answer = NoteAnswerSchema.safeParse(raw);
    if (!answer.success) {
      problem = 'Answer in the JSON shape you were given.';
      continue;
    }
    if (answer.data.pick === 'none') {
      // No word fits this kind: the next kind, once.
      if (i.next && kind !== i.next) kind = i.next;
      problem = undefined;
      continue;
    }
    const word = i.candidates[answer.data.pick];
    if (!word || !answer.data.example) {
      problem = !word ? `"pick" must be the number of one of the ${i.candidates.length} words you were given.` : 'Give the "example" sentence.';
      continue;
    }
    const checked = checkNote({ lines: answer.data.lines, example: answer.data.example, second: answer.data.second, about: answer.data.about }, { cefr: i.cefr, word: word.word, languages: i.languages });
    if (!checked.ok) {
      problem = checked.problem;
      continue;
    }
    const note = checked.note;
    let verdict;
    try {
      verdict = NoteCheckSchema.parse(await deps.checker.check({ kind, learningLanguage: i.learningLanguage, nativeLanguage: i.nativeLanguage, cefr: i.cefr, word: word.word, translation: word.translation, lines: note.lines, example: note.example, second: note.second ? { word: note.second.word, translation: note.second.translation, example: note.second.example } : null }));
    } catch (error) {
      deps.onFail?.('checker', error); // nobody checked it: it is never shown
      problem = 'the checker failed';
      break;
    }
    if (verdict.ok && verdict.levelOk && (kind !== 'origin' || verdict.sure)) {
      return { word, kind, asks: i.asks, lines: note.lines, example: note.example, second: note.second, about: note.about, check: { verdict: tries === 1 ? 'pass' : 'rewritten', tries, model: CHECKER_MODEL } };
    }
    if (kind === 'origin') {
      kind = 'usage'; // a word history the check is not sure of: how people use it today
      problem = undefined;
    } else problem = verdict.problem ?? (verdict.levelOk ? 'A fact in the note is not true or not sure.' : 'The note is too hard for the learner’s level.');
  }
  return safeNote(i.candidates[0]!, i.safeLine, tries, problem);
}
