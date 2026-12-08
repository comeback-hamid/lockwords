import { readFileSync } from 'node:fs';

import sharp from 'sharp';
import { expect, test } from 'vitest';

import { createApp, type DecksStore, type PicturesStore, type ProfilesStore, type UsersStore } from '../../src/app.js';
import { inlineDeckJobs, makeDeckCards } from '../../src/decks/jobs.js';
import { drawDeckPictures, type PictureTodo } from '../../src/decks/pictures.js';
import { cutLines, cutSheet } from '../../src/decks/cut-sheet.js';
import { fixtureSheetMaker, gridFor, ILLUSTRATION_STYLE, NO_TEXT_RULE, openaiSheetMaker, PEOPLE_RULE, SHEET, sheetPrompt, sheetSizes, singlePrompt, type SheetMaker } from '../../src/llm/deck-pictures.js';
import { fixtureDeckMaker } from '../../src/llm/fixture.js';
import { deckPrompt } from '../../src/llm/make-deck.js';
import type { Profile } from '../../src/onboarding/profile.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

const profile: Profile = { learningLanguage: 'es', nativeLanguage: 'en', level: 'some_basics', knownWords: 1850, cefr: 'A2+', goal: 'travel', goalOther: null, interests: ['food'] };
const items = (n: number): PictureTodo[] => Array.from({ length: n }, (_, i) => ({ cardId: `c${i}`, word: `word ${i}`, translation: `meaning ${i}`, pictureHint: i % 2 ? `a thing number ${i}` : null }));

test('the grid: 10 → 4 × 3, 20 → 5 × 4, 30 → 6 × 5, and one sheet per deck', () => {
  expect(gridFor(2)).toEqual({ cols: 2, rows: 2 });
  expect(gridFor(4)).toEqual({ cols: 2, rows: 2 });
  expect(gridFor(5)).toEqual({ cols: 4, rows: 3 });
  expect(gridFor(10)).toEqual({ cols: 4, rows: 3 });
  expect(gridFor(12)).toEqual({ cols: 4, rows: 3 });
  expect(gridFor(13)).toEqual({ cols: 5, rows: 4 });
  expect(gridFor(20)).toEqual({ cols: 5, rows: 4 });
  expect(gridFor(21)).toEqual({ cols: 6, rows: 5 });
  expect(gridFor(30)).toEqual({ cols: 6, rows: 5 });
  // At most 4 words a sheet (Hamid, 2026-12-05: sharper pictures), as even as they can be.
  expect(sheetSizes(4)).toEqual([4]);
  expect(sheetSizes(5)).toEqual([3, 2]);
  expect(sheetSizes(10)).toEqual([4, 3, 3]);
  expect(sheetSizes(30)).toEqual([4, 4, 4, 4, 4, 4, 3, 3]);
  for (const n of [10, 20, 30]) expect(sheetSizes(n, 30)).toEqual([n]); // deck pictures pass their own maximum
});

test('the style is the one in docs/design/ILLUSTRATION-STYLE.md, word for word', () => {
  const doc = readFileSync(new URL('../../../../docs/design/ILLUSTRATION-STYLE.md', import.meta.url), 'utf8');
  const [, style, avoid] = doc.split(/\n\s*\n/);
  expect(ILLUSTRATION_STYLE).toBe(`${style!.trim()} ${avoid!.replace(/\*\*/g, '').trim()}`);
});

test('the sheet prompt: grid, every item in order, empty cells, no text, the style', () => {
  const p = sheetPrompt(items(10), gridFor(10));
  expect(p).toContain('an exact grid of 4 columns and 3 rows');
  expect(p).toContain('1. word 0 (meaning 0)');
  expect(p).toContain('2. a thing number 1'); // the hint wins over the word
  expect(p).toContain('10. a thing number 9');
  expect(p).toContain('The last 2 cells stay empty.');
  expect(p).toContain('No grid lines, no borders, no frames, no numbers, no letters, no words anywhere.');
  expect(p).toContain(ILLUSTRATION_STYLE);
  expect(p).toContain('plain warm off-white (#fbf7ee) background');
  expect(p).not.toContain('No red, orange, yellow, blue or brown');
  expect(p).toContain('fills about two thirds of it');
  expect(p).toContain('Colours: warm paper cream, forest green and terracotta, with ochre and butter yellow highlights; sky blue only for water and sky.');
  expect(sheetPrompt(items(30), gridFor(30))).not.toContain('stay empty');
});

