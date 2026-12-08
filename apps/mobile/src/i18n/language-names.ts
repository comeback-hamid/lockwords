import { languageCode } from './app-language';
import names from './language-names.json';

// A language's name in the app's own language: "inglés" in Spanish, "انگلیسی" in Persian (found by b4, 2026-12-08:
// the level page said "Tu nivel de English"). The names come from `npm run language-names:gen`.
// `value` is a code, an English name or a name the learner typed; a language we do not list keeps its typed name.
// `start`: the name opens a label or a list item, so it starts with a capital where the language has capitals.
const table = names as Record<string, Record<string, string> | undefined>;

export function languageNameIn(value: string | null | undefined, appLanguage: string, start = false): string {
  const code = languageCode(value);
  const name = (code && (table[appLanguage]?.[code] ?? table.en?.[code])) || (value ?? '');
  return start ? name.charAt(0).toLocaleUpperCase(appLanguage) + name.slice(1) : name;
}
