// The table of every text: docs/app-texts.csv (b20-language-guess, Hamid 2026-12-12). One row per key (a count: one row
// per plural form any language has), the key's "where it shows" note, English, then one column per app language. Then
// Kai's fixed lines as kai.script.<key> (apps/server/src/kai/script-texts). UTF-8 with a byte order mark, so Numbers and
// Excel show Persian right. Made by `npm run i18n:csv` and at the end of `npm run i18n:translate`; the Jest test
// __tests__/app-texts-csv.test.ts fails when the file is behind. Plain types only: scripts import it with node.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Its own copy of pluralBase (scripts/i18n/check.ts): node runs this file with a ".ts" import, which tsc refuses.
type Table = Record<string, string>;
const pluralBase = (key: string, en: Table): string | null => {
  const base = /^(.+)_(zero|one|two|few|many|other)$/.exec(key)?.[1];
  return base !== undefined && `${base}_other` in en ? base : null;
};

const FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'];
type Input = {
  en: Table;
  languages: { code: string; plural: string[] }[];
  tables: Record<string, Table>;
  notes: Record<string, string>;
  kaiEn: Table;
  kaiTables: Record<string, Table>;
};

const cell = (text: string | undefined) => {
  const value = text ?? '';
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
};

export function appTextsCsv({ en, languages, tables, notes, kaiEn, kaiTables }: Input): string {
  const codes = languages.map((l) => l.code);
  const rows: string[][] = [['key', 'where', 'en', ...codes]];
  const bases = [...new Set(Object.keys(en).map((key) => pluralBase(key, en) ?? key))].sort();
  for (const base of bases) {
    const plural = `${base}_other` in en && pluralBase(`${base}_other`, en) === base;
    const forms = plural ? FORMS.filter((form) => `${base}_${form}` in en || languages.some((l) => l.plural.includes(form))) : [null];
    for (const form of forms) {
      const key = form ? `${base}_${form}` : base;
      rows.push([key, notes[base] ?? '', en[key] ?? '', ...codes.map((code) => tables[code]?.[key] ?? '')]);
    }
  }
  for (const key of Object.keys(kaiEn).sort()) {
    rows.push([`kai.script.${key}`, notes[`kai.script.${key}`] ?? '', kaiEn[key] ?? '', ...codes.map((code) => kaiTables[code]?.[key] ?? '')]);
  }
  return `﻿${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

// The table from the files in the repo. `mobile` is the apps/mobile folder.
export function appTextsFromRepo(mobile: string): string {
  const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
  const languages = read(join(mobile, 'src/i18n/languages.json')) as { code: string; plural: string[] }[];
  const locale = (code: string) => join(mobile, 'src/i18n/locales', `${code}.json`);
  const kai = (code: string) => join(mobile, '../server/src/kai/script-texts', `${code}.json`);
  return appTextsCsv({
    en: read(join(mobile, 'src/i18n/en.json')),
    languages,
    tables: Object.fromEntries(languages.map((l) => [l.code, existsSync(locale(l.code)) ? read(locale(l.code)) : {}])),
    notes: read(join(mobile, 'scripts/i18n/notes.json')).notes,
    kaiEn: read(kai('en')),
    kaiTables: Object.fromEntries(languages.filter((l) => existsSync(kai(l.code))).map((l) => [l.code, read(kai(l.code))])),
  });
}