test('the words prompt asks for a picture idea in English with every word', () => {
  expect(deckPrompt({ ...profile, cefr: 'A2+', topic: 'Ordering food' })).toContain('- picture: what to draw for this word, in English, at most 12 words: one simple, concrete object');
});

// A sheet whose cell i is filled with its own gray: 10 * (i + 1).
async function graySheet(cols: number, rows: number) {
  const w = SHEET.width / cols, h = SHEET.height / rows;
  const rects = Array.from({ length: cols * rows }, (_, i) => `<rect x="${(i % cols) * w}" y="${Math.floor(i / cols) * h}" width="${w}" height="${h}" fill="rgb(${10 * (i + 1)},${10 * (i + 1)},${10 * (i + 1)})"/>`).join('');
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.width}" height="${SHEET.height}">${rects}</svg>`)).png().toBuffer();
}

test('cutting: one WebP picture per item, in reading order, each from its own cell', async () => {
  const pictures = await cutSheet(await graySheet(4, 3), { cols: 4, rows: 3 }, 10);
  expect(pictures).toHaveLength(10);
  for (const [i, picture] of pictures.entries()) {
    const meta = await sharp(picture).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(384);
    expect([341, 342]).toContain(meta.height); // 1024 / 3
    const { channels } = await sharp(picture).stats();
    expect(Math.abs(channels[0]!.mean - 10 * (i + 1))).toBeLessThan(3);
  }
});

test('uneven rows: the cut goes through the empty gap, so no cell shows a piece of its neighbour', async () => {
  // 2 × 2 on a light sheet. The top pictures are tall: they end at y = 600, past the even line at 512. The bottom ones start at 660.
  const box = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#1f2328"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="1024"><rect width="100%" height="100%" fill="#f6f8fa"/>${box(200, 100, 360, 500)}${box(960, 100, 360, 500)}${box(200, 660, 360, 300)}${box(960, 660, 360, 300)}</svg>`;
  const pictures = await cutSheet(await sharp(Buffer.from(svg)).png().toBuffer(), { cols: 2, rows: 2 }, 4);
  const [top, bottom] = [await sharp(pictures[0]!).metadata(), await sharp(pictures[2]!).metadata()];
  expect(top.height).toBe(630); // the middle of the gap (600 to 660): the whole tall picture and nothing of the one below
  expect(top.height! + bottom.height!).toBe(1024);
  // The bottom edge of the top cell and the top edge of the bottom cell are empty.
  const edge = async (picture: Buffer, y: number) => (await sharp(await sharp(picture).extract({ left: 0, top: y, width: 700, height: 4 }).greyscale().png().toBuffer()).stats()).channels[0]!.min; // stats() reads its input, so cut first
  expect(await edge(pictures[0]!, top.height! - 4)).toBeGreaterThan(200);
  expect(await edge(pictures[2]!, 0)).toBeGreaterThan(200);
});

test('cut lines: even when the even place is empty or no empty band is near; else the middle of the nearest empty band', () => {
  expect(cutLines(new Uint32Array(1000), 1000, 4)).toEqual([0, 250, 500, 750, 1000]);
  const ink = new Uint32Array(1000).fill(50);
  expect(cutLines(ink, 1000, 4)).toEqual([0, 250, 500, 750, 1000]); // pictures everywhere: nothing better
  ink.fill(0, 100, 110); // an empty band far from any cut line: not used
  expect(cutLines(ink, 1000, 4)).toEqual([0, 250, 500, 750, 1000]);
  ink.fill(0, 270, 281); // an empty band near the first line: 270..280
  expect(cutLines(ink, 1000, 4)).toEqual([0, 275, 500, 750, 1000]);
});

test('a sheet in another size than asked is still cut by its own size', async () => {
  const small = await sharp(await graySheet(4, 3)).resize(768, 512).png().toBuffer();
  const pictures = await cutSheet(small, { cols: 4, rows: 3 }, 10);
  expect((await sharp(pictures[9]!).metadata()).width).toBe(192);
});

