import { z } from 'zod';

import { askJson, list, obj, str, type Fetch } from '../plan/model.js';
import { nameRule } from './name.js';

// AI task: Kai's daily opener in the Kai tab (docs/v2/round-5.md A3, docs/v2/contract.md 13a). One fast call a day per
// learner, made when the tab is first opened that day. The server picks the kind and the word and counts the numbers;
// the model only writes the lines (and the buttons of some kinds). Quiz buttons and the word card are the server's.

export type OpenerKind = 'fun_fact' | 'quiz' | 'praise' | 'sentence' | 'new_word';
export type OpenerInput = {
  kind: Exclude<OpenerKind, 'new_word'>; // new_word is fixed lines of the Kai script
  learningLanguage: string;
  nativeLanguage: string;
  cefr: string | null;
  name: string | null;
  word?: { word: string; translation: string; example: string }; // fun_fact, quiz, sentence
  praise?: { learned: number; weeks: number; words: [string, string] }; // the server's numbers
};
export const MAX_OPENER_LINE = 200;
// Translations are shown as plain text: bold marks the model adds anyway are taken out (they showed as stars).
const plainText = (max: number) => z.string().transform((t) => t.replaceAll('**', '').trim()).pipe(z.string().min(1).max(max));
const Line = z.object({ text: z.string().trim().min(1).max(MAX_OPENER_LINE), translation: plainText(300) });
export const OpenerSchema = z.object({
  lines: z.array(Line).min(1).max(2),
  choices: z.array(z.object({ text: z.string().trim().min(1).max(40), translation: z.string().transform((t) => t.replaceAll('**', '').trim()).pipe(z.string().max(80)) })).max(3).default([]),
});
export type OpenerAnswer = z.infer<typeof OpenerSchema>;
export type OpenerWriter = { write(input: OpenerInput): Promise<unknown> };

const ASK: Record<OpenerInput['kind'], (i: OpenerInput) => string> = {
  fun_fact: (i) => `Tell one short, surprising fun fact about the word "${i.word!.word}" (${i.word!.translation}): where it comes from, an old meaning, or a funny use. Only a fact you are sure of: if you are not sure of the word's history, give a fact about how people use it today instead. Then ask if they want to know more. Give 2 buttons (for example "Tell me more", "Quiz me").`,
  quiz: (i) => `Ask "Do you know **${i.word!.word}**?" in a fun way, and tell them to tap its meaning. Give NO buttons: the app shows the 3 meanings.`,
  praise: (i) => `Praise them warmly for their progress with these exact numbers, never other numbers: ${i.praise!.learned} words learned in ${i.praise!.weeks} week${i.praise!.weeks === 1 ? '' : 's'}, like "${i.praise!.words[0]}" and "${i.praise!.words[1]}". Then ask if they want to try a sentence. Give 2 buttons (for example "Thanks!", "Try a sentence").`,
  sentence: (i) => `Ask them to write one sentence with "${i.word!.word}" (${i.word!.translation}); say you will fix it. Give 2 buttons: one asks for an example, one says "Not now".`,
};

export function openerPrompt(i: OpenerInput): { system: string; prompt: string } {
  const system = [
    `You are Kai, the friendly tutor inside Lockwords, a flashcard app. You speak first in the learner's Kai chat, once a day.`,
    `The learner speaks ${i.nativeLanguage} and is learning ${i.learningLanguage} (CEFR ${i.cefr ?? 'A1'}).`,
    `Write 1 or 2 short lines (at most ${MAX_OPENER_LINE} characters each) in ${i.learningLanguage}, in words a CEFR ${i.cefr ?? 'A1'} learner can read. Use one emoji per line and put the key word in **bold**.`,
    `Give every line a "translation" in ${i.nativeLanguage} (plain text). Buttons ("choices") are short replies the learner taps (at most 40 characters), in ${i.learningLanguage}, each with its "translation".`,
    `Never invent numbers. Use the learner's name at most once, written in ${i.learningLanguage}'s letters in a ${i.learningLanguage} line. Use digits 0 to 9 for numbers.`,
    `Answer with JSON only: {"lines": [{"text": string, "translation": string}], "choices": [{"text": string, "translation": string}]}`,
  ].join('\n');
  return { system, prompt: `${i.name ? `${nameRule(i.name)}\n` : ''}${ASK[i.kind](i)}` };
}

const SCHEMA = obj({ lines: list(obj({ text: str, translation: str })), choices: list(obj({ text: str, translation: str })) });
const OPENER_MODEL = 'claude-haiku-5-5'; // fast: the learner waits when the tab opens
// The model thinks first (400 to 600 tokens): with 800, 9 of 21 fun facts were cut off and fell back to "new word"
// (docs/v2/kai-chat-review-2026-12-07.md). The answer itself is under 300 tokens. With room to think a fun fact takes
// about 5 s and up to 7.6 s (21 real calls, 2026-12-07), so 8 s was too tight. Thinking off was faster (3.5 s) but
// its word facts were wrong more often, so it stays on.
export const OPENER_TIMEOUT_MS = 12_000;
const OPENER_MAX_TOKENS = 2_000;

export function claudeOpenerWriter(apiKey: string, fetchFn: Fetch = fetch): OpenerWriter {
  return {
    write: (i) => {
      const { system, prompt } = openerPrompt(i);
      return askJson({ apiKey, fetchFn, model: OPENER_MODEL, system, prompt, schema: SCHEMA, maxTokens: OPENER_MAX_TOKENS, timeoutMs: OPENER_TIMEOUT_MS, effort: 'low' });
    },
  };
}

// Stands in for the model in tests and local runs with no ANTHROPIC_API_KEY.
export const fixtureOpenerWriter: OpenerWriter = {
  write: async (i) => {
    if (i.kind === 'fun_fact') return { lines: [{ text: `Fun fact: **${i.word!.word}** is an old word 📜`, translation: `Dato: ${i.word!.word} es una palabra antigua` }], choices: [{ text: 'Tell me more', translation: 'Cuéntame más' }, { text: 'Quiz me', translation: 'Ponme a prueba' }] };
    if (i.kind === 'quiz') return { lines: [{ text: `Do you know **${i.word!.word}**? 🤔 Tap its meaning.`, translation: `¿Conoces ${i.word!.word}?` }] };
    if (i.kind === 'praise') return { lines: [{ text: `You learned **${i.praise!.learned}** words in ${i.praise!.weeks} week${i.praise!.weeks === 1 ? '' : 's'}, like **${i.praise!.words[0]}** 🎉`, translation: `Aprendiste ${i.praise!.learned} palabras` }], choices: [{ text: 'Thanks!', translation: '¡Gracias!' }, { text: 'Try a sentence', translation: 'Probar una frase' }] };
    return { lines: [{ text: `Make a sentence with **${i.word!.word}** ✍️ I’ll fix it.`, translation: `Haz una frase con ${i.word!.word}` }], choices: [{ text: 'Show me an example', translation: 'Muéstrame un ejemplo' }, { text: 'Not now', translation: 'Ahora no' }] };
  },
};
