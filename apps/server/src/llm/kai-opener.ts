import { z } from 'zod';

import { askJson, list, obj, str, type Fetch } from '../plan/model.js';
import { fitLine } from './kai-chat.js';
import { INFORMAL_YOU, learnedLanguageRule, levelVoice } from './kai-voice.js';
import { inFull } from './make-deck.js';
import { nameRule } from './name.js';

// AI task: Kai's daily opener in the Kai tab (docs/v2/round-5.md A3, docs/v2/contract.md 13a). One fast call a day per
// learner, made when the tab is first opened that day. The server picks the kind and the word and counts the numbers;
// the model only writes the lines (and the buttons of some kinds). Quiz buttons and the word card are the server's.

export type OpenerKind = 'fun_fact' | 'quiz' | 'praise' | 'sentence' | 'new_word' | 'about_day' | 'which_right' | 'culture' | 'fill_gap' | 'yesterday' | 'streak';
// What the opener may be about, so it can be personal (the Kai chat review of 2026-12-07: personal 1.9 of 5, every
// opener started "Hola, NAME"). All optional; the server fills what it has.
// The streak is not told here: it has its own opener (`streak`), and openers kept naming it every day (the eval, 2026-12-07).
export type AboutLearner = { goal?: string; job?: string; interests?: string[]; notes?: string[]; lastTalk?: { from: 'kai' | 'user'; text: string }[] };
export type OpenerInput = {
  kind: Exclude<OpenerKind, 'new_word'>; // new_word is fixed lines of the Kai script
  learningLanguage: string;
  nativeLanguage: string;
  cefr: string | null;
  name: string | null; // given every other day only: the opener need not greet by name
  word?: { word: string; translation: string; example: string }; // fun_fact, quiz, sentence, about_day, which_right, culture, fill_gap
  praise?: { learned: number; weeks: number; words: [string, string] }; // the server's numbers
  streak?: number; // streak: the server's number of days in a row
  about?: AboutLearner;
};
export const MAX_OPENER_LINE = 200;
export const GAP = '___';
// Translations are shown as plain text: bold marks the model adds anyway are taken out (they showed as stars).
const plainText = (max: number) => z.string().transform((t) => t.replaceAll('**', '').trim()).pipe(z.string().min(1).max(max));
// A longer line is cut at the end of a sentence, never thrown away (a real C1 culture opener was 230 characters).
const Line = z.object({ text: z.string().trim().min(1).transform(fitLine), translation: plainText(300) });
export const OpenerSchema = z.object({
  // 3 lines at most: an A0 opener has its own-language line too (a real A0 culture opener had 3).
  lines: z.array(Line).min(1).max(3),
  choices: z.array(z.object({ text: z.string().transform((t) => t.replaceAll('**', '').trim()).pipe(z.string().min(1).max(40)), translation: z.string().transform((t) => t.replaceAll('**', '').trim()).pipe(z.string().max(80)) })).max(3).default([]),
  // which_right: the two sentences, the right one and the one with a mistake (the server makes them the buttons).
  // Extra: a bad or long one is dropped, it never fails the opener (the model sometimes sends long ones for other kinds).
  right: z.unknown().optional().transform((t) => (typeof t === 'string' && t.trim() && t.trim().length <= 60 ? t.trim() : undefined)),
  wrong: z.unknown().optional().transform((t) => (typeof t === 'string' && t.trim() && t.trim().length <= 60 ? t.trim() : undefined)),
});
export type OpenerAnswer = z.infer<typeof OpenerSchema>;
export type OpenerWriter = { write(input: OpenerInput): Promise<unknown> };

const w = (i: OpenerInput) => `"${i.word!.word}" (${i.word!.translation})`;
const ASK: Record<OpenerInput['kind'], (i: OpenerInput) => string> = {
  fun_fact: (i) => `Tell one short, surprising fun fact about the word ${w(i)}: where it comes from, an old meaning, or a funny use. Only a fact you are sure of: if you are not sure of the word's history, give a fact about how people use it today instead. Then ask if they want to know more. Give 2 buttons (for example "Tell me more", "Quiz me").`,
  quiz: (i) => `Ask "Do you know **${i.word!.word}**?" in a fun way, and tell them to tap its meaning. Give NO buttons: the app shows the 3 meanings.`,
  praise: (i) => `Praise them warmly for their progress with these exact numbers, never other numbers: ${i.praise!.learned} words learned in ${i.praise!.weeks} week${i.praise!.weeks === 1 ? '' : 's'}, like "${i.praise!.words[0]}" and "${i.praise!.words[1]}". Then ask if they want to try a sentence. Give 2 buttons (for example "Thanks!", "Try a sentence").`,
  sentence: (i) => `Ask them to write one sentence with ${w(i)}; say you will fix it. Give 2 buttons: one asks for an example, one says "Not now".`,
  about_day: (i) => `Ask a short, warm question about their day, their job or one of their interests (see "About them"), that uses their word ${w(i)} in **bold**. Give 2 short buttons they could answer with.`,
  which_right: (i) => `Make a "Which is right?" game with their word ${w(i)}: one short, natural sentence that uses it right ("right") and the same sentence with one typical learner mistake in how the word is used ("wrong"), each at most 40 characters, no bold. Your line asks "Which is right?" in a fun way. Give NO buttons: the app shows the two sentences.`,
  culture: (i) => `Tell one small, true culture point tied to their word ${w(i)}: how or where people use it, a custom, a polite form. Only what you are sure of. Then ask a short question. Give 2 buttons.`,
  fill_gap: (i) => `Write one short sentence that needs their word ${w(i)}, with "${GAP}" in place of the word (never write the word itself). Ask them to fill the gap. Give NO buttons: the app shows 3 words.`,
  yesterday: () => `Pick up your last talk (see "Your last talk"): its open question, its word or what they told you, in a warm, natural way. Then ask one short question about it. Give 2 short buttons.`,
  streak: (i) => `Celebrate their streak with this exact number, never another: ${i.streak} days in a row of practice. Then ask if they want to keep going. Give 2 buttons.`,
};