test('the real image call: one request, landscape sheet, medium quality; a bad answer throws', async () => {
  const calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  const png = await graySheet(4, 3);
  const fakeFetch = (status: number) =>
    (async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(status === 200 ? { data: [{ b64_json: png.toString('base64') }] } : { error: { message: 'no' } }), { status });
    }) as unknown as typeof fetch;
  const sheet = await openaiSheetMaker('sk-img', fakeFetch(200)).sheet(items(10), gridFor(10));
  expect(sheet.equals(png)).toBe(true);
  expect(calls[0]!.url).toBe('https://api.openai.com/v1/images/generations');
  expect(calls[0]!.headers.Authorization).toBe('Bearer sk-img');
  expect(calls[0]!.body).toMatchObject({ size: '1536x1024', quality: 'medium', n: 1 });
  expect(calls[0]!.body.prompt).toBe(sheetPrompt(items(10), gridFor(10)));
  await expect(openaiSheetMaker('k', fakeFetch(500)).sheet(items(10), gridFor(10))).rejects.toThrow();
});

test('the stand-in sheet is a real picture of the right size', async () => {
  const meta = await sharp(await fixtureSheetMaker().sheet(items(10), gridFor(10))).metadata();
  expect([meta.width, meta.height]).toEqual([SHEET.width, SHEET.height]);
});

// An in-memory pictures store.
function memory(n: number) {
  const todo = items(n);
  const saved = new Map<string, Buffer>();
  const log: string[] = [];
  const store: PicturesStore = {
    todo: async () => todo.filter((t) => !saved.has(t.cardId)),
    save: async (_deckId, pictures) => {
      for (const p of pictures) saved.set(p.cardId, p.data);
      log.push(`save ${pictures.length}`);
    },
    finish: async (_deckId, status) => void log.push(status),
    read: async () => null,
  };
  return { store, saved, log };
}
const okMaker: SheetMaker = { sheet: async (_items, grid) => graySheet(grid.cols, grid.rows) };

test('drawing: sheets of at most 4 words, all drawn at the same time, a picture for every card, then ready', async () => {
  const m = memory(20);
  let sheets = 0, open = 0, most = 0;
  const maker: SheetMaker = {
    sheet: async (i, g) => {
      sheets++;
      most = Math.max(most, ++open);
      await new Promise((r) => setTimeout(r, 20));
      open--;
      // cells far apart in gray (20, 90, 160, 230), so every cut follows its cell
      const w = SHEET.width / g.cols, h = SHEET.height / g.rows;
      const cells = [20, 90, 160, 230].map((v, k) => `<rect x="${(k % g.cols) * w}" y="${Math.floor(k / g.cols) * h}" width="${w}" height="${h}" fill="rgb(${v},${v},${v})"/>`).join('');
      return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.width}" height="${SHEET.height}">${cells}</svg>`)).png().toBuffer();
    },
  };
  await drawDeckPictures({ pictures: m.store, sheetMaker: maker }, 'deck');
  expect(sheets).toBe(5); // 20 words: 5 sheets of 4 (Hamid, 2026-12-05: sharper pictures)
  expect(most).toBe(5); // all at the same time, so a deck takes about as long as one sheet
  expect(m.saved.size).toBe(20);
  expect(m.log).toEqual(['save 4', 'save 4', 'save 4', 'save 4', 'save 4', 'ready']);
  // card 7 is the 4th word of the 2nd sheet, so it got that sheet's 4th cell
  expect(Math.abs((await sharp(m.saved.get('c7')!).stats()).channels[0]!.mean - 230)).toBeLessThan(3);
});

test('drawing fails fast once → one more try for that sheet; fails again → "failed", nothing thrown, nothing saved', async () => {
  const m = memory(10); // 3 sheets: 4, 3, 3
  let tries = 0;
  await drawDeckPictures({ pictures: m.store, sheetMaker: { sheet: async (i, g) => (++tries === 1 ? Promise.reject(new Error('busy')) : okMaker.sheet(i, g)) } }, 'deck');
  expect(tries).toBe(4);
  expect(m.saved.size).toBe(10);
  expect(m.log.at(-1)).toBe('ready');

  const bad = memory(10);
  tries = 0;
  await expect(drawDeckPictures({ pictures: bad.store, sheetMaker: { sheet: async () => (tries++, Promise.reject(new Error('down'))) } }, 'deck')).resolves.toBeUndefined();
  expect(tries).toBe(6); // each of the 3 sheets: one try, one more
  expect(bad.log).toEqual(['failed']);
});

