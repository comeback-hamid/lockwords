import { readFileSync } from 'node:fs';

import { askJson, FAST_MODEL, list, obj, str, type Fetch } from './model.js';
import { ITEM_KINDS, type LevelCode, type SkeletonDeck, type SkeletonItem } from './template.js';

// The level check (docs/v2/round-3.md part A): before a learner sees a deck, every word is checked against their level.
// 1. Frequency: an English single word that is among the most common words is too easy from B1 up (docs/vocab-engine.md).
// 2. A judge model, for phrases and for every deck a model wrote for this learner (tailored, own, changed decks).
// A word that is too easy is swapped for one of the deck's spare words, or for the judge's harder word.
// Template decks were checked once, when they were made (scripts/level-eval.ts). At making time they get step 1 only.

// Rank of English word forms, most common first: FrequencyWords (OpenSubtitles 2018), the same source as the word test.
let RANKS: Map<string, number> | null = null;
const ranks = () =>
  (RANKS ??= new Map(
    readFileSync(new URL('./data/en-ranks.txt', import.meta.url), 'utf8')
      .split('\n')
      .filter((l) => l && !l.startsWith('#'))
      .map((w, i) => [w, i + 1] as const),
  ));

// The word as a dictionary shows it, without "to" or an article: "to commend" → "commend", "the charger" → "charger".
const bare = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/^(to|the|a|an)\s+/, '')
    .replace(/[.!?,]+$/, '');

// How common an English single word is (1 = the most common). null = a phrase, or not among the 8,000 most common forms.
// The rank of the word's simplest form counts: "decisions" is as easy as "decision".
export function rankOf(text: string): number | null {
  const w = bare(text);
  if (!w || /\s/.test(w)) return null;
  const r = ranks();
  const forms = [w];
  if (w.endsWith('ies')) forms.push(`${w.slice(0, -3)}y`);
  if (w.endsWith('es')) forms.push(w.slice(0, -2));
  if (w.endsWith('s') && !w.endsWith('ss')) forms.push(w.slice(0, -1));
  if (w.endsWith('ed')) forms.push(w.slice(0, -2), w.slice(0, -1));
  if (w.endsWith('ing')) forms.push(w.slice(0, -3), `${w.slice(0, -3)}e`);
  if (w.endsWith('ly')) forms.push(w.slice(0, -2));
  const found = forms.map((f) => r.get(f)).filter((n): n is number => n != null);
  return found.length ? Math.min(...found) : null;
}

// A single word more common than this is too easy for a learner who starts at this level. 0 = no floor.
// B1: the band text says "nothing among the 1,500 most common", kept a little lower because subtitles over-rank talk
// words. B2 and up: the round-3 bar, "no word of an advanced plan in the 2,000 most common words".
export const LEVEL_FLOOR: Record<LevelCode, number> = { a0: 0, a1: 0, a2: 300, b1: 1200, b2: 2000, c1: 2000, c2: 3000 };

export const isEnglish = (language: string) => ['en', 'english'].includes(language.trim().toLowerCase());

// Too easy by frequency alone (English only).
export function tooCommon(text: string, from: LevelCode): boolean {
  const floor = LEVEL_FLOOR[from];
  if (!floor) return false;
  const rank = rankOf(text);
  return rank != null && rank <= floor;
}

// The judge: which items a learner at this level already knows, and a harder item for the same situation for each.
export type LevelVerdict = { text: string; replacement: { text: string; kind: string } | null };
export type LevelJudge = { judge(input: { language: string; from: LevelCode; knownWords: number | null; deck: SkeletonDeck }): Promise<LevelVerdict[]> };

const CEFR_WORDS: Record<LevelCode, string> = {
  a0: 'a complete beginner',
  a1: 'a beginner (A1)',
  a2: 'an elementary learner (A2)',
  b1: 'an intermediate learner (B1)',
  b2: 'an upper-intermediate learner (B2)',
  c1: 'an advanced learner (C1)',
  c2: 'a near-native learner (C2)',
};
export const JUDGE_SYSTEM = 'You check vocabulary decks of a language-learning app against the learner’s level. You are strict about words that are too easy and careful that every new item is real, common enough to be useful, and correctly spelled.';
export function judgePrompt({ language, from, knownWords, deck }: Parameters<LevelJudge['judge']>[0]): string {
  const items = deck.items.map((i) => `- ${i.text} (${i.kind})`).join('\n');
  return `The learner is ${CEFR_WORDS[from]} of ${language}${knownWords != null ? `; a word test says they know about ${knownWords.toLocaleString('en-US')} of the 5,000 most common words` : ''}.
The deck "${deck.title}"${deck.situation ? ` (${deck.situation})` : ''} has these items:
${items}

List only the items that are too easy for this learner: they surely know and use them already, so learning them is a waste of their time. A basic word is too easy even when the topic needs it, unless the item is a fixed phrase they would not know. A common word inside a less common phrase, collocation or idiom is fine. When the learner is a beginner, nothing is too easy.
For each item that is too easy, give a "replacement": one harder item in ${language} for the same situation, right for this level, not in the list above, as a dictionary shows it (at most 60 characters), with its "kind" (${ITEM_KINDS.join(', ')}).`;
}
const JUDGE_SCHEMA = obj({ tooEasy: list(obj({ text: str, replacement: obj({ text: str, kind: { type: 'string', enum: ITEM_KINDS } }) })) });

