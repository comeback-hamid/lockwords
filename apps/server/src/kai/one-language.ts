import { listedLanguage } from '../onboarding/languages.js';
import type { Choice } from './abilities/plan.js';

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
// `lines`: Kai's lines of this turn. `words`: the words this turn teaches or practices.
export function learnedChoices(choices: readonly Choice[], about: Languages & { lines: readonly string[]; words: readonly string[] }): Choice[] {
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
      bare(translation) === option ||
      taught.includes(option) ||
      (wordsOf(text).length >= 3 && said.some((line) => ` ${line} `.includes(` ${option} `))) ||
      (named.length > 0 && wordsOf(text).length >= 3 && endsLikeSentence(text));
    const lost = named.some((w) => !` ${bare(translation!)} `.includes(` ${w} `));
    return [{ ...c, text, translation: toSay || lost ? null : translation }];
  });
}