// The facts an opener may use. A kind that needs none still gets them: a fact can make any opener personal.
function aboutLines(a: AboutLearner | undefined): string[] {
  if (!a) return [];
  const facts = [
    a.goal ? `goal: ${a.goal}` : null,
    a.job ? `job: ${a.job}` : null,
    a.interests?.length ? `likes: ${a.interests.join(', ')}` : null,
    ...(a.notes ?? []).map((n) => `note: ${n}`),
  ].filter((f): f is string => f !== null);
  const talk = a.lastTalk?.length ? [`Your last talk (an earlier day, oldest first):`, ...a.lastTalk.map((m) => `${m.from === 'kai' ? 'Kai' : 'Learner'}: ${m.text.slice(0, 200)}`)] : [];
  return [...(facts.length ? [`About them: ${facts.join('; ')}.`] : []), ...talk];
}

export function openerPrompt(i: OpenerInput): { system: string; prompt: string } {
  const L = inFull(i.learningLanguage);
  const N = inFull(i.nativeLanguage);
  const system = [
    `You are Kai, the friendly tutor inside Lockwords, a flashcard app. You speak first in the learner's Kai chat, once a day.`,
    `The learner speaks ${N} and is learning ${L} (CEFR ${i.cefr ?? 'A1'}).`,
    `Write 1 or 2 short lines (3 for A0; at most ${MAX_OPENER_LINE} characters each) in ${L}, in words a CEFR ${i.cefr ?? 'A1'} learner can read. Use one emoji per line and put the key word in **bold**.`,
    ...levelVoice(i.cefr, L, N),
    learnedLanguageRule(L, N),
    INFORMAL_YOU,
    `Give every line a "translation" in ${N} (plain text). Buttons ("choices") are short replies the learner taps (at most 40 characters), in ${L}, each with its "translation".`,
    `Make it about their life when you can: use at most one fact about them (their job, interests, goal, or your last talk), a different one each day. Do not start with a greeting and their name: start with the content, and start differently each day.`,
    `Never invent numbers. Use the learner's name at most once. Use digits 0 to 9 for numbers.`,
    `Answer with JSON only: {"lines": [{"text": string, "translation": string}], "choices": [{"text": string, "translation": string}], "right": string | null, "wrong": string | null}`,
  ].join('\n');
  return { system, prompt: [...(i.name ? [nameRule(i.name)] : []), ...aboutLines(i.about), ASK[i.kind](i)].join('\n') };
}

const strOrNull = { type: ['string', 'null'] };
const SCHEMA = obj({ lines: list(obj({ text: str, translation: str })), choices: list(obj({ text: str, translation: str })), right: strOrNull, wrong: strOrNull });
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
    const two = [{ text: 'Sure!', translation: '¡Claro!' }, { text: 'Not now', translation: 'Ahora no' }];
    if (i.kind === 'about_day') return { lines: [{ text: `Busy day? Did you need **${i.word!.word}** today? 🙂`, translation: `¿Día ocupado?` }], choices: two };
    if (i.kind === 'which_right') return { lines: [{ text: `Which is right? 🤔 One has a mistake with **${i.word!.word}**.`, translation: '¿Cuál está bien?' }], right: `I like ${i.word!.word}.`.slice(0, 40), wrong: `I likes ${i.word!.word}.`.slice(0, 40) };
    if (i.kind === 'culture') return { lines: [{ text: `People say **${i.word!.word}** a lot at work 🏢 Do you?`, translation: `La gente dice ${i.word!.word} mucho` }], choices: two };
    if (i.kind === 'fill_gap') return { lines: [{ text: `Fill the gap ✏️ I need ${GAP} every day.`, translation: 'Completa el hueco' }] };
    if (i.kind === 'yesterday') return { lines: [{ text: 'Last time we talked about your day 🙂 How is it today?', translation: 'La última vez hablamos de tu día' }], choices: two };
    if (i.kind === 'streak') return { lines: [{ text: `**${i.streak}** days in a row! 🔥 Keep going?`, translation: `¡${i.streak} días seguidos!` }], choices: two };
    return { lines: [{ text: `Make a sentence with **${i.word!.word}** ✍️ I’ll fix it.`, translation: `Haz una frase con ${i.word!.word}` }], choices: [{ text: 'Show me an example', translation: 'Muéstrame un ejemplo' }, { text: 'Not now', translation: 'Ahora no' }] };
  },
};
