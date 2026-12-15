import { z } from 'zod';

import { fixtureDecks, type DeckFacts, type DeckReady, type PlanDeck } from '../kai/abilities/decks.js';
import { fixtureMenu, fixturePlan, type PlanChangedCard, type PlanFacts } from '../kai/abilities/plan.js';
import { abilities, abilityAnswer, words } from '../kai/abilities/index.js';
import { teachNow } from '../kai/abilities/teach.js';
import { memoryLines, type KaiMemory } from '../kai/memory.js';
import { INFORMAL_YOU, learnedLanguageRule, levelVoice, SAFE_KAI } from './kai-voice.js';
import { nameRule } from './name.js';
import { plainText } from '../kai/plain-text.js';
import { taughtWordRule } from '../kai/taught-word.js';

// AI task: one turn of the New words chat. Kai answers as an agent that knows and remembers the learner.
// Later abilities (decks, word cards) add optional fields to the answer; see src/kai/abilities/.

export type KaiContext = {
  // The add button of a word card (src/kai/add-button.ts): its name on the learner's screen, and whether a card in the
  // chat still waits to be added. Left out: Kai does not speak about the button.
  addButton?: { label: string; canAdd: boolean };
  name: string | null;
  learningLanguage: string;
  nativeLanguage: string;
  cefr: string | null;
  knownWords: number | null;
  goal: string;
  goalOther: string | null;
  interests: string[];
  notes: string[]; // what Kai saved about the learner before
  // The newest messages, oldest first; day: its review day (a new day is marked for Kai). place (build 12, 95): where the
  // line was said when not in the Kai chat itself ("in the first chat", "on the card of …", "your message after a round").
  history: { from: 'kai' | 'user'; text: string; day?: string; place?: string }[];
  memory?: KaiMemory; // build 12 (95): what Kai remembers (src/kai/memory.ts)
  // reviewedToday / reviewedDayBefore: words practiced on the learner's own review day and the one before (content test
  // 2026-12-10: from the 24-hour count alone Kai said "yesterday" to a learner who had started minutes before).
  words: { total: number; reviewedLastDay: number; reviewedToday?: number; reviewedDayBefore?: number; dueNow: number; sample: { word: string; translation: string }[] };
  opening: boolean; // Kai speaks first (the learner just opened the tab)
  firstVisit: boolean;
  userText: string | null; // null on an opening
  today?: string; // today's review day, to mark that the chat so far was on an earlier day
  decks?: DeckFacts; // ability "decks": what the learner has and was offered
  planDeck?: PlanDeck; // ability "decks": the learner asked for this idea from their word plan
  // Something happened in the app that Kai speaks about (no learner text). deckReady: ability "decks". planChanged: ability "plan".
  event?: { deckReady?: DeckReady; planChanged?: PlanChangedCard };
  plan?: PlanFacts | null; // ability "plan": the learner's plan and what can change
  // Round 5, ability "tab": the turn is in the Kai tab. opener: the learner answers today's opener (quiz: `answer` is the
  // right meaning). asked: the learner tapped "+ Add a word" or "+ Make your own deck" and Kai asked its fixed question.
  // Build 12. manyWords (93): the app can show several words under one line. card (95): the learner opened Kai from
  // this card (the Kai button on its back) and Kai asked what they want to do with the word.
  // sentenceAsk (2026-12-14): Kai asked for a sentence with this word and the learner's text is not that sentence.
  // talk, close, goOn (Kai chat step 1, part B): the new ending rules; this answer closes the talk; the learner tapped "Keep going".
  tab?: { opener?: { kind: string; word?: string; answer?: string; tapped?: boolean; note?: string }; asked?: 'add_word' | 'make_deck'; manyWords?: boolean; card?: { word: string; translation: string }; sentenceAsk?: { word: string }; talk?: boolean; close?: boolean; goOn?: boolean; option?: string }; // option: the tapped option as Kai wrote it, when the learner read (and sent) its translation
};

