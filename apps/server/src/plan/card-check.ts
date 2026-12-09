import { promptLanguage } from '../llm/make-deck.js';
import type { CardContent } from './card-content.js';
import type { Learner } from './learner.js';
import { askJson, JUDGE_MODEL, list, obj, str, type Fetch } from './model.js';
import { levelCode } from './template.js';

// The card check (Hamid, 2026-12-08, after docs/v2/template-vs-live-2026-12-08.md): before a deck is saved, a second
// model from another company than the writer (Claude Fable; the writer is gpt-6.2-astra) reads every card and fixes
// the ones with a real mistake: a wrong or unnatural translation, an example that does not use the item or is not
// natural, a wrong example translation or meaning. It changes nothing for style. A check that fails or is slow never
// stops the deck: the cards stay as the writer made them (src/plan/prepare.ts).
export type CheckedCard = { word: string; translation: string; example: string; exampleTranslation: string; meaning?: string };
export type CardFix = { word: string; translation?: string; example?: string; exampleTranslation?: string; meaning?: string };
export type CardChecker = { check(learner: Learner, deck: { title: string; situation: string | null }, cards: CheckedCard[]): Promise<CardFix[]> };

const key = (s: string) => s.trim().toLocaleLowerCase();
const plain = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/\*/g, '').trim().slice(0, max) : '');

// Applies the fixes to the cards, in the deck's order. A fix only changes the fields it gives, only for a word of the
// deck, and never to empty text.
export function applyCardFixes<C extends Omit<CardContent, 'pictureHint'>>(words: string[], cards: C[], fixes: CardFix[]): C[] {
  const byWord = new Map(fixes.map((f) => [key(f.word), f]));
  return cards.map((card, at) => {
    const fix = byWord.get(key(words[at] ?? ''));
    if (!fix) return card;
    const out = { ...card };
    const translation = plain(fix.translation, 120), example = plain(fix.example, 240), exampleTranslation = plain(fix.exampleTranslation, 240), meaning = plain(fix.meaning, 200);
    if (translation) out.translation = translation;
    if (example) out.example = example;
    if (exampleTranslation) out.exampleTranslation = exampleTranslation;
    if (meaning && 'meaning' in card) out.meaning = meaning;
    return out;
  });
}

export const CARD_CHECK_SYSTEM = 'You are a strict, careful language teacher who checks flashcards of a vocabulary app before learners see them. You fix real mistakes only and never rewrite a card that is fine.';

export function cardCheckPrompt(l: Learner, deck: { title: string; situation: string | null }, cards: CheckedCard[]): string {
  const language = promptLanguage(l.learningLanguage), native = promptLanguage(l.nativeLanguage);
  const lines = cards.map((c, i) => `${i + 1}. ${c.word} | translation: ${c.translation} | example: ${c.example} | example translation: ${c.exampleTranslation}${c.meaning ? ` | meaning: ${c.meaning}` : ''}`).join('\n');
  return `A learner of ${language} (level ${levelCode(l).toUpperCase()}, own language ${native}) will study this deck: "${deck.title}"${deck.situation ? ` (${deck.situation})` : ''}.
Each card: the item in ${language}, its translation in ${native}, an example in ${language}, the example's translation in ${native}${cards.some((c) => c.meaning) ? `, and a short meaning in ${language}` : ''}.
${lines}

List only the cards with a real mistake:
- the translation is wrong, or not what a native speaker of ${native} would say for this meaning in this deck's situation;
- the example does not use the item (a changed form is fine), is not natural ${language}, or is wrong;
- the example translation does not say the same as the example, or is not natural ${native};
- the meaning is wrong.
For each, give "word" (the item exactly as above), "problem" (a few words) and only the fields that must change, corrected: "translation", "example" (at most 12 words, wrap the item in *asterisks*), "example_translation"${cards.some((c) => c.meaning) ? ', "meaning"' : ''}. Leave a field out (or empty) when it is right. A card that is fine is not listed. An empty list is a good answer.`;
}

const FIX_SCHEMA = obj({ fixes: list(obj({ word: str, problem: str, translation: str, example: str, example_translation: str, meaning: str })) });

export function claudeCardChecker(apiKey: string, fetchFn: Fetch = fetch, timeoutMs = 45_000): CardChecker {
  return {
    async check(learner, deck, cards) {
      const raw = (await askJson({ apiKey, fetchFn, model: JUDGE_MODEL, system: CARD_CHECK_SYSTEM, prompt: cardCheckPrompt(learner, deck, cards), schema: FIX_SCHEMA, maxTokens: 6000, timeoutMs })) as { fixes?: unknown };
      if (!Array.isArray(raw.fixes)) throw new Error('card check answer has no list');
      return raw.fixes.flatMap((x): CardFix[] => {
        const f = x as Record<string, unknown>;
        if (typeof f.word !== 'string' || !f.word.trim()) return [];
        const fix: CardFix = { word: f.word };
        for (const [from, to] of [['translation', 'translation'], ['example', 'example'], ['example_translation', 'exampleTranslation'], ['meaning', 'meaning']] as const)
          if (typeof f[from] === 'string' && (f[from] as string).trim()) fix[to] = f[from] as string;
        return [fix];
      });
    },
  };
}

// Tests and local runs with no key: every card is fine.
export const fixtureCardChecker: CardChecker = { check: async () => [] };
