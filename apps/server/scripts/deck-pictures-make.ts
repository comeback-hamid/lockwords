import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

import sharp from 'sharp';

import { cutSheet, cutSingle } from '../src/decks/cut-sheet.js';
import { gridFor, openaiSheetMaker, SINGLE, type PictureItem } from '../src/llm/deck-pictures.js';
import { deckPictureItem, GENERAL, PICTURE_DIR, tagsFor, titleKey, type LibraryEntry } from '../src/plan/deck-picture.js';
import { TEMPLATE_DIR, TemplateSchema } from '../src/plan/template.js';

// The picture library: one picture for every deck title of the templates, and a few general ones (src/plan/deck-picture.ts).
// Drawn once with the real image model, 20 pictures on one sheet (the way a deck's word pictures are drawn), then cut.
// It can stop and go on: a picture that is on disk is never drawn again, so run it again after a failure.
//   npx tsx scripts/deck-pictures-make.ts                 what is missing (draws nothing)
//   OPENAI_API_KEY=… npx tsx scripts/deck-pictures-make.ts --run [--limit N] [--sheets <folder>]   draw (N sheets at most)
//   npx tsx scripts/deck-pictures-make.ts --redo <key,key>   with --run: draw these again
//   npx tsx scripts/deck-pictures-make.ts --contact <file.png>   one image with every picture, small, with its title
// Every run writes templates/pictures/index.json again from the template files and the pictures on disk.
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const PER_SHEET = 20; // a 5 x 4 grid: each picture about 307 x 256
const AT_ONCE = 3;
const dir = PICTURE_DIR.replace(/\/$/, '');

// The general pictures: for a deck that no library title is close to (for example a plan in another language).
const GENERAL_SUBJECTS = [
  'an open book with a small green bookmark', 'two speech bubbles side by side', 'a notebook and a pencil', 'a globe on a small stand',
  'a light bulb', 'a stack of three books', 'a smiling person waving hello', 'a signpost with two arrows', 'a backpack', 'a cup of tea next to an open notebook',
  'a paper plane in the air', 'a small plant in a pot',
];

type Subject = LibraryEntry & { item: PictureItem };
function subjects(): Subject[] {
  const seen = new Map<string, Subject>();
  for (const file of readdirSync(TEMPLATE_DIR).filter((f) => f.endsWith('.json')).sort()) {
    const template = TemplateSchema.parse(JSON.parse(readFileSync(`${TEMPLATE_DIR}/${file}`, 'utf8')));
    for (const deck of template.decks) {
      const key = titleKey(deck.title);
      const known = seen.get(key);
      // The same title in two templates is one picture; its tags come from both decks.
      if (known) known.tags = [...new Set([...known.tags, ...tagsFor(deck)])].slice(0, 60);
      else seen.set(key, { key, title: deck.title, tags: tagsFor(deck), item: deckPictureItem(deck.title, deck.situation) });
    }
  }
  const general = GENERAL_SUBJECTS.map((subject, i) => ({ key: `${GENERAL}${String(i + 1).padStart(2, '0')}`, title: '', tags: [], item: { word: subject, translation: '', pictureHint: subject } }));
  return [...seen.values(), ...general];
}

const all = subjects();
const redo = new Set((value('--redo') ?? '').split(',').filter(Boolean));
const missing = all.filter((s) => redo.has(s.key) || !existsSync(`${dir}/${s.key}.webp`));
console.log(`${all.length} pictures in all, ${all.length - missing.length} on disk, ${missing.length} to draw (${Math.ceil(missing.length / PER_SHEET)} sheets)`);