export function claudeLevelJudge(apiKey: string, fetchFn: Fetch = fetch, timeoutMs = 20_000): LevelJudge {
  return {
    async judge(input) {
      const raw = (await askJson({ apiKey, fetchFn, model: FAST_MODEL, system: JUDGE_SYSTEM, prompt: judgePrompt(input), schema: JUDGE_SCHEMA, maxTokens: 3000, timeoutMs })) as { tooEasy?: unknown };
      if (!Array.isArray(raw.tooEasy)) throw new Error('judge answer has no list');
      return raw.tooEasy.flatMap((x): LevelVerdict[] => {
        const v = x as { text?: unknown; replacement?: { text?: unknown; kind?: unknown } };
        if (typeof v.text !== 'string') return [];
        const r = v.replacement;
        const text = typeof r?.text === 'string' ? r.text.trim() : '';
        const kind = typeof r?.kind === 'string' && (ITEM_KINDS as readonly string[]).includes(r.kind) ? r.kind : 'word';
        return [{ text: v.text, replacement: text && text.length <= 60 ? { text, kind } : null }];
      });
    },
  };
}

// Tests and local runs with no key: nothing is too easy for the judge (the frequency step still runs).
export const fixtureLevelJudge: LevelJudge = { judge: async () => [] };

const key = (text: string) => text.trim().toLocaleLowerCase();

export type LevelOptions = {
  language: string;
  from: LevelCode;
  knownWords?: number | null;
  judge?: LevelJudge; // none = the frequency step only
  judged?: (deck: SkeletonDeck, at: number) => boolean; // which decks go to the judge (default: all)
  taken?: readonly string[]; // words the learner has elsewhere: a swap never brings one of them in
};
export type LevelReport = { swapped: { deck: string; from: string; to: string | null }[]; judgeFailed: number };

// Checks the decks and swaps the words that are too easy. A too-easy word takes the deck's first spare that fits the
// level, then the judge's harder word; with neither it leaves the deck. A judge that fails or is slow never fails the
// plan: that deck keeps the frequency step only. Never throws.
export async function checkLevel(decks: SkeletonDeck[], o: LevelOptions): Promise<{ decks: SkeletonDeck[]; report: LevelReport }> {
  const english = isEnglish(o.language);
  const report: LevelReport = { swapped: [], judgeFailed: 0 };
  const seen = new Set<string>([...(o.taken ?? []).map(key), ...decks.flatMap((d) => [...d.items.map((i) => key(i.text)), ...(d.spares ?? []).map((s) => key(s.text))])]);
  const fits = (text: string) => !(english && tooCommon(text, o.from));
  const beginner = o.from === 'a0' || o.from === 'a1';

  const verdicts = await Promise.all(
    decks.map(async (deck, at) => {
      if (!o.judge || beginner || !(o.judged?.(deck, at) ?? true)) return [];
      try {
        return await o.judge.judge({ language: o.language, from: o.from, knownWords: o.knownWords ?? null, deck });
      } catch {
        report.judgeFailed++;
        return [];
      }
    }),
  );

  const out = decks.map((deck, at) => {
    const judged = new Map(verdicts[at]!.map((v) => [key(v.text), v.replacement] as const));
    const spares = (deck.spares ?? []).filter((s) => fits(s.text) && !judged.has(key(s.text)));
    const items: SkeletonItem[] = [];
    for (const item of deck.items) {
      const easy = !fits(item.text) || judged.has(key(item.text));
      if (!easy) {
        items.push(item);
        continue;
      }
      const spare = spares.shift();
      const offered = judged.get(key(item.text));
      const fresh = offered && fits(offered.text) && !seen.has(key(offered.text)) ? offered : null;
      const next = spare ? { text: spare.text, kind: spare.kind } : fresh ? { text: fresh.text, kind: fresh.kind as SkeletonItem['kind'] } : null;
      if (next) {
        seen.add(key(next.text));
        items.push({ text: next.text, kind: next.kind, band: item.band });
      }
      report.swapped.push({ deck: deck.title, from: item.text, to: next?.text ?? null });
    }
    return { ...deck, items, spares };
  });
  return { decks: out, report };
}