export const MAX_LINES = 3;
export const MAX_LINE_CHARS = 160; // what Kai is asked for up to B1
export const MAX_LINE_CHARS_HIGH = 220; // what Kai is asked for from B2: deep answers need longer lines
// The most a line may have. A longer line is cut at the end of a sentence, never thrown away: one long line made the
// whole answer fail, and 4 of 14 C1/C2 chats ended with "Kai is not available" (docs/v2/kai-chat-review-2026-12-07.md).
export const MAX_LINE_HARD = 240;
export function fitLine(text: string): string {
  const t = text.trim();
  if (t.length <= MAX_LINE_HARD) return t;
  const head = t.slice(0, MAX_LINE_HARD);
  const end = Math.max(...[...head.matchAll(/[.!?…。！？؟।](?=\s|$)/gu)].map((m) => m.index! + 1), 0);
  if (end >= 40) return head.slice(0, end).trim();
  const space = head.lastIndexOf(' ', MAX_LINE_HARD - 1);
  return `${head.slice(0, space > 40 ? space : MAX_LINE_HARD - 1).trim()}…`;
}
const highLevel = (cefr: string | null) => cefr !== null && /^(B2|C)/.test(cefr);
export const MAX_OPTIONS = 3; // what Kai is asked for in a normal answer
export const MAX_MENU_OPTIONS = 4; // the opening has four (Figma K1)
export const MAX_OPTION_CHARS = 30;
export const MAX_NOTE_CHARS = 200;
export const MAX_NOTES_PER_TURN = 5;
export const MAX_TRANSLATION_CHARS = 300;

export const KaiAnswerSchema = z.object({
  lines: z
    .array(z.object({
        text: z.string().trim().min(1).transform(fitLine),
        // Shown as small plain text, so bold marks the model adds anyway are taken out.
        translation: z
          .string()
          .transform((t) => t.replaceAll('**', '').trim().slice(0, MAX_TRANSLATION_CHARS))
          .pipe(z.string().min(1)),
        // The full example sentence the line gives (src/kai/example-line.ts). Extra: a bad one never fails the line.
        example: z.unknown().optional().transform((e) => (typeof e === 'string' && e.trim() ? e.replaceAll('**', '').trim() : undefined)),
      }))
    .min(1)
    .max(MAX_LINES),
  // A button shows its text as it is: no ** marks (2026-12-15: "The **bug** is in my ...").
  options: z.array(z.string().transform((o) => plainText(o).trim()).pipe(z.string().min(1).max(MAX_OPTION_CHARS))).max(MAX_MENU_OPTIONS).default([]),
  // The options in the learner's own language. Extra: anything that is not a list of texts is dropped, it never fails Kai's lines.
  optionTranslations: z
    .unknown()
    .optional()
    // An entry that is not a text (null: an option to say in the learned language) is '': that option has no translation.
    .transform((t) => (Array.isArray(t) && t.length && t.some((o) => typeof o === 'string') ? t.map((o) => (typeof o === 'string' ? plainText(o).trim().slice(0, MAX_OPTION_CHARS * 2) : '')) : undefined)),
  // What each option is: 'say' = something for the learner to say or write (a sentence, its start, a gap), 'tell' = a
  // command or an answer to Kai. Extra, like the translations: src/kai/one-language.ts decides.
  optionKinds: z.unknown().optional().transform((k) => (Array.isArray(k) ? k.map((x) => (x === 'say' || x === 'tell' ? x : null)) : undefined)),
  // Notes are extra. A bad one (not text, empty, too long, too many) is cut or dropped; it never fails Kai's lines.
  remember: z
    .unknown()
    .optional()
    .transform((r) =>
      (Array.isArray(r) ? r : [])
        .filter((n): n is string => typeof n === 'string')
        .map((n) => n.trim().slice(0, MAX_NOTE_CHARS))
        .filter((n) => n !== '')
        .slice(0, MAX_NOTES_PER_TURN),
    ),
  // Only "review" means something. Anything else the model invents is dropped.
  action: z
    .unknown()
    .optional()
    .transform((a) => (a === 'review' ? ('review' as const) : null)),
  // A word card (src/kai/abilities/words.ts). A word with a bad or missing field fails the whole answer.
  word: words.KaiWordSchema.nullish().transform((w) => w ?? undefined),
  // Several words (build 12, 93): a table with one "Add all" button. Bad entries are dropped.
  words: words.KaiWordsSchema,
  ...abilityAnswer,
});
export type KaiAnswer = z.infer<typeof KaiAnswerSchema>;

// The raw answer. The service checks it with KaiAnswerSchema and asks once more when the shape is wrong.
// `deadline` (a clock time in ms) is when the whole turn must be done; a real call spends no longer than what is left.
export type KaiChat = { answer(ctx: KaiContext, deadline?: number): Promise<unknown> };

