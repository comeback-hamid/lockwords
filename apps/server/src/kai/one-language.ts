import { listedLanguage } from '../onboarding/languages.js';
import { EXAMPLE_WORD } from '../llm/examples.js';
import type { Choice } from './abilities/plan.js';
import { isPart } from './example-line.js';

// One language per bubble, and the switch wins (Hamid, 2026-12-14, the "three" chat on TestFlight build 25).
// The app shows a Kai line OR its translation, never both: switch off = Kai's line, switch on = its translation.
// So Kai's line (`text`) is always in the learned language and `translation` is always in the learner's own. A tap
// option is the same, with one more rule: an option that is itself a sentence or word to say or write in the learned
// language has no translation, so it shows (and is sent) in the learned language whatever the switch says.
//
// The prompts ask for this (src/llm/kai-chat.ts, kai-voice.ts, abilities/). This file is the check in code on what
// comes back, because a prompt alone slips. It can tell the two languages apart only by their letters, so it does
// nothing for a pair with the same letters (Spanish and English) or a typed language we do not know.

export type Languages = { learning: string; own: string }; // as the profile keeps them: a code ("fa") or a name

const SCRIPTS: Record<string, RegExp> = {
  latin: /\p{Script=Latin}/u,
  cyrillic: /\p{Script=Cyrillic}/u,
  arabic: /\p{Script=Arabic}/u,
  cjk: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,
  hangul: /\p{Script=Hangul}/u,
};
const SCRIPT_OF: Record<string, keyof typeof SCRIPTS> = { en: 'latin', es: 'latin', fr: 'latin', de: 'latin', it: 'latin', pt: 'latin', tr: 'latin', ru: 'cyrillic', ar: 'arabic', fa: 'arabic', ja: 'cjk', zh: 'cjk', ko: 'hangul' };
const OWN_NAMES: Record<string, string> = { فارسی: 'fa', farsi: 'fa' };
const scriptOf = (language: string) => {
  const name = language.trim().toLowerCase();
  const code = OWN_NAMES[name] ?? listedLanguage(name)?.code;
  return code ? (SCRIPT_OF[code] ?? null) : null;
};
// The letters of each language, or null when they cannot be told apart.
function letters(l: Languages): { learned: RegExp; own: RegExp } | null {
  const a = scriptOf(l.learning);
  const b = scriptOf(l.own);
  return a && b && a !== b ? { learned: SCRIPTS[a]!, own: SCRIPTS[b]! } : null;
}

// Which language a text is written in, by counting its letters. A Persian line with an English word in it is still
// Persian, and "Hi سارا!" is still English. 'unknown': no letters, or the two languages share their letters.
export function writtenIn(text: string, l: Languages): 'learned' | 'own' | 'unknown' {
  const s = letters(l);
  if (!s) return 'unknown';
  let learned = 0;
  let own = 0;
  for (const ch of text) {
    if (s.learned.test(ch)) learned++;
    else if (s.own.test(ch)) own++;
  }
  if (learned === 0 && own === 0) return 'unknown';
  return own > learned ? 'own' : 'learned';
}

const plain = (t: string) => t.replaceAll('**', '').trim();
type KaiLine = { text: string; translation: string };

// Does the answer have at least one line Kai can show with the switch off? When not, Kai is asked once more.
export const linesInLearned = (lines: readonly KaiLine[], l: Languages) => lines.some((line) => writtenIn(line.text, l) !== 'own' || writtenIn(line.translation, l) === 'learned');

// Kai's lines, each in the learned language. A line with its two sides the wrong way round is turned back. A line
// written only in the learner's own language is left out: it would show as its own bubble with the switch off.
// When no line is left the answer is kept as it came: the learner never loses Kai's answer.
export function learnedLines<T extends KaiLine>(lines: T[], l: Languages): T[] {
  const out = lines.flatMap((line) => {
    if (writtenIn(line.text, l) !== 'own') return [line];
    return writtenIn(line.translation, l) === 'learned' ? [{ ...line, text: line.translation.trim(), translation: plain(line.text) }] : [];
  });
  return out.length ? out : lines;
}

// A text as it is compared: no bold marks, no emoji, no marks at the ends, lower case, one space between words.
const bare = (t: string) =>
  plain(t)
    .toLocaleLowerCase()
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const wordsOf = (t: string) => bare(t).split(' ').filter(Boolean);
const endsLikeSentence = (t: string) => /[.!?…。！？؟]$/u.test(plain(t));

