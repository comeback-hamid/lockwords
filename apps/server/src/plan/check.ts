import { looksLikeSentence } from './content-rules.js';
import { tooCommon, tooRare } from './level.js';
import { placeCore } from './syllabus.js';
import type { LevelCode, SkeletonDeck, SkeletonItem } from './template.js';

// The code check of a plan skeleton, after the model and before anything is saved: shape, duplicates, level rules.
// It repairs what it can (drops a repeated word, cuts a long deck) and throws on what it cannot.
export const SPARES = 5;
const MAX_ITEMS = 30;
// docs/v2/contract.md 2: a deck has 20 to 30 items, 10 to 15 for A0 and A1.
export const deckSize = (from: LevelCode) => (from === 'a0' || from === 'a1' ? { min: 10, max: 15 } : { min: 20, max: 30 });
// Two ways of writing one item are one item (live plans, Hamid 2026-12-08): case, punctuation ("…", "?", a full stop)
// and a leading "to" or article do not count. "to cast doubt on" = "cast doubt on", "a red herring" = "red herring",
// "el arroz" = "arroz". The articles of the languages people learn most; a rare false match only drops one item.
const LEADING = /^(?:to|a|an|the|el|la|los|las|un|una|le|les|l'|der|die|das|ein|eine|il|lo|gli|um|uma)\s+/u;
const tags = (d: SkeletonDeck) => ({ ...(d.core != null ? { core: d.core } : {}), ...(d.theme != null ? { theme: d.theme } : {}) });

export function key(text: string): string {
  const plain = text.toLocaleLowerCase().replace(/[\p{P}\p{S}]+/gu, (m) => (m.includes("'") || m.includes('’') ? "'" : ' ')).replace(/\s+/gu, ' ').trim();
  return plain.replace(LEADING, '').trim() || plain;
}

// `strictFirst`: the first deck was written by the model for this learner, so it must be whole: the right size and 5 spares.
// `taken`: words the learner already has in decks that are not checked here (stream H: a plan change checks only the decks it touches).
// `english`: the plan is for a learner of English, so a single word among the most common ones for this level is too
// easy (src/plan/level.ts, the frequency step of the level check). It takes the deck's first spare that fits.
// Low-level plans (src/plan/syllabus.ts, Hamid 2026-12-13): the decks the writer tagged keep the teacher's order (core
// topics first, no theme deck before the core block, at most a few theme decks), and in English a theme deck at A0–A2
// loses its rare single words (not among the 8,000 most common forms: "voltage", "transformer"), each for a spare.
export function checkSkeleton(decks: SkeletonDeck[], from: LevelCode, { strictFirst = false, taken = [] as readonly string[], english = false } = {}): SkeletonDeck[] {
  decks = placeCore(decks, from, { keepFirst: true });
  // A first deck the model wrote is judged whole as the model gave it; the frequency step may then take some of its
  // spares (round 3: two tailored decks were refused for that in the eval).
  if (english && strictFirst) checkSkeleton(decks, from, { strictFirst, taken });
  strictFirst = strictFirst && !english;
  const size = deckSize(from);
  const allowed = (kind: string) => !(from === 'a0' && kind === 'idiom'); // A0 gets no idioms
  // V3 batch 0: a whole sentence is never a card; it is swapped for a spare like a word that is too easy.
  const fits = (text: string, deck: SkeletonDeck) => !(english && (tooCommon(text, from) || (deck.theme && tooRare(text, from)))) && !looksLikeSentence(text, from);
  decks = decks.map((deck) => {
    const spares = (deck.spares ?? []).filter((s) => fits(s.text, deck));
    // A word too common for the level: its spare goes to the end of the deck (Hamid, 2026-12-14), so the learner
    // meets it after the deck's other words. A sentence or a rare theme word: the spare keeps its place.
    const atEnd: SkeletonItem[] = [];
    const items = deck.items.flatMap((item) => {
      if (fits(item.text, deck)) return [item];
      const spare = spares.shift();
      if (!spare) return [];
      const next = { text: spare.text, kind: spare.kind, band: item.band };
      if (english && tooCommon(item.text, from)) return (atEnd.push(next), []);
      return [next];
    });
    return { ...deck, items: [...items, ...atEnd], spares };
  });
  const seen = new Set<string>(taken.map(key));
  // Words first, for the whole plan: a word is learned once, in the first deck that has it.
  const withItems = decks.map((deck) => ({
    deck,
    items: deck.items.filter((item) => {
      const k = key(item.text);
      if (!k || !allowed(item.kind) || seen.has(k)) return false;
      seen.add(k);
      return true;
    }),
  }));
  const out: SkeletonDeck[] = [];
  for (const [at, { deck, items }] of withItems.entries()) {
    const spares = (deck.spares ?? []).filter((spare) => {
      const k = key(spare.text);
      if (!k || !allowed(spare.kind) || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    // A deck that lost words to repeats takes its spares back, up to the smallest size (it never grows past it).
    const lost = deck.items.length - items.length;
    while (lost > 0 && items.length < Math.min(size.min, deck.items.length) && spares.length) {
      const spare = spares.shift()!;
      items.push({ text: spare.text, kind: spare.kind, band: from === 'a0' ? 'at_level' : 'stretch' }); // spares are a bit above the level (A0: at it)
    }
    const title = deck.title.trim();
    if (strictFirst && at === 0) {
      if (!title || items.length < size.min || items.length > MAX_ITEMS) throw new Error(`first deck has ${items.length} words`);
      if (spares.length < SPARES) throw new Error(`first deck has ${spares.length} spare words`);
    }
    // A template deck that lost most of its words (they were in earlier decks) is not a deck any more.
    if (!title || items.length < Math.ceil(size.min / 2)) continue;
    out.push({ title, titleTranslation: deck.titleTranslation?.trim() || null, situation: deck.situation?.trim() || null, items: items.slice(0, MAX_ITEMS), spares: spares.slice(0, SPARES), ...tags(deck) });
  }
  if (out.length === 0) throw new Error('the plan has no deck');
  return out;
}
