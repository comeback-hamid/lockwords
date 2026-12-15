import { z } from 'zod';

// Ability: Kai answers "how do I say…?" with a word card the learner can keep.
// The card rides on Kai's answer as `word` and is saved with Kai's last line of the turn.
// Adding it to a "Random Words N" deck is in src/decks/random-words.ts.

export const MAX_WORD_CHARS = 60;
// Plain text: bold marks the model adds anyway are taken out before the length is checked.
const plain = (max: number) =>
  z
    .string()
    .transform((t) => t.replaceAll('**', '').trim())
    .pipe(z.string().min(1).max(max));
// A card's front never ends with a full stop, like a deck card (src/plan/content-rules.ts `looksLikeSentence`):
// "My car broke down." is kept as "My car broke down" (content test 2026-12-10). A question or "!" keeps its mark, and
// so does one word with a dot ("etc.").
const noFullStop = (t: string) => (/[。۔]$/u.test(t) || (/\.$/u.test(t) && /\s/u.test(t)) ? t.replace(/[.。۔]+$/u, '').trim() : t);
export const KaiWordSchema = z.object({
  word: plain(MAX_WORD_CHARS).transform(noFullStop).pipe(z.string().min(1)),
  translation: plain(120),
  example: z.string().trim().min(1).max(300), // the word may be marked **like this**; the card shows it green
  exampleTranslation: plain(300),
});
export type KaiWord = z.infer<typeof KaiWordSchema>;
// Build 12 (93): several words in one answer, shown as a table with one "Add all" button. Extra: an entry with a bad
// field is dropped and a word named twice shows once; it never fails Kai's lines. Fewer than 2 good words = no table.
export const MAX_WORDS = 10;
export const KaiWordsSchema = z
  .unknown()
  .optional()
  .transform((list) => {
    const good = (Array.isArray(list) ? list : []).flatMap((w) => {
      const parsed = KaiWordSchema.safeParse(w);
      return parsed.success ? [parsed.data] : [];
    });
    const once = good.filter((w, i) => good.findIndex((o) => o.word.toLowerCase() === w.word.toLowerCase()) === i).slice(0, MAX_WORDS);
    return once.length ? once : undefined;
  });
// What a chat message shows: the word, the deck that would take it now (or took it), and what happened to it.
// addTo: the deck's saved title ("Random Words 1"). addToLabel: the name the V2 app shows ("Random words · December").
export type KaiMessageWord = KaiWord & { addTo: string; addToLabel?: string; added: boolean; already: boolean };

// A card's example is plain text.
export const cardExample = (example: string) => example.replaceAll('**', '');

// One history line as Kai is told it: a line that had a card also says which word, so "another way to say it" has something to go on.
// A word the learner has added since says so (2026-12-15: Kai told them to add a word they had just added).
type HistoryWord = KaiWord & { added?: boolean; already?: boolean };
const inHistory = (w: HistoryWord) => `${w.word} = ${w.translation}${w.added || w.already ? ', already in their words' : ''}`;
export const wordInHistory = (text: string, word: HistoryWord | undefined, words?: readonly HistoryWord[]) =>
  words?.length ? `${text} [word cards: ${words.map(inHistory).join('; ')}]` : word ? `${text} [word card: ${inHistory(word)}]` : text;

// L = the learning language, N = the learner's own language.
// many: the app can show several words under one line (a table with "Add all"). Apps before build 13 cannot.
// Build 18 (item 125): a request for several phrases ("four phrases to say…", also in ${N}) is answered at once with
// that many cards. Before, "words" was only for words the learner named, so Kai asked first or wrote "a / b / c / d".
export function wordPromptPart(L: string, N: string, many = false): string[] {
  return [
    `Word cards:`,
    `- Give a word card when the learner asks how to say something in ${L}, asks what a word means, or names a word they want to keep. Then write 1 short line and set "word": {"word", "translation", "example", "exampleTranslation"}.`,
    `- "word": the ${L} word or short phrase (at most ${MAX_WORD_CHARS} characters), as a dictionary shows it (nouns with their article where ${L} has one). "translation": its meaning in ${N}, short. "example": one natural, simple sentence in ${L} that uses the word, with the word marked in **bold**. "exampleTranslation": that sentence in ${N}, plain text.`,
    `- A phrase, an expression, an idiom or a short everyday sentence is a word card like any single word: "word" is then the whole phrase.`,
    `- The learner may ask in ${N}, and often by voice, so the text can have small slips. Read the request by its meaning. A number with the ${N} word for phrase, expression, sentence, idiom or "way to say" asks for that many ${L} phrases: it is never a request for a deck and never a request for single words.`,
    ...(many
      ? [
          `- One card per answer when the learner asks about one word. Every other language question (grammar, the difference between two words, culture) gets a short answer with no card: leave "word" null.`,
          `- When the learner names 2 or more words they want to keep (a list, often spoken: "add apple, bread and cheese"), leave "word" null and set "words": a list with one entry per word they named, in their order, at most ${MAX_WORDS}, each with the same four fields as a word card. Then write 1 short line. When they named the words themselves, never add words they did not name.`,
          `- When the learner asks for several words or phrases at once ("four phrases to say I feel sick", "3 idioms about money", "some ways to say thank you"), give them in this same answer: leave "word" null and set "words" with one entry per phrase, exactly as many as they asked for (3 when they gave no number, at most ${MAX_WORDS}), each a different natural way a native speaker says it, each with the four card fields. Then write 1 short line. Never ask first if they want them, and never put several phrases in one line (no "a / b / c").`,
          `- Never use "words" for one word.`,
        ]
      : [
          `- One card per answer, for the most useful word. Every other language question (grammar, the difference between two words, culture) gets a short answer with no card: leave "word" null.`,
          `- When the learner asks for several words or phrases at once, give the best one as the card in this same answer, and the option that means "Another way to say it". Never ask first if they want it, and never put several phrases in one line.`,
        ]),
    `- When the learner asks for an example of a word that is already in this chat, give no word card ("word" null): write one new example sentence with it, as its own line.`,
    `- The four card fields have no emoji. Only "example" has bold marks.`,
    `- After a word card you may give the one option that means "Another way to say it" in ${L}. When the learner says or taps that, answer with a new card: a different ${L} word or phrase with the same meaning as the last card (never the same word again). If there is no other common way, say so in one line with no card.`,
    `- In the chat so far, "[word card: …]" (or "[word cards: …]") after one of your lines is what you gave then. Never write that mark yourself.`,
    `- Now and then, not often, remind the learner in one short line that they can ask you how to say something.`,
  ];
}
export const WORD_SHAPE = `"word": {"word": string, "translation": string, "example": string, "exampleTranslation": string} | null`;
export const WORDS_SHAPE = `"words": [{"word": string, "translation": string, "example": string, "exampleTranslation": string}] | null`;

