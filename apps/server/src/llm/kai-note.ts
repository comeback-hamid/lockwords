import { z } from 'zod';

import type { NoteKind } from '../kai/note.js';
import { taughtWordRule } from '../kai/taught-word.js';
import { askJson, list, obj, str, type Fetch } from '../plan/model.js';
import type { AboutLearner } from './kai-opener.js';
import { band, INFORMAL_YOU, learnedLanguageRule } from './kai-voice.js';
import { inFull } from './make-deck.js';
import { nameRule } from './name.js';

// AI task: Kai's daily note (Kai chat step 1, part A; Hamid, 2026-12-14; openspec/changes/kai-daily-note, design D5
// and D6). Two calls: the fast model writes one small new thing about one of the learner's words, and a second,
// stronger model reads it before it is shown (the fact check). The server picks the kind and the 5 words the writer
// may use (src/kai/note.ts), and runs the chain (src/kai/note-make.ts). Praise, streak and the pick-up of the last
// talk keep their prompts in kai-opener.ts.

export const WRITER_MODEL = 'claude-haiku-5-5';
export const CHECKER_MODEL = 'claude-sonnet-5-5'; // Hamid, 2026-12-14: the same weak model checking itself is a weak check
export const WRITER_TIMEOUT_MS = 12_000;
export const CHECKER_TIMEOUT_MS = 15_000;

export type NoteWriterInput = {
  kind: Exclude<NoteKind, 'safe'>;
  asks: boolean; // the second line asks the learner for one sentence about their life with the word
  learningLanguage: string;
  nativeLanguage: string;
  cefr: string | null;
  name: string | null;
  words: { word: string; translation: string; example: string; hard: boolean }[]; // the 5 words the note may be about
  about?: AboutLearner;
  given: { word: string; kind: string }[]; // the notes Kai gave before (newest first), so no fact comes twice
  problem?: string; // a rewrite: what was wrong with the first try
};
const plainText = (max: number) => z.string().transform((t) => t.replaceAll('**', '').trim()).pipe(z.string().min(1).max(max));
const Line = z.object({ text: z.string().trim().min(1).max(400), translation: plainText(500) });
// An extra with a wrong shape is dropped: it never fails the note.
const orNull = <T extends z.ZodType>(schema: T) => z.unknown().optional().transform((v): z.infer<T> | null => { const p = schema.safeParse(v); return p.success ? p.data : null; });
const short = (max: number) => z.string().trim().min(1).max(max);
export const NoteAnswerSchema = z.object({
  pick: z.union([z.number().int().min(0), z.literal('none')]),
  lines: z.array(Line).max(4).default([]), // more than 2 is refused by the code check, with a reason the rewrite gets
  example: orNull(Line),
  second: orNull(z.object({ word: short(60), translation: short(120), example: short(200), exampleTranslation: short(300) })),
  about: orNull(z.object({ text: plainText(40), translation: plainText(80) })),
});
export type NoteAnswer = z.infer<typeof NoteAnswerSchema>;
export type NoteWriter = { write(input: NoteWriterInput): Promise<unknown> };

export type NoteCheckInput = {
  kind: string;
  learningLanguage: string;
  nativeLanguage: string;
  cefr: string | null;
  word: string;
  translation: string;
  lines: { text: string; translation: string }[];
  example: { text: string; translation: string };
  second: { word: string; translation: string; example: string } | null;
};
export const NoteCheckSchema = z.object({ ok: z.boolean(), sure: z.boolean(), levelOk: z.boolean(), problem: z.string().nullish().transform((p) => p?.trim().slice(0, 300) || null) });
export type NoteVerdict = z.infer<typeof NoteCheckSchema>;
export type NoteChecker = { check(input: NoteCheckInput): Promise<unknown> };