// The tap options under Kai's lines, by the same rule.
// - An option written in the learner's own language is never offered: turned back when its other side is in the
//   learned language, else left out.
// - An option that is itself something to say or write in the learned language gets no translated label: Kai marked
//   it (its translation is the option itself), or it is a sentence Kai just said, or one of the taught words, or a
//   whole sentence with a taught word in it.
// - A translation that lost a taught word is dropped too, so the option shows as Kai wrote it.
// - An option that helps the learner write is something to say too (Hamid, 2026-12-15): the start or the end of a
//   sentence, a gap to fill, an option Kai marked so (`say`), and, while Kai waits for the learner's own sentence
//   (`asksSentence`), every option with the taught word in it that is not a command to Kai.
// `lines`: Kai's lines of this turn. `words`: the words this turn teaches or practices. `known`: the learner's own
// line for one of Kai's fixed options (a command), else null.
export type AboutChoices = Languages & { lines: readonly string[]; words: readonly string[]; say?: readonly string[]; tell?: readonly string[]; asksSentence?: boolean; untranslated?: boolean; known?(text: string): string | null };
export function learnedChoices(choices: readonly Choice[], about: AboutChoices): Choice[] {
  const said = about.lines.map(bare);
  const taught = about.words.map(bare).filter(Boolean);
  return choices.flatMap((c) => {
    let { text, translation } = c;
    if (writtenIn(text, about) === 'own') {
      if (!translation || writtenIn(translation, about) !== 'learned') return [];
      [text, translation] = [plain(translation), plain(text)];
    }
    if (!translation) return [{ ...c, text, translation: null }];
    const option = bare(text);
    const named = taught.filter((w) => ` ${option} `.includes(` ${w} `));
    const toSay =
      helpsToWrite(text, about) ||
      bare(translation) === option ||
      taught.includes(option) ||
      (wordsOf(text).length >= 3 && said.some((line) => ` ${line} `.includes(` ${option} `))) ||
      (named.length > 0 && wordsOf(text).length >= 3 && endsLikeSentence(text));
    const lost = named.some((w) => !` ${bare(translation!)} `.includes(` ${w} `));
    return [{ ...c, text, translation: toSay || lost ? null : translation }];
  });
}

// Does this option help the learner write their own sentence? A command to Kai never does.
function helpsToWrite(text: string, about: AboutChoices): boolean {
  if (about.known?.(text) || EXAMPLE_WORD.test(text)) return false;
  const option = bare(text);
  return isPart(text) || (about.say ?? []).some((s) => bare(s) === option) || (!!about.asksSentence && about.words.map(bare).some((w) => w !== '' && ` ${option} `.includes(` ${w} `)));
}

// The last check on the options (Hamid, 2026-12-15: with the switch on, "Use it in a sentence" and "Another way to say
// it" were in English beside a Persian one). Kai's model sometimes copies the option into "optionTranslations", or
// leaves it empty, and that read as "an option to say in the learned language". So an option with no translation is
// believed only when it can be one: it is a taught word, a sentence with one, a sentence Kai just said, or an answer to
// the question Kai just asked. Any other one gets the app's own translation (`known`: Kai's fixed options), and with
// none it is not offered; the server's fixed options fill its place (src/kai/options.ts `endOptions`).
// `untranslated`: the answer had no translations of its options at all, so there is no slip to find: they are kept.
// `given`: the options as the model wrote them (before `learnedChoices`).
export function labelledChoices(given: readonly Choice[], about: AboutChoices & { known(text: string): string | null }): Choice[] {
  const told = (about.tell ?? []).map(bare);
  const asked = /[?？؟]$/u.test(plain(about.lines.at(-1) ?? '').replace(/[\s\p{Extended_Pictographic}\u{FE0F}\u{200D}]+$/u, ''));
  const copied = (c: Choice) => !!c.translation && bare(c.translation) === bare(c.text);
  return given.flatMap((g) => {
    const [c] = learnedChoices([g], about);
    if (!c || c.translation) return c ? [c] : [];
    // Is it something to say, also without Kai's word for it? (`learnedChoices` with a translation that is no copy.)
    const proven = helpsToWrite(c.text, about) || learnedChoices([{ ...c, translation: OTHER }], { ...about, words: [] })[0]!.translation === null || isTaught(c.text, about.words);
    if (proven) return [c];
    const translation = about.known(c.text);
    if (translation) return [{ ...c, translation }];
    if (asked && !told.includes(bare(c.text)) && !/[?？؟]$/u.test(plain(c.text)) && (!g.translation || (copied(g) && endsLikeSentence(c.text)))) return [c];
    if (about.untranslated && !g.translation) return [c];
    // One word can be the same in both languages ("Hotel" in Spanish and English).
    return copied(g) && wordsOf(c.text).length === 1 && letters(about) === null ? [c] : [];
  });
}
const OTHER = '\u2026'; // a translation that is neither a copy nor a text
const isTaught = (text: string, words: readonly string[]) => {
  const option = bare(text);
  return words.map(bare).some((w) => w !== '' && (option === w || (` ${option} `.includes(` ${w} `) && wordsOf(text).length >= 3 && endsLikeSentence(text))));
};
