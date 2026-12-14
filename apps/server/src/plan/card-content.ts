import { z } from 'zod';

import { bandForProfile, bandText } from '../decks/band.js';
import { DECK_SYSTEM_PROMPT, goodMeaning, promptLanguage, wantsMeaning } from '../llm/make-deck.js';
import { learnerLines } from '../llm/tailor-plan.js';
import { FIXTURE_INFO, INFO_FIELDS, INFO_SCHEMA, readInfo, type WordInfo } from '../llm/word-info.js';
import type { Learner } from './learner.js';
import { scriptRule } from './content-rules.js';
import { askJson, list, obj, str, STRONG_MODEL, type Fetch } from './model.js';
import { journey, levelCode } from './template.js';

// The ONE place that makes a card's content for a word of the plan: translation, example, its translation, a meaning
// for the top band and what to draw. Today each learner gets their own copy; a shared copy per word (after launch)
// only has to put a lookup in front of `content` (docs/v2/README.md, "Per-learner content").
export type PlanWord = { text: string; kind?: string | null };
export type CardContent = { translation: string; example: string; exampleTranslation: string; meaning?: string; pictureHint?: string; info?: WordInfo }; // info: the word info line's codes (src/llm/word-info.ts); none = the card shows no line
export type RawContent = { word?: string | null; translation?: string | null; example?: string | null; example_translation?: string | null; exampleTranslation?: string | null; meaning?: string | null; picture?: string | null; pos?: unknown; register?: unknown; level?: unknown; note?: unknown };
export type CardContentMaker = { content(learner: Learner, deck: { title: string; situation: string | null }, words: PlanWord[]): Promise<RawContent[]> };

const key = (s: string) => s.trim().toLocaleLowerCase();
const plain = (s: string | null | undefined) => (s ?? '').replace(/\*/g, '').trim();

// Never trust the model's shape: every word of the deck must come back with a translation and an example.
// Cards are matched by their word (by their place when the model changed the spelling). Anything missing = a failed try.
export function checkContent(words: PlanWord[], raw: RawContent[], withMeaning: boolean): CardContent[] {
  const byWord = new Map(raw.filter((r) => r?.word).map((r) => [key(r.word!), r]));
  return words.map((w, i) => {
    const r = byWord.get(key(w.text)) ?? (raw.length === words.length ? raw[i] : undefined);
    const translation = plain(r?.translation).slice(0, 120), example = plain(r?.example).slice(0, 240);
    if (!translation || !example) throw new Error(`no card for "${w.text}"`);
    const meaning = withMeaning ? goodMeaning(r?.meaning, w.text) : null;
    const pictureHint = plain(r?.picture).slice(0, 160);
    const info = readInfo(r, w.text); // extra: a card with no good info is still a card
    return { translation, example, exampleTranslation: plain(r?.example_translation ?? r?.exampleTranslation).slice(0, 240) || translation, ...(meaning ? { meaning } : {}), ...(pictureHint ? { pictureHint } : {}), ...(info ? { info } : {}) };
  });
}

export const meaningFor = (l: Learner) => wantsMeaning(l);

export function contentPrompt(l: Learner, deck: { title: string; situation: string | null }, words: PlanWord[]): string {
  const language = promptLanguage(l.learningLanguage), native = promptLanguage(l.nativeLanguage);
  const { from, to } = journey(levelCode(l));
  return `The learner:
${learnerLines(l, from, to)}
Their level in short: ${bandText(bandForProfile(l.level, l.knownWords)).split('.')[0]}.

These ${words.length} items are one deck of their plan: "${deck.title}"${deck.situation ? ` (${deck.situation})` : ''}. The items are fixed: do not change, drop or add any.
${words.map((w, i) => `${i + 1}. ${w.text}`).join('\n')}

Write one flashcard for each item, in the same order:
- word: the item exactly as given.
- translation: the item in ${native}, 1 to 4 words, the meaning it has in this deck's situation.
- example: one short sentence in ${language} (at most 12 words), a bit below the learner's level: every other word in it is easier than the item. About the learner ("I", "my") and their life, job or goal where it fits. Wrap the form of the item used in the sentence in single asterisks, like *deadline*.
- example_translation: that sentence in ${native}, without asterisks.${meaningFor(l) ? `\n- meaning: a short definition of the item in ${language} (not a translation), in simple words, at most 14 words, without using the item itself.` : ''}
- picture: what to draw for this item, in English, at most 12 words: one simple, concrete object, place, animal or symbol that shows the meaning. A person only when the word is about people (two people talking, a job, a feeling on a face). No background, no text or letters in the picture.
${INFO_FIELDS}
${scriptRule(l.learningLanguage) ? `${scriptRule(l.learningLanguage)}\n` : ''}Before you answer, check every card: does the example use exactly this item (not a synonym)? Is the translation right for this situation? Is the sentence natural? Fix anything wrong.`;
}

const SPLIT_OVER = 15;
const CONTENT_SCHEMA = (withMeaning: boolean) => obj({ cards: list(obj({ word: str, translation: str, example: str, example_translation: str, picture: str, ...INFO_SCHEMA, ...(withMeaning ? { meaning: str } : {}) })) });
const Answer = z.object({ cards: z.array(z.record(z.string(), z.unknown())) });

export function claudeContentMaker(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string): CardContentMaker {
  return {
    async content(learner, deck, words) {
      const one = async (part: PlanWord[]) => {
        const raw = await askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: DECK_SYSTEM_PROMPT, prompt: contentPrompt(learner, deck, part), schema: CONTENT_SCHEMA(meaningFor(learner)), maxTokens: 16000, timeoutMs: 90_000 });
        return Answer.parse(raw).cards as RawContent[];
      };
      // A big deck is written in two halves at the same time: one answer of 25 cards took about 50 s (2026-12-07).
      if (words.length <= SPLIT_OVER) return one(words);
      const half = Math.ceil(words.length / 2);
      return (await Promise.all([one(words.slice(0, half)), one(words.slice(half))])).flat();
    },
  };
}

// The stand-in: the same plain card for any word, so tests and local runs need no model.
export const fixtureContentMaker: CardContentMaker = {
  content: async (learner, _deck, words) =>
    words.map((w) => ({
      word: w.text,
      translation: `≈ ${w.text}`,
      example: `I use *${w.text}* every day.`,
      example_translation: `≈ I use ${w.text} every day.`,
      picture: `a simple picture for ${w.text}`,
      ...FIXTURE_INFO,
      ...(meaningFor(learner) ? { meaning: 'Something people often say or use.' } : {}),
    })),
};