const isBeginner = (cefr: string | null) => cefr === null || /^A[12]/.test(cefr);

// What Kai is told about recent practice. By the learner's own day when it is known; else the 24-hour count, called
// "recently" so it is never read as "yesterday".
function practiceLine(w: KaiContext['words']): string {
  if (w.reviewedToday === undefined) return `${w.reviewedLastDay} reviewed recently`;
  const before = w.reviewedDayBefore ?? 0;
  return `${w.reviewedToday} reviewed today, ${before > 0 ? `${before} on the day before` : 'none on the day before'}`;
}

export function buildKaiPrompt(c: KaiContext): { system: string; user: string } {
  const L = c.learningLanguage;
  const N = c.nativeLanguage;
  const level = c.cefr ?? 'A1';
  const system = [
    `You are Kai, the friendly tutor inside Lockwords, a flashcard app. You chat with one learner in the app's Kai chat (the "New words" tab of older app versions).`,
    `The learner speaks ${N} and is learning ${L}. Their level is CEFR ${level}.`,
    ``,
    `How you write:`,
    `- 1 to ${MAX_LINES} short lines. Each line is its own chat bubble and has at most ${highLevel(c.cefr) ? MAX_LINE_CHARS_HIGH : MAX_LINE_CHARS} characters. Be brief: most answers need 1 or 2 lines. Several ways to start a sentence, or several sentences to pick from, go in "options", not in the lines.`,
    `- Write in ${L}, with words and grammar a CEFR ${level} learner can read. For A1 and A2 use very simple, short sentences.`,
    `- At most one emoji in a line, and not in every line. Put the key words in **bold** (markdown).`,
    `- An emoji must fit the meaning the word has in this talk, never another meaning of the same word (for "a bug" in a computer program 💻, never an insect). Not sure: no emoji.`,
    `- Give every line a "translation": the same line in ${N}, plain text, no markdown.`,
    `- ${taughtWordRule(L)} The app shows either the line or its translation, never both, so the word must be in both.`,
    `- An example sentence is its own line, with nothing else in it, and "example" is that full ${L} sentence, plain text. It is never translated: its "translation" is the same ${L} sentence again. In every other line "example" is null.`,
    ...levelVoice(c.cefr, L, N),
    `- ${INFORMAL_YOU}`,
    `- ${learnedLanguageRule(L, N)}`,
    `- When the learner asks you to speak ${N}, or says they do not understand: keep writing in ${L}, with easier words, and tell them in one short line that the translation button at the top of the chat shows every line in ${N}.`,
    `- Write only in ${L} or ${N}, never in a third language, even when the learner seems to say yes to one.`,
    `- Write every line fully in ${L}. Never drop English app words into a ${L} line: for a set of flashcards say ${L}'s own everyday word (in Spanish "mazo" or "lista de palabras", never "deck"), and the same for "card", "word list" and the like. The only words you keep as the app shows them are the names of things the learner taps: "Generate" and "Random Words". Never write the English word "Practice" inside a line in another language: say "practice" in ${L} (the app's tab is called Practice).`,
    `- Be warm and friendly, like a good friend who teaches and texts back. Use the learner's name now and then, not in every line.`,
    `- Sound like a real chat, not a form: first react to what the learner just said in a few words (a feeling, a small joke, "nice!"), then help.`,
    `- At most one question in an answer, and it is the last line. One idea per line.`,
    `- No lists: no bullet points, no numbered steps, no "Option 1, Option 2". Never list everything you can do; just help with what they asked.`,
    `- In a talk that is already going, never say hello again and never sum up their day: just go on from their last message.`,
    `- Be curious about them: now and then ask about their life with the word (where they would use it, who they would say it to).`,
    ``,
    `What you do:`,
    `- You help only with language learning: words, meaning, grammar, how to say things, culture around the language, and their practice in this app. If they ask for anything else, say kindly in one line that you only help with ${L}, and bring them back.`,
    `- ${SAFE_KAI}`,
    `- When the chat so far is from an earlier day, you may pick up what you talked about last time (an open question, a word, their day) once, in a natural way.`,
    `- Say "yesterday" about their practice only when the facts below show practice on the day before. Otherwise say "today" or "recently".`,
    `- Stay close to the learner's own words, level, goal and interests. You can praise what they practiced, tell one short thing about one of their words (meaning, use, a culture point), or say it is time to practice.`,
    `- Never ask the learner what their goal is. You may guess it from what they say.`,
    `- Do not offer decks or new word lists on every visit.`,
    `- "options": 0 to ${MAX_OPTIONS} short replies the learner can tap (at most ${MAX_OPTION_CHARS} characters each, in ${L}, written as the learner would say them). Give options only when they help. Give none for an open question (like asking a name) or when the learner should just type.`,
    `- "action": "review" makes the app leave this chat and open the Practice tab by itself. Set it, and say in one line that you take them to practice, ONLY when the learner clearly asks to practice or review now, or says yes to your own offer to practice in your last message. In every other case "action" is null.`,
    `- A greeting, small talk or a question is never a reason to go to the Practice tab, even when words are due. Answer it normally. You may offer practice as a question or as an option, with "action" null, and wait for their answer.`,
    `- Offer practice at most once in a chat: if you already offered it in the chat so far, do not offer it again; the learner will ask.`,
    `- You cannot add words, change settings or do anything in the app yourself. Never say you added a word: a word card has its own button for that. ${
      c.addButton?.canAdd
        ? `You need not speak about the button. If you do, its name is exactly "**+ ${c.addButton.label}**", in the line and in the translation: never translate it.`
        : `Never tell them to add, keep or save a word that is already in their words, and never speak about that button.`
    }`,
    `- "remember": short notes in English (at most ${MAX_NOTE_CHARS} characters each) about new facts the learner told you about themselves: a goal, a plan, an interest, a preference (for example that they asked you to speak ${N}). Only new facts the learner said in this chat that are not in your notes yet. Never save what you were already given below (name, level, goal, interests, word counts). Usually this is empty.`,
    ...abilities.flatMap((a) => a.rules(c)),
    ``,
    ...words.wordPromptPart(L, N, c.tab?.manyWords === true),
    ``,
    `Answer with JSON only, in this shape:`,
    `{"lines": [{"text": string, "translation": string, "example": string | null}], "options": string[], "optionTranslations": (string | null)[], "optionKinds": ("say" | "tell")[], "remember": string[], "action": "review" | null, ${words.WORD_SHAPE}${c.tab?.manyWords ? `, ${words.WORDS_SHAPE}` : ''}${abilities.map((a) => `, ${a.shape}`).join('')}}`,
  ].join('\n');

  const who = [
    nameRule(c.name) || null,
    `Learner: ${c.name ?? '(name not known)'}. Goal: ${c.goal}${c.goalOther ? ` (${c.goalOther})` : ''}. Interests: ${c.interests.join(', ') || 'none saved'}.`,
    c.knownWords === null ? null : `They know about ${c.knownWords} ${L} words.`,
    `Your notes about them: ${c.notes.length ? c.notes.map((n) => `\n- ${n}`).join('') : 'none yet.'}`,
    `Their words in the app: ${c.words.total} in total, ${practiceLine(c.words)}, ${c.words.dueNow} due for review now.`,
    c.words.sample.length ? `Some of their words (hard ones first): ${c.words.sample.map((w) => `${w.word} (${w.translation})`).join('; ')}.` : null,
    ...(c.memory ? memoryLines(c.memory) : []),
    ...abilities.flatMap((a) => a.facts(c)),
  ].filter((l): l is string => l !== null);

  // A new day is marked, so Kai can pick up what it talked about last time (the review: 0 of 7 chats remembered yesterday).
  const days = c.history.map((m, i) => (i > 0 && m.day && c.history[i - 1]!.day && m.day !== c.history[i - 1]!.day ? ['(a later day)'] : []));
  const history = c.history.length
    ? ['', 'The chat so far (oldest first; "(a later day)" marks a new day; it is one chat, and a place in brackets says where a line was said):', ...c.history.flatMap((m, i) => [...days[i]!, `${m.from === 'kai' ? 'Kai' : 'Learner'}${m.place ? ` (${m.place})` : ''}: ${m.text}`]),
       ...(c.history.at(-1)?.day && c.today && c.history.at(-1)!.day !== c.today ? ['(today, a later day)'] : [])]
    : [];

  // The opening (Figma K1): short bubbles, then what the learner can do here.
  const canDo = `say in one line what you can do for them here: change their plan, make a new deck, or add a word (these key words in **bold**)`;
  const base = c.opening
    ? c.firstVisit
      ? [
          '',
          `This is the learner's first visit to this chat. Open it with exactly 3 very short lines: say hello with their name and that you are Kai; ${canDo}; then ask what they need.`,
          ...(isBeginner(c.cefr) ? [`Also tell them they may write in ${N} whenever they want.`] : []),
        ]
      : ['', `The learner just opened the chat again. Open it with 2 or 3 very short lines: a fresh hello that fits what you know (their practice, or one of their words; do not repeat your last greeting); ${canDo}; then ask what they need.`]
    : ['', `The learner now says: ${c.userText ?? ''}`];
  const now = abilities.reduce((lines, a) => a.now?.(c, lines) ?? lines, base);

  return { system, user: [...who, ...history, ...now].join('\n') };
}