test('a slow failure is not tried again (the learner already waited)', async () => {
  const m = memory(10);
  let tries = 0, clock = 0;
  await drawDeckPictures({ pictures: m.store, sheetMaker: { sheet: async () => (tries++, (clock += 30_000), Promise.reject(new Error('timeout'))) }, now: () => clock }, 'deck');
  expect(tries).toBe(3); // each sheet once
  expect(m.log).toEqual(['failed']);
});

test('nothing to draw (every card has its picture) → ready, no image call', async () => {
  const m = memory(0);
  let tries = 0;
  await drawDeckPictures({ pictures: m.store, sheetMaker: { sheet: async () => (tries++, graySheet(4, 3)) } }, 'deck');
  expect(tries).toBe(0);
  expect(m.log).toEqual(['ready']);
});

// ---- The deck job and the routes ----
type Deck = Awaited<ReturnType<DecksStore['create']>>;
function fakeDecks() {
  const rows = new Map<string, Deck>();
  const withPictures: boolean[] = [];
  const store: DecksStore = {
    create: async (_u, d) => {
      const deck: Deck = { ...d, id: crypto.randomUUID(), wordCount: 10, status: 'proposed', cards: [] };
      rows.set(deck.id, deck);
      return deck;
    },
    get: async (_u, id) => rows.get(id) ?? null,
    saveCards: async (id, cards, pictures) => {
      withPictures.push(!!pictures);
      const d = rows.get(id)!;
      d.cards = cards.map((c, i) => ({ ...c, id: `c${i}`, position: i, stage: 0 }));
      d.status = 'ready';
      d.picturesStatus = pictures ? 'making' : 'none';
      d.picturesReady = 0;
      return d;
    },
  };
  return { store, rows, withPictures };
}
const profiles: ProfilesStore = { upsert: async (_u, p) => p, get: async () => profile, setChat: async () => true };
const users: UsersStore = { upsert: async (id, isGuest) => ({ id, isGuest, createdAt: new Date() }) };

test('the words job marks the deck "pictures are being made" only when pictures can be drawn', async () => {
  const a = fakeDecks();
  const { id } = await a.store.create('u', { topic: 'Ordering food', title: 't', reason: 'r', cefr: 'A1' });
  expect(await makeDeckCards({ profiles, decks: a.store, deckMaker: fixtureDeckMaker }, 'u', id)).toBe(true);
  expect(a.withPictures).toEqual([false]);

  const b = fakeDecks();
  const deck = await b.store.create('u', { topic: 'Ordering food', title: 't', reason: 'r', cefr: 'A1' });
  const m = memory(10);
  expect(await makeDeckCards({ profiles, decks: b.store, deckMaker: fixtureDeckMaker, pictures: m.store, sheetMaker: okMaker }, 'u', deck.id)).toBe(true);
  expect(b.withPictures).toEqual([true]);
});

test('a failed picture run does not lose the deck: the words are saved and the deck is ready', async () => {
  const d = fakeDecks();
  const deck = await d.store.create('u', { topic: 'Ordering food', title: 't', reason: 'r', cefr: 'A1' });
  const m = memory(10);
  const jobs = inlineDeckJobs({ profiles, decks: d.store, deckMaker: fixtureDeckMaker, pictures: m.store, sheetMaker: { sheet: async () => Promise.reject(new Error('down')) } });
  expect(await jobs.start('u', deck.id)).toBe('ready');
  await jobs.idle?.();
  expect(d.rows.get(deck.id)).toMatchObject({ status: 'ready' });
  expect(d.rows.get(deck.id)!.cards).toHaveLength(10);
  expect(m.log).toEqual(['failed']);
});

