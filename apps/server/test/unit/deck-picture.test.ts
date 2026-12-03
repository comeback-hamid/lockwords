import { readdirSync, readFileSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { createLibrary, deckPictureItem, deckPicturePath, GENERAL, PICTURE_DIR, readLibrary, tagsFor, titleKey, tokens } from '../../src/plan/deck-picture.js';
import { TEMPLATE_DIR, TemplateSchema } from '../../src/plan/template.js';

// A picture on every deck (docs/v2/round-2.md part 2): the picture library and how a deck finds its picture. No model here.
const entries = [
  { key: 'eating-out', title: 'Eating out', tags: ['restaurant', 'menu', 'waiter', 'order', 'bill'] },
  { key: 'at-the-airport', title: 'At the airport', tags: ['flight', 'gate', 'passport', 'luggage', 'boarding'] },
  { key: 'writing-everyday-work-emails', title: 'Writing everyday work emails', tags: ['attach', 'reply', 'inbox', 'colleague'] },
  { key: 'job-interviews', title: 'Job interviews', tags: ['candidate', 'strength', 'salary', 'hire'] },
  { key: `${GENERAL}01`, title: '', tags: [] },
  { key: `${GENERAL}02`, title: '', tags: [] },
  { key: `${GENERAL}03`, title: '', tags: [] },
];
const library = createLibrary(entries, (key) => Buffer.from(key));

test('a title is compared without case, marks and endings', () => {
  expect(titleKey("At the doctor's")).toBe('at-the-doctor-s');
  expect(titleKey('  Cafés & Restaurants! ')).toBe('cafes-restaurants');
  expect(tokens('Writing everyday work emails')).toEqual(['writ', 'everyday', 'work', 'email']);
  expect(tokens('The cooking of dishes at your home')).toEqual(['cook', 'dish', 'home']);
});

test('a deck with a library title gets that picture: a template deck, or a tailored deck that kept its topic', () => {
  expect(library.exact('Eating out')).toBe('eating-out');
  expect(library.exact('eating OUT!')).toBe('eating-out');
  expect(library.exact('Eating at home')).toBeNull();
  expect(library.closest({ title: 'Eating out' })).toBe('eating-out');
});

test('any other deck gets the closest picture: the words of its title count most, then its word list', () => {
  expect(library.closest({ title: 'Emails to your manager' })).toBe('writing-everyday-work-emails');
  expect(library.closest({ title: 'Your interview at Google', words: ['passport'] })).toBe('job-interviews');
  // A single-word deck has no topic in its name: its words decide.
  expect(library.closest({ title: 'Random words · December', words: ['boarding pass', 'luggage'] })).toBe('at-the-airport');
});

test('nothing in common (another language, a made-up name): one of the general pictures, the same one each time', () => {
  const key = library.closest({ title: 'سفارش غذا' })!;
  expect(key.startsWith(GENERAL)).toBe(true);
  expect(library.closest({ title: 'سفارش غذا' })).toBe(key);
  expect(library.closest({ title: 'Zzz qqq' })!.startsWith(GENERAL)).toBe(true);
  const spread = new Set(['Mazo 1', 'Mazo 2', 'Mazo 3', 'Mazo 4', 'Mazo 5', 'Mazo 6', 'Mazo 7', 'Mazo 8'].map((title) => library.closest({ title })));
  expect(spread.size).toBeGreaterThan(1);
});

test('an empty library gives no picture and never throws; a folder that is not there is an empty library', () => {
  expect(createLibrary([]).closest({ title: 'Eating out' })).toBeNull();
  expect(readLibrary('/no/such/folder').size).toBe(0);
});

test('the tags of a picture come from the situation and the words, not from the title, and stay a small list', () => {
  const tags = tagsFor({ title: 'Eating out', situation: 'When you order food in a restaurant.', items: [{ text: 'menu' }, { text: 'the bill' }, { text: 'eating' }] });
  expect(tags).toEqual(['order', 'food', 'restaurant', 'menu', 'bill']);
  expect(tagsFor({ title: 'T', items: Array.from({ length: 80 }, (_, i) => ({ text: `word${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}` })) }).length).toBeLessThanOrEqual(40);
});

test('what the image model is asked to draw for a deck: the topic and when the learner needs it', () => {
  expect(deckPictureItem('Eating out', 'When you order food in a restaurant.')).toEqual({ word: 'Eating out', translation: '', pictureHint: 'one simple scene for the topic "Eating out". When you order food in a restaurant.' });
  expect(deckPictureItem('Eating out').pictureHint).toBe('one simple scene for the topic "Eating out".');
});

// The real files (made once by scripts/deck-pictures-make.ts, kept in git, shipped with the server).
const real = readLibrary();
const templates = readdirSync(TEMPLATE_DIR).filter((f) => f.endsWith('.json')).map((f) => TemplateSchema.parse(JSON.parse(readFileSync(`${TEMPLATE_DIR}/${f}`, 'utf8'))));

test('every deck of the nine templates has its picture on disk, and there are general pictures', () => {
  expect(templates).toHaveLength(9);
  const missing = templates.flatMap((t) => t.decks.filter((d) => !real.exact(d.title)).map((d) => `${t.id}: ${d.title}`));
  expect(missing).toEqual([]);
  for (const t of templates) for (const d of t.decks) expect(real.read(real.exact(d.title)!)!.subarray(8, 12).toString()).toBe('WEBP');
  expect(real.closest({ title: 'سفارش غذا' })!.startsWith(GENERAL)).toBe(true);
});

test('the pictures are small: they ship with the server', () => {
  const files = readdirSync(PICTURE_DIR).filter((f) => f.endsWith('.webp'));
  const sizes = files.map((f) => statSync(`${PICTURE_DIR}/${f}`).size);
  expect(Math.max(...sizes)).toBeLessThan(40 * 1024);
  expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(4 * 1024 * 1024);
  expect(statSync(`${PICTURE_DIR}/index.json`).size).toBeLessThan(300 * 1024);
  // No file without an index line: every picture can be found.
  expect(files.filter((f) => !real.has(f.replace('.webp', '')))).toEqual([]);
});

test('a new topic finds a picture of the real library that fits', () => {
  expect(real.closest({ title: 'Ordering coffee', words: ['latte', 'takeaway', 'cup'] })!.startsWith(GENERAL)).toBe(false);
  expect(real.closest({ title: 'Pitching to investors', words: ['pitch', 'investor', 'funding'] })!.startsWith(GENERAL)).toBe(false);
});

test('GET /pictures/deck/<key>.webp serves a library picture with no login; anything else is 404', async () => {
  const app = createApp({ keys: async () => { throw new Error('no keys'); }, issuer: 'x', users: { ensure: async () => {} }, deckPictures: library } as never);
  const res = await app.request(deckPicturePath('eating-out'));
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('image/webp');
  expect(res.headers.get('cache-control')).toContain('max-age=');
  expect(Buffer.from(await res.arrayBuffer()).toString()).toBe('eating-out');
  expect((await app.request('/pictures/deck/no-such-deck.webp')).status).toBe(404);
  expect((await app.request('/pictures/deck/..%2Findex.json')).status).toBe(404);
  expect((await app.request('/pictures/deck/eating-out')).status).toBe(404);
});
