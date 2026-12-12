import { readdirSync, readFileSync } from 'node:fs';

import { expect, test, vi } from 'vitest';

import { ENGLISH_SCRIPT, marks, SCRIPT_KEYS, scriptLanguageCode, scriptReader } from '../../src/kai/script.js';

// b20-language-guess, group 1 (Hamid, 2026-12-12): Kai's fixed lines are made ahead of time, one file per approved
// language (src/kai/script-texts/<code>.json). A language with a file is answered from it: no model call, no database
// read. Persian is the first approved language. Every other language works as before (translated once and kept).
const dir = new URL('../../src/kai/script-texts/', import.meta.url);
const read = (file: string) => JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as Record<string, string>;
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

function setup() {
  const translate = vi.fn(async (_l: string, english: Record<string, string>) => Object.fromEntries(Object.keys(english).map((k) => [k, `sv ${ENGLISH_SCRIPT[k]}`])));
  const kept = new Map<string, Record<string, string>>();
  const get = vi.fn(async (l: string) => kept.get(l) ?? null);
  const read = scriptReader({ kaiScripts: { get, save: async (l, lines) => void kept.set(l, lines) }, scriptTranslator: { translate } });
  return { translate, get, kept, read };
}

test('Persian, typed any way the app sends it, is answered from fa.json: no model call and no database read', async () => {
  const fa = read('fa.json');
  const s = setup();
  for (const name of ['Persian', 'persian', ' Persian ', 'فارسی', 'fa', 'Farsi']) expect(await s.read(name)).toEqual(fa);
  expect(s.translate).not.toHaveBeenCalled();
  expect(s.get).not.toHaveBeenCalled();
  expect(s.kept.size).toBe(0);
});

test('Persian from the file also works with no store and no translator (a server with no AI keys)', async () => {
  expect(await scriptReader({})('Persian')).toEqual(read('fa.json'));
});

test('a language with no file works as before: translated once and kept, the next request reads the kept copy', async () => {
  const s = setup();
  const first = await s.read('Swedish');
  expect(first.hi).toBe('sv Hi! I’m Kai 👋');
  expect(s.translate).toHaveBeenCalledTimes(1);
  expect(s.kept.get('swedish')).toEqual(first);
  expect(await s.read('swedish')).toEqual(first);
  expect(s.translate).toHaveBeenCalledTimes(1);
});

test('English is still the built-in script', async () => {
  expect(await setup().read('English')).toEqual(ENGLISH_SCRIPT);
});

test('scriptLanguageCode: the code of a listed language by English name, own name or code; null for others', () => {
  expect(['Persian', 'persian', 'فارسی', 'fa', 'Farsi', 'FA'].map(scriptLanguageCode)).toEqual(['fa', 'fa', 'fa', 'fa', 'fa', 'fa']);
  expect(['Swedish', '', 'Klingon'].map(scriptLanguageCode)).toEqual([null, null, null]);
});

test('every language file has every key, keeps each key’s place holders and **bold** count, and has no other keys', () => {
  const languages = files.filter((f) => f !== 'en.json');
  expect(languages).toContain('fa.json');
  for (const file of languages) {
    const lines = read(file);
    expect({ file, keys: Object.keys(lines) }).toEqual({ file, keys: SCRIPT_KEYS });
    const broken = SCRIPT_KEYS.filter((k) => typeof lines[k] !== 'string' || !lines[k]!.trim() || lines[k]!.length > 200 || marks(lines[k]!) !== marks(ENGLISH_SCRIPT[k]!));
    expect({ file, broken }).toEqual({ file, broken: [] });
  }
});

test('en.json is the English script as the code has it (run `npm run kai:script:en -w @lockwords/server` when this fails)', () => {
  expect(read('en.json')).toEqual(ENGLISH_SCRIPT);
});
