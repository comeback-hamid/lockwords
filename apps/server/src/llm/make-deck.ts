import { isTraditionalChinese } from '../onboarding/languages.js';
import { z } from 'zod';

import { bandForProfile, bandText, measuredSize } from '../decks/band.js';
import { CONTENT_RULES, difficultyPlain, mixText, scriptRule } from '../plan/content-rules.js';
import type { LevelCode } from '../plan/template.js';
import type { Profile } from '../onboarding/profile.js';

// AI task: make a first deck. One interface; the fixture and the real model both implement it.
// The words fit the learner's band, goal and interests (docs/vocab-engine.md Part 2).
export type DeckInput = {
  topic: string;
  learningLanguage: string;
  nativeLanguage: string;
  cefr: string;
  level: Profile['level'];
  knownWords: number | null;
  goal: Profile['goal'];
  goalOther: string | null;
  interests: string[];
  wordCount?: number; // how many cards to make: the deck's own size (10 to 30). None = 10, the first deck.
};

const MEANING_MAX = 140;
// title and reason are in the language being learned; titleTranslation is the title in the learner's own language (none from older answers).
export const ProposalSchema = z.object({ title: z.string().min(1).max(120), titleTranslation: z.string().min(1).max(240).nullish(), reason: z.string().min(1).max(60) });
export const CardSchema = z.object({
  word: z.string().min(1).max(60),
  translation: z.string().min(1).max(120),
  example: z.string().min(1).max(240),
  exampleTranslation: z.string().min(1).max(240),
  // A short definition in the language being learned. Only for the top band (B2–C1); the card back shows it in place of the translation.
  meaning: z.string().min(1).max(MEANING_MAX).optional(),
  // What to draw for this word, in English (for the deck's picture sheet). Never shown to the learner.
  pictureHint: z.string().min(1).max(160).optional(),
});
export const DECK_SIZE = 10; // the first deck (onboarding). A deck from the New words chat has its own size.
export const CardsSchema = z.object({ cards: z.array(CardSchema).length(DECK_SIZE) });

export type NewCard = z.infer<typeof CardSchema>;
// What a model may send back before the checks: any field can be missing or empty.
export type RawCard = Partial<Record<keyof NewCard, string | null>>;
export type DeckMaker = {
  propose(input: DeckInput): Promise<z.infer<typeof ProposalSchema>>;
  cards(input: DeckInput): Promise<RawCard[]>;
};

// vocab-engine 2.3 "Checks after the answer": drop items with no word, translation or example; drop duplicates
// (ignoring case); remove the *asterisks* around the word. Fewer than the deck's size left = a failed try. More = the first ones.
// A meaning is kept only when it is there, short enough, and does not just repeat the word. Otherwise the card shows its translation.
export function goodMeaning(raw: string | null | undefined, word: string): string | null {
  const meaning = raw?.replace(/\*/g, '').trim();
  if (!meaning || meaning.length > MEANING_MAX) return null;
  // The word without a short first word (an article): "la propina" → "propina", "el menú del día" → "menú del día".
  const parts = word.toLocaleLowerCase().split(/\s+/);
  const bare = (parts.length > 1 && parts[0]!.length <= 3 ? parts.slice(1) : parts).join(' ');
  return bare.length >= 3 && meaning.toLocaleLowerCase().includes(bare) ? null : meaning;
}

export function checkCards(raw: RawCard[], size = DECK_SIZE): NewCard[] {
  const seen = new Set<string>();
  const out: NewCard[] = [];
  for (const r of raw) {
    const word = r.word?.trim(), translation = r.translation?.trim(), example = r.example?.replace(/\*/g, '').trim();
    if (!word || !translation || !example) continue;
    const key = word.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const meaning = goodMeaning(r.meaning, word);
    const pictureHint = r.pictureHint?.replace(/\*/g, '').trim().slice(0, 160);
    out.push({ word, translation, example, exampleTranslation: (r.exampleTranslation ?? '').replace(/\*/g, '').trim() || translation, ...(meaning ? { meaning } : {}), ...(pictureHint ? { pictureHint } : {}) });
  }
  if (out.length < size) throw new Error(`only ${out.length} good cards`);
  return z.array(CardSchema).length(size).parse(out.slice(0, size));
}

export const DECK_SYSTEM_PROMPT =
  'You make small personal vocabulary decks for a language-learning app. You are careful: every word is real, common in that language and correctly spelled, and every translation is correct. You write short, simple, natural sentences.';

// What the model gets: the text above and the rule for a deck the learner asks for in their own words (2026-12-15).
export const CLEAN_DECK =
  'The app is for everyone, also teenagers: no word, sentence or title that is sexual, hateful, insulting, or about using drugs, making weapons or hurting people, also when the learner asks for it. Then make the nearest clean everyday deck instead.';
export const DECK_SYSTEM = `${DECK_SYSTEM_PROMPT} ${CLEAN_DECK}`;

const LEVEL_NAME: Record<Profile['level'], string> = { brand_new: 'Starting from zero', beginner: 'Beginner', some_basics: 'Some basics', intermediate: 'Intermediate', advanced: 'Advanced' };
const GOAL_NAME: Record<Profile['goal'], string> = { travel: 'travel', work: 'work', move_abroad: 'moving abroad', family_friends: 'family and friends', brain: 'keeping the brain sharp', school: 'education (school or university)', exam: 'passing an exam', just_learn: 'learning a new language for its own sake', other: 'other' };

