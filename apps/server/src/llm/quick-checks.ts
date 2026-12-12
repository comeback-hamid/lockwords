import { z } from 'zod';

import type { Learner } from '../plan/learner.js';
import { askJson, list, obj, str, STRONG_MODEL, type Fetch } from '../plan/model.js';
import { scriptRule } from '../plan/content-rules.js';
import { levelCode, planCefr } from '../plan/template.js';
import { promptLanguage } from './make-deck.js';

// AI task: quick checks, two per prepared card (docs/v2/contract.md 5).
// - gap: a sentence with a blank and 2 options (the word and one wrong word). No picture, the word is not shown.
// - meaning: the word and 3 options. In the learner's language up to B1, in the learned language from B2.
// The model writes the gap sentence and the wrong options; the right option of "meaning" is the card's own translation
// (or meaning), so a check never disagrees with its card. The round and the answers are stream B2 (src/review/).
export type RawCheck = { word?: string | null; gap_sentence?: string | null; gap_answer?: string | null; gap_wrong?: string | null; meaning_wrong?: (string | null)[] | null };
export type NewCheck = { type: 'gap' | 'meaning'; prompt: string; options: string[]; answer: number; optionsIn: 'native' | 'target' };
// `short` (build 18, item 112): the meanings that are too long for an option, each said again in a few words.
export type QuickCheckMaker = { checks(learner: Learner, words: { word: string }[], optionsIn: 'native' | 'target'): Promise<RawCheck[]>; short?(learner: Learner, items: { word: string; meaning: string }[], language: 'native' | 'target'): Promise<(string | null)[]> };

export const GAP = '______';
// What the model sent, as text: anything that is not text is empty (code review I2: a wrong type used to throw).
const text = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
const MAX_OPTION = 120; // a longer option is left out, never cut
const same = (a: unknown, b: unknown) => text(a).toLocaleLowerCase() === text(b).toLocaleLowerCase();

// Build 18 (Hamid, 2026-12-09, item 112): every option of pick the meaning is 5 words at most (the prompts ask for 4).
// A script written with no spaces (Chinese, Japanese, Thai) is measured by its length. A longer option is never cut:
// a wrong one is left out, the right one takes a short form (below), and with none the check is left out.
export const MAX_WORDS = 5;
const MAX_SHORT = 60, MAX_NO_SPACES = 16;
const NO_SPACES = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/;
export function fits(option: string): boolean {
  const o = option.trim();
  if (!o) return false;
  if (NO_SPACES.test(o)) return o.length <= MAX_NO_SPACES;
  return o.length <= MAX_SHORT && o.split(/\s+/).length <= MAX_WORDS;
}
// A translation that lists several words ("rendirse, dejar de intentar, abandonar algo") keeps its first ones. Only
// for a list: every part is short by itself. A sentence is never cut at a comma.
function firstOfList(translation: string): string | null {
  const parts = translation.split(/\s*[,;،؛、，；]\s*/).filter(Boolean);
  if (parts.length < 2 || !parts.every(fits)) return null;
  const mark = translation.match(/\s*[,;،؛、，；]\s*/)![0];
  let out = parts[0]!;
  for (const part of parts.slice(1)) {
    if (!fits(out + mark + part)) break;
    out += mark + part;
  }
  return out;
}

// The right option goes to a random place; `answer` says where.
function shuffled(right: string, wrong: string[], rng: () => number): { options: string[]; answer: number } {
  const answer = Math.min(wrong.length, Math.floor(rng() * (wrong.length + 1)));
  return { options: [...wrong.slice(0, answer), right, ...wrong.slice(answer)], answer };
}