test('the deck answer: imageUrl is a full address, or left out; pictures status and count; the picture itself is served without a login', async () => {
  const t = await makeTestKeys();
  const pictureId = crypto.randomUUID();
  const webp = await sharp(await graySheet(1, 1)).resize(40, 30).webp().toBuffer();
  const deck: Deck = {
    id: crypto.randomUUID(), topic: 'Food', title: 'Food', reason: 'r', cefr: 'A1', wordCount: 10, status: 'ready', picturesStatus: 'making', picturesReady: 1,
    cards: [
      { id: 'c0', position: 0, stage: 0, word: 'a', translation: 'b', example: 'c', exampleTranslation: 'd', imageUrl: `/pictures/${pictureId}` },
      { id: 'c1', position: 1, stage: 0, word: 'e', translation: 'f', example: 'g', exampleTranslation: 'h' },
    ],
  };
  const decks: DecksStore = { create: async () => deck, get: async () => deck, saveCards: async () => deck };
  const pictures: PicturesStore = { todo: async () => [], save: async () => {}, finish: async () => {}, read: async (id) => (id === pictureId ? webp : null) };
  const app = createApp({ keys: t.keys, issuer: ISSUER, users, profiles, decks, pictures });
  const res = await app.request(`http://api.test/v1/decks/${deck.id}`, { headers: { Authorization: `Bearer ${await t.token()}`, 'x-forwarded-proto': 'https' } });
  const body = (await res.json()) as Deck;
  expect(body).toMatchObject({ picturesStatus: 'making', picturesReady: 1 });
  expect(body.cards[0]!.imageUrl).toBe(`https://api.test/pictures/${pictureId}`);
  expect('imageUrl' in body.cards[1]!).toBe(false);

  const picture = await app.request(`/pictures/${pictureId}`); // no token
  expect(picture.status).toBe(200);
  expect(picture.headers.get('content-type')).toBe('image/webp');
  expect(picture.headers.get('cache-control')).toContain('immutable');
  expect(Buffer.from(await picture.arrayBuffer()).equals(webp)).toBe(true);
  expect((await app.request(`/pictures/${crypto.randomUUID()}`)).status).toBe(404);
  expect((await app.request('/pictures/not-an-id')).status).toBe(404);
});

test('a deck from an older store (no picture fields) answers "none", 0 and no imageUrl', async () => {
  const t = await makeTestKeys();
  const deck: Deck = { id: crypto.randomUUID(), topic: 'Food', title: 'Food', reason: 'r', cefr: 'A1', wordCount: 10, status: 'ready', cards: [{ id: 'c0', position: 0, stage: 0, word: 'a', translation: 'b', example: 'c', exampleTranslation: 'd' }] };
  const decks: DecksStore = { create: async () => deck, get: async () => deck, saveCards: async () => deck };
  const app = createApp({ keys: t.keys, issuer: ISSUER, users, profiles, decks });
  const body = (await (await app.request(`/v1/decks/${deck.id}`, { headers: { Authorization: `Bearer ${await t.token()}` } })).json()) as Deck;
  expect(body).toMatchObject({ picturesStatus: 'none', picturesReady: 0 });
  expect(body.cards[0]!.imageUrl).toBeUndefined();
});

// Round 3 part I: fewer people in pictures. Every prompt (sheet, single word, the word idea) says people only when the item is about people.
test('every picture prompt shows a person only when the item is about people', () => {
  expect(PEOPLE_RULE).toContain('Show a person only when the item is about people');
  expect(PEOPLE_RULE).toContain('most pictures have no people at all');
  expect(sheetPrompt(items(10), gridFor(10))).toContain(PEOPLE_RULE);
  expect(singlePrompt({ word: 'tree', translation: 'árbol' })).toContain(PEOPLE_RULE);
  expect(sheetPrompt(items(10), gridFor(10))).not.toContain('one or two people doing one thing');
  const words = deckPrompt({ ...profile, cefr: 'A2+', topic: 'Ordering food' });
  expect(words).toContain('A person only when the word is about people');
  expect(words).not.toContain('one person doing or feeling it');
});

// Bug of 2026-12-08: pictures with words ("HOTEL", "TAXI") and a phone showing "Something went wrong / Try again",
// which on a card looked like a real app error. No text anywhere; a device shows a blank screen or one simple icon.
test('no text, signs, labels or error screens in any picture', () => {
  for (const part of ['no letters, no numbers', 'no signs', 'no labels', 'never an error, warning or loading screen', 'blank screen or one simple icon']) {
    expect(NO_TEXT_RULE).toContain(part);
  }
  expect(sheetPrompt(items(4), gridFor(4))).toContain(NO_TEXT_RULE);
  expect(singlePrompt(items(1)[0]!)).toContain(NO_TEXT_RULE);
  expect(ILLUSTRATION_STYLE).toContain('never an error, warning or loading screen');
});