// What each kind asks for. One new thing, never a list.
const ASK: Record<NoteWriterInput['kind'], string> = {
  partner: `Teach one word that very often goes with it (a word partner, like "heavy" with "rain"). Put the partner in "second".`,
  opposite: `Teach its opposite. Put the opposite in "second". If the word has no clear opposite, pick another word or answer "none".`,
  phrase: `Teach one tiny real phrase people say with it (2 to 4 words).`,
  close_word: `Teach one close word and the difference between the two, in a few words. Put the close word in "second".`,
  second_meaning: `Teach a second everyday meaning of the word, not the one they learned (see its meaning). If it has none, pick another word or answer "none".`,
  common_mistake: `Tell one common mistake learners who speak the learner's language make with this word (a wrong partner word, a wrong preposition, a false friend), and the right way.`,
  family: `Teach one word of its word family (the noun, the verb, the adjective or the adverb of it). Put it in "second".`,
  other_meaning: `Teach another meaning or use of the word that a learner at this level often does not know.`,
  idiom: `Teach one real, common idiom or fixed expression with the word. If you know none for sure, pick another word or answer "none".`,
  register: `Say if the word is formal, neutral or casual, where it fits, and give its more formal or more casual twin. Put the twin in "second".`,
  origin: `Tell where the word comes from (its history), in one short, surprising fact. Only a fact you are sure of, as a good dictionary gives it: if you are not sure, pick another word or answer "none".`,
  culture: `Tell one small, true culture point tied to the word: how or where people really use it, a custom, a polite form. Only what you are sure of.`,
  memory_trick: `The word is hard for them. Give one memory trick to keep it: a sound it is like, a picture, a tiny story, or a link to a word of their own language. Kind and short, never a fun fact.`,
  usage: `Tell how people use the word today: one typical situation or sentence pattern. No word history.`,
};
const SECOND_KINDS: ReadonlySet<string> = new Set(['partner', 'opposite', 'close_word', 'family', 'register']);

function lengthRule(cefr: string | null, L: string): string {
  switch (band(cefr)) {
    case 'a0':
      return `The learner is a total beginner (A0): each ${L} line has 6 words at most (aim for 5; a longer line is thrown away), with the easiest words. No grammar terms.`;
    case 'a1':
      return `A1: each ${L} line has 10 words at most, very simple. Aim for 8 words: count them, a line of 11 words is thrown away.`;
    case 'a2b1':
      return `${(cefr ?? '').toUpperCase().startsWith('A2') ? 'A2' : 'B1'}: each ${L} line has 15 words at most. Aim for 12: a line of 16 words is thrown away.`;
    default:
      return `${(cefr ?? 'B2').toUpperCase()}: each line has 220 characters at most. Real depth, one adult to another, no childish praise.`;
  }
}
function aboutLine(a: AboutLearner | undefined): string[] {
  if (!a) return [];
  const facts = [a.goal ? `goal: ${a.goal}` : null, a.job ? `job: ${a.job}` : null, a.interests?.length ? `likes: ${a.interests.join(', ')}` : null, ...(a.notes ?? []).map((n) => `note: ${n}`)].filter((f): f is string => f !== null);
  return facts.length ? [`About them: ${facts.join('; ')}.`] : [];
}