// A profile may hold a code ("es") or a name ("Spanish"): the prompt wants a name in English.
export function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

// The name of a learner's language in a prompt: the one place every prompt builder asks. The same as `languageName`,
// but Traditional Chinese is named in full, so the model never falls back to plain "Chinese" (mostly Simplified).
// A profile holds "Traditional Chinese" for it (the typed-language rule; `isTraditionalChinese` in
// src/onboarding/languages.ts knows its other spellings). A name that is already the full one stays as it is.
export const TRADITIONAL_CHINESE_IN_PROMPTS = 'Traditional Chinese (zh-Hant, as used in Taiwan/Hong Kong)';
const isTraditional = (saved: string) => saved === TRADITIONAL_CHINESE_IN_PROMPTS || isTraditionalChinese(saved);
export const promptLanguage = (saved: string): string => (isTraditional(saved) ? TRADITIONAL_CHINESE_IN_PROMPTS : languageName(saved));
// For a prompt that is given a name already ("Spanish", or what the learner typed): the name as it is, Traditional Chinese in full.
export const inFull = (name: string): string => (isTraditional(name) ? TRADITIONAL_CHINESE_IN_PROMPTS : name);

// Higher levels get the meaning in the language they learn (docs/product.md 2, Figma O12c): the top deck band, B2–C1.
const MEANING_BAND = 4;
export const wantsMeaning = (i: Pick<DeckInput, 'level' | 'knownWords'>) => bandForProfile(i.level, i.knownWords) >= MEANING_BAND;

// The deck bands as levels, for the mix table of the content recipe (docs/content-recipe.md, Hamid 2026-12-07).
const BAND_LEVEL: LevelCode[] = ['a0', 'a1', 'a2', 'b1', 'b2'];
// The level in a few words, the mix of kinds as counts, how hard the items are, and the measured size from B1 up.
// 2026-12-07: the old easy / at-level / stretch shares (25 / 50 / 25, with no meaning for "stretch") were taken out:
// they led to long, rare items for beginners, like "la cesta de la compra". 2026-12-14 (Hamid): the shares are back
// from A1 up (since 2026-12-15: 35 % at the level, 65 % a bit above), with "a bit above" defined per level and "never rare, long or expert" said with it
// (`difficultyPlain`, src/plan/content-rules.ts). A brand-new learner's deck (band 0) has none.
function levelLine(band: number, est: number | null, size: number): string {
  const name = `${bandText(band).split('.')[0]}.`;
  const measured = band >= 3 && est != null ? ` ${measuredSize(est)}` : '';
  const level = BAND_LEVEL[band] ?? 'a2';
  const hard = difficultyPlain(level, size);
  return `${name} ${mixText(level, size)}${hard ? ` ${hard}` : ''}${measured}`;
}

// The user prompt from vocab-engine 2.3, with only the fields our cards store today.
export function deckPrompt(i: DeckInput): string {
  const language = promptLanguage(i.learningLanguage), native = promptLanguage(i.nativeLanguage);
  const band = bandForProfile(i.level, i.knownWords);
  const size = i.wordCount ?? DECK_SIZE;
  const test = i.knownWords != null ? `; a short word test says they recognise about ${i.knownWords.toLocaleString('en-US')} of the 5,000 most common words` : '';
  const goal = i.goal === 'other' && i.goalOther ? `${GOAL_NAME[i.goal]} (in their words: "${i.goalOther}")` : GOAL_NAME[i.goal];
  return `Learner:
Learning: ${language}
Native language: ${native}
Level (self-rated): ${LEVEL_NAME[i.level]}${test}
Main goal: ${goal}
Interests: ${i.interests.length ? i.interests.join(', ') : 'none given'}

Deck they asked for (their words): "${i.topic}"

The request above may be written in ${native} or any other language. The deck is still in ${language}: every word and every example is in ${language}, never in ${native}. Only "translation" and "example_translation" are in ${native}.
Make a deck of exactly ${size} different words or short phrases in ${language} that fit the request, the learner's level, their goal and their interests.
What to put in this deck for this learner's level: ${levelLine(band, i.knownWords, size)}
${CONTENT_RULES}${scriptRule(i.learningLanguage) ? `\n${scriptRule(i.learningLanguage)}` : ''}
For each item:
- word: in ${language}, standard spelling, usual script. Nouns with the article learners normally see where the language has one (e.g. Spanish "la propina", German "das Trinkgeld", French "le pourboire"); verbs in dictionary form.
- translation: the word in ${native}, 1 to 4 words.
- example: one short sentence in ${language} (at most 12 words) at the learner's level, personal to their goal and interests, about the learner ("I", "my"). Wrap the form of the word used in the sentence in single asterisks, like *propina*.
- example_translation: that sentence in ${native}, without asterisks.${wantsMeaning(i) ? `\n- meaning: a short definition of the word in ${language} (not a translation), in simple words, at most 14 words, without using the word itself.` : ''}
- picture: what to draw for this word, in English, at most 12 words: one simple, concrete object, place, animal or symbol that shows the meaning. A person only when the word is about people (two people talking, a job, a feeling on a face). No background, no text or letters in the picture.
Before you answer, check every item: Is the word real and correctly spelled? Does the example use exactly this word or phrase (not a synonym)? Is the translation right? Does it fit this learner's level and the mix above (not too easy, not too hard, useful in daily life)? Does it fit their goal and interests? Is the example natural and does it contain the word? Fix anything wrong.`;
}