// The stand-in AI: a card when the text asks how to say something or what a word means. Always the same word,
// except a question about "the bill", which gets a long phrase (the review card's long-phrase layout needs one to show).
const asksForPhrase = /\bbill\b/i;
const asksForWord = /how do i say|c[oó]mo se dice|what does .+ mean|qu[eé] significa|otra forma/i;
// Several words: "add: manzana, pan, queso" (a list after a colon). Each gets a plain card.
const asksForWords = /^[^:]{0,40}:\s*(.+,.+)$/;
export function fixtureWordsAnswer(text: string) {
  const list = asksForWords.exec(text.trim())?.[1];
  if (!list) return null;
  const named = list.split(/,|\s+(?:and|y)\s+/).map((w) => w.trim().replace(/[.!?]+$/, '')).filter(Boolean);
  if (named.length < 2) return null;
  return {
    lines: [{ text: '¡Buenas **palabras**! 📝', translation: 'Good words!' }],
    words: named.map((w) => ({ word: w, translation: `${w} (meaning)`, example: `Me gusta **${w}**.`, exampleTranslation: `I like ${w}.` })),
  };
}
// Build 18 (item 125): how many words or phrases a request asks for ("four phrases…", "۳ تا جمله…"). null = it is not
// such a request. Only for the stand-in: the real model reads the request itself, in any language.
const NUMBERS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, some: 3, several: 3, 'a few': 3, دو: 2, سه: 3, چهار: 4, پنج: 5, شش: 6, هفت: 7, هشت: 8, نه: 9, ده: 10, چند: 3 };
const digits = (t: string) => t.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
const SEVERAL = new RegExp(`(?:^|\\s)(\\d+|${Object.keys(NUMBERS).join('|')})\\s+(?:تا\\s+)?(?:(?:useful|common|natural|short|good)\\s+)?(?:phrases|expressions|idioms|sentences|sayings|ways|عبارت|جمله|اصطلاح)`, 'i');
export function severalAsked(text: string): number | null {
  const found = SEVERAL.exec(digits(text))?.[1]?.toLowerCase();
  if (!found) return null;
  const n = NUMBERS[found] ?? Number(found);
  return n >= 2 ? Math.min(n, MAX_WORDS) : null;
}
const PHRASES = ['no me siento bien', 'estoy fatal', 'me encuentro mal', 'no estoy para nada bien', 'estoy hecho polvo', 'tengo mal cuerpo', 'no ando muy bien', 'me siento débil', 'estoy un poco pachucho', 'no me encuentro nada bien'];
export function fixtureSeveralAnswer(text: string) {
  const n = severalAsked(text);
  if (!n) return null;
  return {
    lines: [{ text: `¡Claro! Aquí tienes **${n} frases** 🙂`, translation: `Sure! Here are ${n} phrases.` }],
    words: PHRASES.slice(0, n).map((p) => ({ word: p, translation: 'I do not feel well', example: `Hoy **${p}**.`, exampleTranslation: 'Today I do not feel well.' })),
  };
}
export function fixtureWordAnswer(text: string) {
  if (!asksForWord.test(text)) return null;
  if (asksForPhrase.test(text))
    return {
      lines: [{ text: 'Se dice **¿Me puede traer la cuenta, por favor?** 🧾', translation: 'You say “¿Me puede traer la cuenta, por favor?”' }],
      word: { word: '¿Me puede traer la cuenta, por favor?', translation: 'Can you bring me the bill, please?', example: 'Camarero, **¿me puede traer la cuenta, por favor?**', exampleTranslation: 'Waiter, can you bring me the bill, please?' },
      options: ['Otra forma de decirlo'],
    };
  return {
    lines: [{ text: 'Se dice **para llevar** 🥡', translation: 'You say “para llevar”' }],
    word: { word: 'para llevar', translation: 'to go (takeaway)', example: 'Un café **para llevar**, por favor.', exampleTranslation: 'A coffee to go, please.' },
    options: ['Otra forma de decirlo'],
  };
}
