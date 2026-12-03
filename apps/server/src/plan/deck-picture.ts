import { existsSync, readFileSync } from 'node:fs';

import { z } from 'zod';

import type { PictureItem } from '../llm/deck-pictures.js';

// A picture on every deck (docs/v2/round-2.md part 2, docs/product.md 7.7).
// The picture library: one small WebP per deck title of the templates, plus a few general ones, kept as files in
// `apps/server/templates/pictures/` (they ship with the server) and listed in `index.json` there. Made once by
// `scripts/deck-pictures-make.ts`. A deck whose title is in the library shows that picture. Every other deck shows the
// closest one at once (picked here, by words: no model call) until its own picture is drawn (own-pictures.ts).
export const PICTURE_DIR = new URL('../../templates/pictures/', import.meta.url).pathname;
export const GENERAL = 'general-'; // keys of the general pictures: for a deck no library title is close to

export const LibraryEntrySchema = z.object({ key: z.string().regex(/^[a-z0-9-]+$/), title: z.string(), tags: z.array(z.string()) });
export type LibraryEntry = z.infer<typeof LibraryEntrySchema>;

const STOP = new Set(
  'a an and are as at be but by can do for from get has have how in into is it its just like more my not of off on one or our out over so some than that the their them then there these they this to too up use very was we what when where which who why will with you your about after all also any been before being both each few had her here him his most much must need new now other own same she should such only want way well were while would yourself'.split(' '),
);
// A word as it is compared: lower case, letters only, the plain endings off ("emails" = "email", "cooking" = "cook").
function stem(word: string): string {
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith('es') && /(s|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}
export function tokens(text: string): string[] {
  const words = text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').match(/[a-z]+/g) ?? [];
  return [...new Set(words.filter((w) => w.length > 2 && !STOP.has(w)).map(stem))];
}

// A title as a file name and as the thing two decks are "the same topic" by: case, marks and spaces do not count.
export const titleKey = (title: string) =>
  title.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

// The topic tags of a library picture: the words of the deck's situation line and of its word list (not the title's:
// those are read from the title). A small list, so the index file stays small.
export const MAX_TAGS = 40;
export function tagsFor(deck: { title: string; situation?: string | null; items: { text: string }[] }): string[] {
  const own = new Set(tokens(deck.title));
  const all = [...tokens(deck.situation ?? ''), ...deck.items.flatMap((item) => tokens(item.text))];
  return [...new Set(all)].filter((t) => !own.has(t)).slice(0, MAX_TAGS);
}

// What the image model is asked to draw for a deck (the same for the library and for a learner's own deck).
export function deckPictureItem(title: string, situation?: string | null): PictureItem {
  const about = situation?.trim() ? ` ${situation.trim()}` : '';
  return { word: title, translation: '', pictureHint: `one simple scene for the topic "${title}".${about}`.slice(0, 160) };
}

export const deckPicturePath = (key: string) => `/pictures/deck/${key}.webp`;

// The path of the picture a deck row shows (the routes put the server's address in front). In this order:
// its own drawn picture; for a single-word deck its first word's picture; the library picture with its title, or the
// closest one. With no library (a server set up without the files): the first word's picture, as before this rule.
export function pictureOf(library: PictureLibrary | undefined, deck: { title: string; kind: string; pictureId: string | null; ownPictureId?: string | null; words?: string[] }): string | null {
  const stored = (id: string | null | undefined) => (id ? `/pictures/${id}` : null);
  if (deck.ownPictureId) return stored(deck.ownPictureId);
  if (deck.kind === 'random' && deck.pictureId) return stored(deck.pictureId);
  const key = library?.closest({ title: deck.title, words: deck.words });
  return key ? deckPicturePath(key) : stored(deck.pictureId);
}

const TITLE_WEIGHT = 3;
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export type PictureQuery = { title: string; words?: string[] };
export type PictureLibrary = {
  size: number;
  has(key: string): boolean;
  read(key: string): Buffer | null;
  // The picture of a deck with this very title (a template deck, or a tailored deck that kept its topic). null = none.
  exact(title: string): string | null;
  // The closest picture for any deck: by the words of its title (they count most) and of its word list. No word in
  // common with any picture: one of the general pictures, always the same one for the same title. null = an empty library.
  closest(query: PictureQuery): string | null;
};

export function createLibrary(entries: LibraryEntry[], read: (key: string) => Buffer | null = () => null): PictureLibrary {
  const keys = new Set(entries.map((e) => e.key));
  const topics = entries.filter((e) => !e.key.startsWith(GENERAL));
  const general = entries.filter((e) => e.key.startsWith(GENERAL)).map((e) => e.key).sort();
  const byTitle = new Map(topics.map((e) => [titleKey(e.title), e.key]));
  // token → the pictures that have it, with how much it counts there.
  const index = new Map<string, { at: number; weight: number }[]>();
  topics.forEach((e, at) => {
    const inTitle = new Set(tokens(e.title));
    for (const t of new Set([...inTitle, ...e.tags])) index.set(t, [...(index.get(t) ?? []), { at, weight: inTitle.has(t) ? TITLE_WEIGHT : 1 }]);
  });
  const rare = (token: string) => Math.log(1 + topics.length / (index.get(token)?.length ?? topics.length));

  return {
    size: entries.length,
    has: (key) => keys.has(key),
    read: (key) => (keys.has(key) ? read(key) : null),
    exact: (title) => byTitle.get(titleKey(title)) ?? null,
    closest({ title, words = [] }) {
      if (!entries.length) return null;
      const same = byTitle.get(titleKey(title));
      if (same) return same;
      const inTitle = new Set(tokens(title));
      const asked = new Map<string, number>([...words.flatMap((w) => tokens(w)).map((t) => [t, 1] as const), ...[...inTitle].map((t) => [t, TITLE_WEIGHT] as const)]);
      const scores = new Float64Array(topics.length);
      for (const [token, weight] of asked) for (const hit of index.get(token) ?? []) scores[hit.at]! += weight * hit.weight * rare(token);
      let best = -1;
      for (let at = 0; at < scores.length; at++) if (scores[at]! > 0 && (best < 0 || scores[at]! > scores[best]!)) best = at;
      if (best >= 0) return topics[best]!.key;
      const pool = general.length ? general : topics.map((e) => e.key);
      return pool[hash(titleKey(title) || title) % pool.length]!;
    },
  };
}

// The library on disk. Read once when the server starts (the index is small; a picture file is read when it is asked for).
// No folder or a broken index: an empty library, so the server still starts (decks then have no picture, as before).
export function readLibrary(dir: string = PICTURE_DIR): PictureLibrary {
  const at = dir.replace(/\/$/, '');
  try {
    const entries = z.array(LibraryEntrySchema).parse(JSON.parse(readFileSync(`${at}/index.json`, 'utf8'))).filter((e) => existsSync(`${at}/${e.key}.webp`));
    return createLibrary(entries, (key) => readFileSync(`${at}/${key}.webp`));
  } catch {
    return createLibrary([]);
  }
}