// The checks of one card, 0 to 2. A check that cannot be built whole is left out, never guessed.
// The options of a check must all look alike, or the odd one gives the answer away. The right option of "meaning" is
// the card's own meaning (a sentence: capital letter, final period) and the wrong ones are the model's short phrases
// (walkthrough 2026-12-08: the one with a capital and a period was always right). The wrong options take the right
// one's capital letter and final period. Never lowercased: German nouns start with a capital.
const hasCase = (ch: string) => ch.toLowerCase() !== ch.toUpperCase();
const loneEnd = /(?<!\.)\.$/;
// The same for a leading article (walkthrough 2026-12-08: "pasta" was right against "the rice" and "the bread"). A
// wrong option loses its article when the right one has none; against an English "the ..." it gets "the" too. Other
// languages are only stripped: their article depends on the noun's gender.
const ARTICLE = /^(?:(?:the|an?|el|la|los|las|unos?|unas?|le|les|une|des|der|die|das|dem|den|eine[mnrs]?|ein|il|lo|gli|uno|os|as|um|uma)\s+|l['’])(?=\S)/i;
const THE = /^the\s+(?=\S)/i;
function sameArticle(right: string, option: string): string {
  if (!ARTICLE.test(right)) return option.replace(ARTICLE, '');
  if (THE.test(right) && !THE.test(option)) return `${right.match(THE)![0].trimEnd()} ${option.replace(ARTICLE, '')}`;
  return option;
}

export function sameLook(options: string[], answer: number): string[] {
  const right = options[answer];
  if (right === undefined) return options;
  const capital = hasCase(right[0] ?? '') && right[0] === right[0]!.toUpperCase();
  const period = loneEnd.test(right);
  return options.map((o, i) => {
    if (i === answer || !o) return o;
    let out = sameArticle(right, o);
    if (capital && hasCase(out[0]!)) out = out[0]!.toUpperCase() + out.slice(1);
    if (period && !/[.!?…。]$/.test(out)) out += '.';
    if (!period && loneEnd.test(out)) out = out.slice(0, -1);
    return out;
  });
}

// `others`: the right options of the deck's other cards, to fill a missing wrong option of "meaning".
// `card.short`: the short form of a right option that is too long (`shortRights`). Never trusted: it must fit too.
export function buildChecks(card: { word: string; translation: string; meaning?: string | null; short?: string | null }, raw: RawCheck | undefined, optionsIn: 'native' | 'target', others: string[], rng: () => number = Math.random): NewCheck[] {
  const out: NewCheck[] = [];
  const sentence = text(raw?.gap_sentence).replace(/_{2,}/g, GAP);
  const inGap = text(raw?.gap_answer) || card.word, wrong = text(raw?.gap_wrong);
  if (sentence.split(GAP).length === 2 && wrong && wrong.length <= MAX_OPTION && inGap.length <= MAX_OPTION && !same(wrong, inGap) && !same(wrong, card.word))
    out.push({ type: 'gap', prompt: sentence.slice(0, 240), ...shuffled(inGap, [wrong], rng), optionsIn: 'target' });

  // From B2 the options are meanings in the learned language. A card with no meaning keeps the learner's own language.
  const inTarget = optionsIn === 'target' && !!card.meaning;
  const own = inTarget ? card.meaning! : card.translation;
  const right = fits(own) ? own : ((inTarget ? null : firstOfList(own)) ?? (fits(text(card.short)) ? text(card.short) : ''));
  const wrongs: string[] = [];
  const fromModel = Array.isArray(raw?.meaning_wrong) ? raw.meaning_wrong : [];
  for (const w of [...(inTarget || optionsIn === 'native' ? fromModel : []), ...(inTarget ? [] : others)]) {
    const option = text(w);
    if (fits(option) && !same(option, right) && !wrongs.some((x) => same(x, option))) wrongs.push(option);
  }
  if (right && wrongs.length >= 2) {
    const { options, answer } = shuffled(right, wrongs.slice(0, 2), rng);
    out.push({ type: 'meaning', prompt: card.word, options: sameLook(options, answer), answer, optionsIn: inTarget ? 'target' : 'native' });
  }
  return out;
}

export const CHECKS_SYSTEM = 'You write short test questions for a vocabulary app. Every sentence is natural and correct. A wrong option is clearly wrong for a careful learner, but not silly.';

export function checksPrompt(l: Learner, words: { word: string }[], optionsIn: 'native' | 'target'): string {
  const language = promptLanguage(l.learningLanguage), native = promptLanguage(l.nativeLanguage);
  return `A learner who speaks ${native} learns these ${words.length} ${language} items (level ${planCefr(l)}):
${words.map((w, i) => `${i + 1}. ${w.word}`).join('\n')}

For each item, in the same order:
- word: the item exactly as given.
- gap_sentence: one short, natural sentence in ${language} (at most 14 words, a bit below their level: every other word is easier than the item and at or below level ${levelCode(l).toUpperCase()}${levelCode(l) <= 'a2' ? ', only very common everyday words' : ''}) where the item is replaced by ${GAP} (six underscores, exactly once). The sentence must make the item the only good answer.
- gap_answer: the form of the item that fits the gap (for a verb the right tense; else the item itself).
- gap_wrong: one wrong option in ${language}, the same kind of word and the same form, that does NOT fit this sentence. Not a synonym of the item.
- meaning_wrong: exactly 2 wrong meanings for a "pick the meaning" question, written as ${optionsIn === 'target' ? `short meanings in ${language} (simple definitions like a dictionary gives, at most 4 words each, no final period, not translations)` : `short translations in ${native} (1 to 4 words), like a dictionary gives`}. Never longer than 4 words: a longer one is thrown away. They are meanings of other words: near enough to make the learner think, never a second correct meaning of the item.${scriptRule(l.learningLanguage) ? `\n${scriptRule(l.learningLanguage)}` : ''}`;
}

// Build 18 (item 112): the right option of pick the meaning is the card's own meaning, and that can be a whole sentence
// ("One trusted place where everyone gets the correct, current information."). The model says it again in a few words.
// It sees the card's meaning, so the short form is the same sense: shorter, never another meaning.
export function shortPrompt(l: Learner, items: { word: string; meaning: string }[], language: 'native' | 'target'): string {
  const written = promptLanguage(language === 'target' ? l.learningLanguage : l.nativeLanguage);
  return `A learner of ${promptLanguage(l.learningLanguage)} (level ${levelCode(l).toUpperCase()}) gets a "pick the meaning" question for each of these ${items.length} items. An option must be very short, and these meanings are too long:
${items.map((x, i) => `${i + 1}. item: ${x.word} | meaning: ${x.meaning}`).join('\n')}

For each item, in the same order, give "short": the same meaning in at most 4 words, in ${written}, like a short dictionary gloss ("One trusted place where everyone gets the correct, current information." becomes "one trusted place for facts").
- Keep the sense of the meaning given: leave detail out, never change the meaning and never add to it.
- Simple, common words. No final period. Never use the item itself or a word of its family.${language === 'target' && scriptRule(l.learningLanguage) ? `\n${scriptRule(l.learningLanguage)}` : ''}`;
}
const SHORT_SCHEMA = obj({ short: list(str) });
const ShortAnswer = z.object({ short: z.array(z.unknown()) });

// The short forms of the right options that are too long, one place per card (undefined = the card's own fits, or
// none could be made). The model is asked once, and once more for the ones still too long. Never throws: a check with
// no short right option is left out by `buildChecks`.
export async function shortRights(maker: QuickCheckMaker, learner: Learner, cards: { word: string; translation: string; meaning?: string | null }[], optionsIn: 'native' | 'target'): Promise<(string | undefined)[]> {
  const out: (string | undefined)[] = cards.map(() => undefined);
  if (!maker.short) return out;
  // In the learner's own language the right option is the card's translation: a word or a list of words, handled by rule.
  let todo = optionsIn === 'target' ? cards.flatMap((c, at) => (c.meaning && !fits(c.meaning) ? [{ at, word: c.word, meaning: c.meaning }] : [])) : [];
  for (let round = 0; round < 2 && todo.length > 0; round++) {
    let made: (string | null)[];
    try {
      made = await maker.short(learner, todo.map(({ word, meaning }) => ({ word, meaning })), optionsIn);
    } catch (error) {
      console.warn(`short meanings failed: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    if (made.length !== todo.length) continue; // which is which is not known
    todo = todo.filter((t, i) => {
      const short = text(made[i]);
      if (!fits(short) || same(short, t.word)) return true;
      out[t.at] = short;
      return false;
    });
  }
  return out;
}

const CHECKS_SCHEMA = obj({ checks: list(obj({ word: str, gap_sentence: str, gap_answer: str, gap_wrong: str, meaning_wrong: list(str) })) });
const Answer = z.object({ checks: z.array(z.record(z.string(), z.unknown())) });

export function claudeQuickCheckMaker(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string): QuickCheckMaker {
  return {
    async checks(learner, words, optionsIn) {
      const raw = await askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: CHECKS_SYSTEM, prompt: checksPrompt(learner, words, optionsIn), schema: CHECKS_SCHEMA, maxTokens: 12000, timeoutMs: 90_000 });
      return Answer.parse(raw).checks as RawCheck[];
    },
    async short(learner, items, language) {
      const raw = await askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: CHECKS_SYSTEM, prompt: shortPrompt(learner, items, language), schema: SHORT_SCHEMA, maxTokens: 3000, timeoutMs: 45_000, effort: 'low' });
      return ShortAnswer.parse(raw).short.map((x) => (typeof x === 'string' ? x : null));
    },
  };
}

// The stand-in for tests and local runs with no key.
export const fixtureQuickCheckMaker: QuickCheckMaker = {
  checks: async (_learner, words) => words.map((w) => ({ word: w.word, gap_sentence: `I often say ${GAP} at work.`, gap_answer: w.word, gap_wrong: `not ${w.word}`, meaning_wrong: [`≈ not ${w.word}`, '≈ something else'] })),
  // The stand-in's short form: the first words of the meaning (a real model says the same meaning in fewer words).
  short: async (_learner, items) => items.map((x) => x.meaning.replace(/[.,;:]+$/, '').split(/\s+/).slice(0, MAX_WORDS - 1).join(' ').replace(/[.,;:]+$/, '')),
};

// Which raw check belongs to which word: by the word, or by the place when the count is right.
export function checkFor(raw: RawCheck[], words: { word: string }[], at: number): RawCheck | undefined {
  return raw.find((r) => text(r?.word) && same(r.word, words[at]!.word)) ?? (raw.length === words.length ? raw[at] : undefined);
}