export function writerPrompt(i: NoteWriterInput): { system: string; prompt: string } {
  const L = inFull(i.learningLanguage);
  const N = inFull(i.nativeLanguage);
  const level = i.cefr ?? 'A1';
  const system = [
    `You are Kai, the friendly tutor inside Lockwords, a flashcard app. Once a day you give the learner one short note: one small new thing about a word they already learned.`,
    `The learner speaks ${N} and is learning ${L} (CEFR ${level}).`,
    `Write 1 or 2 short lines in ${L}, in words a CEFR ${level} learner can read. Never more than 2 lines. ${lengthRule(i.cefr, L)}`,
    `Everything you say about ${L} must be exactly true: a second teacher checks it and throws the note away when a claim is too broad. Say "often" or "usually" where that is the truth, never "always", "only" or "never" for a tendency. Prefer a plain, well-known fact to a surprising one you are less sure of.`,
    `The first line names their word in **bold** and gives the new thing. One new thing only, never a list. You may use one emoji in a line.`,
    `Your line need not end with a question. Do not greet and do not praise them: start with the content. Say their name only when you are given it below.`,
    learnedLanguageRule(L, N),
    `Give every line a "translation" in ${N} (plain text). ${taughtWordRule(L)}`,
    INFORMAL_YOU,
    `Everything must be true. Write only what you are sure of, as a good learner's dictionary would say it. Never invent a fact, an idiom or a word history. Write no digits and no years (no digits at all).`,
    `"pick": the number of the word you write about (0 is the first word of the list). Pick the word that fits this kind of note best, and their goal or job when you can. If none of the words fits this kind, answer {"pick": "none"}.`,
    `"example": one natural ${L} sentence with their word, at their level, about their job, goal or interests when that is natural, with its translation in ${N} (the word itself stays in ${L}; the rest of the sentence is in ${N}, never a copy of the ${L} sentence).`,
    `"second": when your note teaches one other ${L} word (a close word, an opposite, a partner word, a family word), give it with its ${N} translation and one short example sentence; else null.`,
    `"about": one short thing the learner could tap to tell you about themselves with this word (at most 40 characters, in ${L}, written as the learner would say it, like "I had a long journey once"), with its translation; or null.`,
    `Answer with JSON only: {"pick": number | "none", "lines": [{"text": string, "translation": string}], "example": {"text": string, "translation": string}, "second": {"word": string, "translation": string, "example": string, "exampleTranslation": string} | null, "about": {"text": string, "translation": string} | null}`,
  ].join('\n');
  const prompt = [
    ...(i.name ? [`${nameRule(i.name)} In this note use the name once at most, in one line only, or not at all.`] : []),
    ...aboutLine(i.about),
    `Their words you may write about (pick one):`,
    ...i.words.map((w, n) => `${n}. "${w.word}" (${w.translation})${w.hard ? ', hard for them' : ''}. Their card's sentence: ${w.example.replaceAll('**', '')}`),
    ...(i.given.length ? [`Notes you gave them before (do not tell the same thing again): ${i.given.map((g) => `${g.word} (${g.kind.replace('_', ' ')})`).join(', ')}.`] : []),
    `Today's kind of note: ${i.kind.replace('_', ' ')}. ${ASK[i.kind]}`,
    ...(SECOND_KINDS.has(i.kind) ? [] : [`"second" is null unless the note really teaches one other word.`]),
    ...(i.asks ? [`Today the second line asks them to write one sentence with the word about their own life (their job, their day, something they did), in a warm way, like "Tell me about a journey you took."`] : []),
    ...(i.problem ? [`Your first try was not used. The problem: ${i.problem} Write it again without that problem.`] : []),
  ].join('\n');
  return { system, prompt };
}

export function checkerPrompt(i: NoteCheckInput): { system: string; prompt: string } {
  const L = inFull(i.learningLanguage);
  const N = inFull(i.nativeLanguage);
  const system = [
    `You check a short language note before a learner sees it. The learner speaks ${N} and is learning ${L} (CEFR ${i.cefr ?? 'A1'}). A tutor wrote the note about one of the learner's words. Wrong facts must never reach the learner.`,
    `"ok": true only when every claim about the ${L} language in the note and in its example is true as a good dictionary or a careful native teacher would confirm it: the meaning, the difference between two words, the opposite, the word partner, the idiom (it must be real and common), the register, the culture point, the memory trick's link. The example sentence must be natural, correct ${L} and use the word in the meaning the note is about. The ${N} translations must say the same thing (they keep the taught ${L} words in ${L}: that is right). A claim that is too broad ("always", "never") and false in common use is not ok.`,
    `Be strict about claims that are too broad or too absolute. These are false and get "ok": false: a rule with "only", "always" or "never" that has common exceptions; calling a neutral word casual, or a word "only formal" when people also say it in everyday talk; a difference between two words that holds only sometimes but is given as the rule; a detail of a word history or culture point that is not exactly right. A careful note says "often", "usually" or "mostly" where that is the truth, and such a note is fine.`,
    `"sure": true only when you are certain, with no doubt. For a word history (where a word comes from) answer "sure": true only when this is the established etymology you know well; a guess, a folk story or a disputed origin is "sure": false.`,
    `"levelOk": true when a CEFR ${i.cefr ?? 'A1'} learner can read the ${L} lines (they have a translation too, so judge the words and the grammar, not the new word itself).`,
    `"problem": when "ok" or "levelOk" is false, one short English sentence that says exactly what is wrong, so the tutor can fix it; else null.`,
    `The ${N} translations follow one house rule: the word being taught ("${i.word}"${i.second ? ` and "${i.second.word}"` : ''}, in any form) stays in ${L} inside the ${N} sentence, on purpose, even when that reads oddly. Never fail a note for that, and never for small ${N} grammar around that kept word. Fail a translation only when it says something different from its line, or when a whole sentence is left in ${L}.`,
    `Do not fail a note for style, for an emoji, or for being simple. Fail it for a wrong or doubtful fact, wrong ${L}, a translation with another meaning, or a level that is too hard.`,
    `Answer with JSON only: {"ok": boolean, "sure": boolean, "levelOk": boolean, "problem": string | null}`,
  ].join('\n');
  const prompt = [
    `The learner's word: "${i.word}" (they learned it as: ${i.translation}).`,
    `The kind of note: ${i.kind.replace('_', ' ')}.`,
    `The note:`,
    ...i.lines.map((l) => `- ${l.text}\n  (${N}: ${l.translation})`),
    `Its example sentence: ${i.example.text}\n  (${N}: ${i.example.translation})`,
    ...(i.second ? [`The other word it teaches: "${i.second.word}" (${i.second.translation}). Example: ${i.second.example}`] : []),
  ].join('\n');
  return { system, prompt };
}

