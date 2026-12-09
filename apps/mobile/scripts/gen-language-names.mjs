// Writes src/i18n/language-names.json: every language the app lists, named in every app language
// ("inglés", "انگلیسی"), from the Unicode CLDR names that Node carries (Intl.DisplayNames). Run again when a language
// is added to src/onboarding/languages.ts or src/i18n/languages.json: `npm run language-names:gen`.
// The phone's own JS engine has no Intl.DisplayNames, so the app reads this file instead.
import { readFileSync, writeFileSync } from 'node:fs';

const here = new URL('../src/', import.meta.url);
const app = JSON.parse(readFileSync(new URL('i18n/languages.json', here), 'utf8'));
const listed = [...readFileSync(new URL('onboarding/languages.ts', here), 'utf8').matchAll(/\{ code: '(\w+)', name: '([^']+)' \}/g)].map(([, code, name]) => ({ code, name }));
if (listed.length < 13) throw new Error('could not read the language list in src/onboarding/languages.ts');

const codes = [...new Set([...listed.map((l) => l.code), ...app.map((l) => l.code)])].sort();
const english = Object.fromEntries(listed.map((l) => [l.code, l.name])); // the names the app always used in English
const out = {};
for (const ui of ['en', ...app.map((l) => l.code)]) {
  const names = new Intl.DisplayNames([ui], { type: 'language', fallback: 'none' });
  out[ui] = {};
  for (const code of codes) {
    const name = ui === 'en' ? (english[code] ?? names.of(code)) : names.of(code);
    if (!name) throw new Error(`no ${ui} name for ${code}`);
    out[ui][code] = name;
  }
}
writeFileSync(new URL('i18n/language-names.json', here), `${JSON.stringify(out, null, 1)}\n`);
console.log(`language-names.json: ${codes.length} languages in ${Object.keys(out).length} app languages`);
