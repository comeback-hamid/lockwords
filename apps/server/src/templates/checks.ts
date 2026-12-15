// What code can check in a template, with no AI. Level fit, usefulness and mistakes are the judges' work (agent.ts).
import { DECKS, itemsPerDeck, SPARES, TemplateSchema, templateId, type Kind, type Level, type Template } from './shape.js';

// `deck` is the deck's index (0 = the first), or null for the whole template. `text` says "deck 3" for people.
export type Problem = { deck: number | null; rule: 'shape' | 'id' | 'decks' | 'items' | 'spares' | 'duplicate' | 'title' | 'kind' | 'phrases' | 'length' | 'mix' | 'words'; text: string };

// Two items are the same when only case, punctuation, spaces or a leading "to" / "a" / "an" / "the" differ.
export function normalize(text: string): string {
  const plain = text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
  const cut = plain.replace(/^(to|a|an|the) /, '');
  return cut || plain;
}

const words = (text: string) => text.trim().split(/\s+/).length;
const MAX_WORDS = 8; // an item is a word or a short phrase, never a sentence to read
const MAX_CHARS = 60; // a card's word is at most 60 characters (src/plan/template.ts)

// Kinds a level may not have (items and spares). docs/product.md rule 9: A0 gets no idioms.
// A0 also follows vocab-engine band 0: single words and tiny fixed phrases only.
const BANNED: Partial<Record<Level, Kind[]>> = { a0: ['idiom', 'phrasal_verb', 'collocation'], a1: ['idiom'] };
const A0_PHRASE_SHARE = 0.3;
// A ready plan's mix is 25 % easy, 50 % at level, 25 % stretch (the mix they were made with; live plans use 35 / 65 (at level /
// a bit above) since 2026-12-15, see prompts.ts). A deck may lean a little, not more.
const MIN_SHARE = { easy: 0.15, at_level: 0.35, stretch: 0.15 } as const;
const WORD_SHARE_FROM_B1 = 0.5; // vocab-engine bands 3 and 4: less than half single words
const HIGH: Level[] = ['b1', 'b2', 'c1', 'c2'];

export function checkTemplate(input: Template): Problem[] {
  const parsed = TemplateSchema.safeParse(input);
  if (!parsed.success) return [{ deck: null, rule: 'shape', text: `not the template shape: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` }];
  const t = parsed.data;
  const problems: Problem[] = [];
  const say = (deck: number | null, rule: Problem['rule'], text: string) => problems.push({ deck, rule, text: deck == null ? text : `deck ${deck + 1} "${t.decks[deck]!.title}": ${text}` });

  const code = t.id.split('-')[0]!;
  if (t.id !== templateId({ code, learning: t.learning, from: t.from, to: t.to, focus: t.focus })) say(null, 'id', `the id "${t.id}" does not match ${t.from} → ${t.to}, ${t.focus}`);
  if (t.decks.length < DECKS.min || t.decks.length > DECKS.max) say(null, 'decks', `${t.decks.length} decks, need ${DECKS.min} to ${DECKS.max}`);

  const size = itemsPerDeck(t.from);
  const banned = BANNED[t.from] ?? [];
  const seen = new Map<string, number>(); // normalized text → the first deck that has it
  const titles = new Map<string, number>();
  let all = 0;
  let single = 0;

  t.decks.forEach((deck, d) => {
    const title = normalize(deck.title);
    if (titles.has(title)) say(d, 'title', `the same title as deck ${titles.get(title)! + 1}`);
    else titles.set(title, d);

    if (deck.items.length < size.min || deck.items.length > size.max) say(d, 'items', `${deck.items.length} items, need ${size.min} to ${size.max}`);
    if (deck.spares.length !== SPARES) say(d, 'spares', `${deck.spares.length} spares, need ${SPARES}`);

    for (const it of [...deck.items, ...deck.spares]) {
      const key = normalize(it.text);
      const first = seen.get(key);
      if (first !== undefined) say(d, 'duplicate', `duplicate: "${it.text}" is already in deck ${first + 1} (this is deck ${d + 1})`);
      else seen.set(key, d);

      const n = words(it.text);
      if (banned.includes(it.kind)) say(d, 'kind', `"${it.text}" is a ${it.kind}: not allowed from ${t.from.toUpperCase()}`);
      else if (it.kind === 'word' && n > 2) say(d, 'kind', `"${it.text}" is called a word but has ${n} words`);
      else if (it.kind !== 'word' && it.kind !== 'phrase' && n < 2) say(d, 'kind', `"${it.text}" is called a ${it.kind} but is one word`);
      if (n > MAX_WORDS) say(d, 'length', `"${it.text}" has ${n} words, ${MAX_WORDS} at most`);
      else if (it.text.length > MAX_CHARS) say(d, 'length', `"${it.text}" has ${it.text.length} characters, ${MAX_CHARS} at most`);
    }

    const count = deck.items.length;
    all += count;
    single += deck.items.filter((i) => i.kind === 'word').length;
    if (t.from === 'a0') {
      const phrases = deck.items.filter((i) => i.kind === 'phrase').length;
      if (count > 0 && phrases / count > A0_PHRASE_SHARE) say(d, 'phrases', `${phrases} of ${count} items are phrases, ${A0_PHRASE_SHARE * 100} % at most at A0`);
    } else if (count > 0) {
      for (const band of ['easy', 'at_level', 'stretch'] as const) {
        const share = deck.items.filter((i) => i.band === band).length / count;
        if (share < MIN_SHARE[band]) say(d, 'mix', `only ${Math.round(share * 100)} % ${band} items, need ${MIN_SHARE[band] * 100} % or more`);
      }
    }
  });

  if (HIGH.includes(t.from) && all > 0 && single / all > WORD_SHARE_FROM_B1) say(null, 'words', `${Math.round((single / all) * 100)} % of the items are single words, ${WORD_SHARE_FROM_B1 * 100} % at most from B1 up`);
  return problems;
}