if (flag('--run') && missing.length) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('OPENAI_API_KEY is not set');
  mkdirSync(dir, { recursive: true });
  const sheetsDir = value('--sheets');
  if (sheetsDir) mkdirSync(sheetsDir, { recursive: true });
  // What the image model says it used, for the cost line of the PR.
  const used = { calls: 0, input: 0, output: 0 };
  const counting: typeof fetch = async (...a) => {
    const res = await fetch(...a);
    if (res.ok) {
      const body = (await res.clone().json()) as { usage?: { input_tokens?: number; output_tokens?: number } };
      used.calls++;
      used.input += body.usage?.input_tokens ?? 0;
      used.output += body.usage?.output_tokens ?? 0;
    }
    return res;
  };
  const maker = openaiSheetMaker(key, counting, process.env.OPENAI_IMAGE_MODEL);
  const sheets: Subject[][] = [];
  for (let at = 0; at < missing.length; at += PER_SHEET) sheets.push(missing.slice(at, at + PER_SHEET));
  const todo = sheets.slice(0, Number(value('--limit') ?? sheets.length));
  let done = 0;
  const draw = async (sheet: Subject[], n: number) => {
    const started = Date.now();
    try {
      const single = sheet.length === 1;
      const grid = single ? SINGLE : gridFor(sheet.length);
      const image = await maker.sheet(sheet.map((s) => s.item), grid);
      if (sheetsDir) writeFileSync(`${sheetsDir}/sheet-${Date.now()}-${n}.png`, image);
      const cut = single ? [await cutSingle(image)] : await cutSheet(image, grid, sheet.length);
      // Small files: they ship with the server. 320 wide is more than a deck row shows.
      const small = await Promise.all(cut.map((p) => sharp(p).resize({ width: 320, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()));
      sheet.forEach((s, i) => writeFileSync(`${dir}/${s.key}.webp`, small[i]!)); // the save point: one sheet
      done += sheet.length;
      console.log(`sheet ${n + 1}/${todo.length}: ${sheet.length} pictures in ${((Date.now() - started) / 1000).toFixed(0)} s`);
    } catch (error) {
      console.log(`sheet ${n + 1}/${todo.length} failed (${error instanceof Error ? error.message : error}): run again to draw it`);
    }
  };
  for (let at = 0; at < todo.length; at += AT_ONCE) await Promise.all(todo.slice(at, at + AT_ONCE).map((sheet, i) => draw(sheet, at + i)));
  console.log(`drew ${done} pictures with ${used.calls} image calls: ${used.input} tokens in, ${used.output} tokens out`);
}

// The index: only pictures that are on disk.
const index: LibraryEntry[] = all.filter((s) => existsSync(`${dir}/${s.key}.webp`)).map(({ key, title, tags }) => ({ key, title, tags }));
if (index.length) {
  writeFileSync(`${dir}/index.json`, `${JSON.stringify(index)}\n`);
  const bytes = index.reduce((n, e) => n + readFileSync(`${dir}/${e.key}.webp`).length, 0);
  console.log(`index.json: ${index.length} pictures, ${(bytes / 1024 / 1024).toFixed(2)} MB of pictures`);
}

const contact = value('--contact');
if (contact && index.length) {
  const COLS = 14, W = 160, H = 128, LABEL = 30;
  const rows = Math.ceil(index.length / COLS);
  const text = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const labels = index
    .map((e, i) => {
      const name = e.title || e.key;
      const words = name.split(' ');
      const half = name.length > 24 ? Math.ceil(words.length / 2) : words.length;
      const lines = [words.slice(0, half).join(' '), words.slice(half).join(' ')].filter(Boolean);
      const x = (i % COLS) * W + W / 2, y = Math.floor(i / COLS) * (H + LABEL) + H;
      return lines.map((line, l) => `<text x="${x}" y="${y + 11 + l * 12}" font-family="Helvetica, Arial, sans-serif" font-size="10" fill="#1f2328" text-anchor="middle">${text(line)}</text>`).join('');
    })
    .join('');
  const pictures = await Promise.all(
    index.map(async (e, i) => ({ input: await sharp(`${dir}/${e.key}.webp`).resize(W - 8, H - 8, { fit: 'contain', background: '#f6f8fa' }).png().toBuffer(), left: (i % COLS) * W + 4, top: Math.floor(i / COLS) * (H + LABEL) + 4 })),
  );
  await sharp({ create: { width: COLS * W, height: rows * (H + LABEL), channels: 3, background: '#ffffff' } })
    .composite([...pictures, { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${COLS * W}" height="${rows * (H + LABEL)}">${labels}</svg>`), left: 0, top: 0 }])
    .png()
    .toFile(contact);
  console.log(`contact sheet: ${contact}`);
}