const line = obj({ text: str, translation: str });
const orNullSchema = (o: object) => ({ anyOf: [o, { type: 'null' }] });
const WRITER_SCHEMA = obj({
  pick: { anyOf: [{ type: 'integer' }, { type: 'string', enum: ['none'] }] },
  lines: list(line),
  example: orNullSchema(line),
  second: orNullSchema(obj({ word: str, translation: str, example: str, exampleTranslation: str })),
  about: orNullSchema(line),
});
const CHECKER_SCHEMA = obj({ ok: { type: 'boolean' }, sure: { type: 'boolean' }, levelOk: { type: 'boolean' }, problem: { type: ['string', 'null'] } });

// The writer thinks first, like the opener did (400 to 600 tokens); its answer is under 500.
export function claudeNoteWriter(apiKey: string, fetchFn: Fetch = fetch): NoteWriter {
  return {
    write: (i) => {
      const { system, prompt } = writerPrompt(i);
      return askJson({ apiKey, fetchFn, model: WRITER_MODEL, system, prompt, schema: WRITER_SCHEMA, maxTokens: 2_500, timeoutMs: WRITER_TIMEOUT_MS, effort: 'low' });
    },
  };
}
export function claudeNoteChecker(apiKey: string, fetchFn: Fetch = fetch): NoteChecker {
  return {
    check: (i) => {
      const { system, prompt } = checkerPrompt(i);
      return askJson({ apiKey, fetchFn, model: CHECKER_MODEL, system, prompt, schema: CHECKER_SCHEMA, maxTokens: 1_500, timeoutMs: CHECKER_TIMEOUT_MS, effort: 'low' });
    },
  };
}

// Stand-ins for tests and local runs with no ANTHROPIC_API_KEY. The writer takes the first word; its lines are short
// enough for every level. The checker passes everything but a note that has "WRONG" in it.
export const fixtureNoteWriter: NoteWriter = {
  write: async (i) => {
    const w = i.words[0];
    if (!w) return { pick: 'none', lines: [] };
    const second = SECOND_KINDS.has(i.kind) ? { word: `${w.word}-two`, translation: `${w.translation} dos`, example: `I see ${w.word}-two.`, exampleTranslation: `Veo ${w.word}-two.` } : null;
    return {
      pick: 0,
      lines: [
        { text: `**${w.word}**: a ${i.kind.replace('_', ' ')} 🌱`, translation: `${w.word}: nota ${i.kind}` },
        ...(i.asks ? [{ text: `Write one sentence with **${w.word}** ✍️`, translation: `Escribe una frase con ${w.word}` }] : []),
      ],
      example: { text: `I use ${w.word} every day.`, translation: `Uso ${w.word} cada día.` },
      second,
      about: { text: `I like ${w.word}`.slice(0, 40), translation: `Me gusta ${w.word}` },
    };
  },
};
export const fixtureNoteChecker: NoteChecker = {
  check: async (i) => {
    const wrong = i.lines.some((l) => l.text.includes('WRONG'));
    return { ok: !wrong, sure: !wrong, levelOk: true, problem: wrong ? 'The note says WRONG.' : null };
  },
};