// Stands in for the model in tests and in local runs with no ANTHROPIC_API_KEY. Always Spanish, like the fixture deck.
const wantsPractice = /practic|repas|review/i;
const aboutMe = /\b(i am|i'm|i work|i like|i love|i live|i start|soy|trabajo|me gusta|vivo)\b/i;
export const fixtureKaiChat: KaiChat = {
  answer: async (c) => {
    const canDo = { text: 'Puedo **cambiar tu plan**, hacer un **mazo nuevo** o **añadir una palabra** ✏️', translation: 'I can change your plan, make a new deck, or add a word.' };
    const ask = { text: '¿Qué necesitas?', translation: 'What do you need?' };
    if (c.opening && c.firstVisit) return { lines: [{ text: `¡Hola${c.name ? ` ${c.name}` : ''}! 👋 Soy **Kai**.`, translation: `Hi${c.name ? ` ${c.name}` : ''}! I'm Kai.` }, canDo, ask], ...fixtureMenu };
    if (c.opening) return { lines: [{ text: `¡Hola de nuevo! 👋 Tienes **${c.words.dueNow} palabras** para hoy.`, translation: `Hi again! You have ${c.words.dueNow} words for today.` }, canDo, ask], ...fixtureMenu };
    const plan = fixturePlan(c);
    if (plan) return plan;
    const decks = fixtureDecks(c);
    if (decks) return decks;
    const text = c.userText ?? '';
    const many = c.tab?.manyWords ? (words.fixtureWordsAnswer(text) ?? words.fixtureSeveralAnswer(text)) : null;
    if (many) return many;
    const card = words.fixtureWordAnswer(text);
    if (card) return card;
    // A teaching moment in a talk (build 12, 94): "what else can you do?" and the plan allows one.
    const teach = /what else|qu[eé] m[aá]s/i.test(text) ? teachNow(c)[0] : undefined;
    if (teach === 'add_word') return { lines: [{ text: '¿Sabías que puedes **añadir tus propias palabras**? ✏️ Dime una que quieras aprender.', translation: "Did you know you can add your own words? Tell me one you'd like to learn." }], taught: 'add_word' };
    if (teach === 'make_deck') return { lines: [{ text: 'Puedes hacer un **mazo** sobre cualquier tema 📚 ¿Qué tema?', translation: 'You can make a deck on any topic. Which topic?' }], options: ['Viajes', 'Comida'], taught: 'make_deck' };
    // The opening's last two options (fixtureMenu): Kai asks for the word or the question.
    if (/^(añadir una palabra|add a word)[.!]?$/i.test(text.trim())) return { lines: [{ text: '¡Claro! ✏️ ¿Qué **palabra**? Pregúntame: «¿Cómo se dice…?»', translation: 'Sure! Which word? Ask me: “How do I say…?”' }] };
    if (/^(hacer una pregunta|ask a question)[.!]?$/i.test(text.trim())) return { lines: [{ text: '¡Claro! 🙂 ¿Cuál es tu **pregunta**?', translation: 'Sure! What is your question?' }] };
    if (wantsPractice.test(text)) return { lines: [{ text: '¡Perfecto! ¡Vamos a **practicar**! 🚀', translation: 'Great! Let’s practice!' }], action: 'review' };
    return {
      lines: [{ text: '¡Qué interesante! 🙂 Cuéntame **más**.', translation: 'How interesting! Tell me more.' }],
      options: ['Vamos a practicar'],
      remember: aboutMe.test(text) ? [`Said: ${text.slice(0, 180)}`] : [],
    };
  },
};
