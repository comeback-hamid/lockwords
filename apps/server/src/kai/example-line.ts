// What is never translated in a Kai line (docs/product.md 7.2 "Translation"; Hamid, 2026-12-14 and again 2026-12-15):
// an example sentence, a sentence with a gap and the start of a sentence stay whole in the learned language, whatever
// the translation switch says. Not a sentence in the learner's own language with one learned word in it.
//
// The app shows a line OR its translation. So the translation of such a line is the line itself, the same way a line
// that lost its taught word is handled (taught-word.ts). The prompts ask for this too, but a prompt alone slipped:
// every path that writes translations goes through here.
import { EXAMPLE_WORD } from '../llm/examples.js';
import { plainText } from './plain-text.js';

type Line = { text: string; translation: string };
const bare = (t: string) => plainText(t).toLocaleLowerCase().replace(/[^\p{L}\p{N}_]+/gu, ' ').trim();
const has = (text: string, part: string) => ` ${bare(text)} `.includes(` ${bare(part)} `);
const trimmed = (t: string) => plainText(t).replace(/[\s\p{Extended_Pictographic}\u{FE0F}\u{200D}]+$/u, '').trim();

const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
// Long enough to be a sentence: 3 words, or 5 letters in a script with no spaces.
export const isLong = (t: string) => bare(t).split(' ').length >= 3 || (NO_SPACES.test(t) && bare(t).replaceAll(' ', '').length >= 5);
const isSentence = (t: string) => isLong(t) && /[.!?…。！？؟।]$/u.test(trimmed(t));

// A gap to fill, or a sentence with only its start (or end) given: "I found ____ today.", "Yesterday I…", "…at work."
export const hasGap = (t: string) => /_{2,}|＿+/u.test(t);
export const isPart = (t: string) => hasGap(t) || /(…|\.{3})$/u.test(trimmed(t)) || /^(…|\.{3})/u.test(trimmed(t));

// A whole sentence in quotes, for an example Kai did not mark.
function quoted(text: string): string | null {
  const found = [...plainText(text).matchAll(/["“„«「]([^"“”„«»「」]+)["”»“」]/gu)].map((m) => m[1]!.trim());
  return found.find((q) => isSentence(q) || (isLong(q) && isPart(q))) ?? null;
}

// `words`: the words this answer teaches or practices. `asked`: the learner asked for an example.
export function keepSentences<T extends Line & { example?: string | undefined }>(lines: readonly T[], about: { words?: readonly string[]; asked?: boolean }): Omit<T, 'example'>[] {
  const names = (text: string) => (about.words ?? []).some((w) => bare(w) !== '' && has(text, w));
  const found = lines.map<string | null>(({ text, example }, i) => {
    if (typeof example === 'string' && bare(example) && has(text, example)) return example;
    const inQuotes = quoted(text);
    if (inQuotes) return inQuotes;
    if (hasGap(text) || (isPart(text) && names(text))) return text;
    return i > 0 && /[:：]$/u.test(trimmed(lines[i - 1]!.text)) && isSentence(text) && names(text) ? text : null;
  });
  // The learner asked for an example and no line was found to be one: the last full sentence with the word is it. A
  // question, and a line that speaks about the example, are Kai's talk.
  if (about.asked && !found.some(Boolean)) {
    const at = lines.findLastIndex(({ text }) => isSentence(text) && names(text) && !/[?？؟]$/u.test(trimmed(text)) && !EXAMPLE_WORD.test(text));
    if (at >= 0) found[at] = lines[at]!.text;
  }
  return lines.map((whole, i): Omit<T, 'example'> => {
    const { example, ...line } = whole;
    void example;
    const sentence = found[i];
    if (!sentence) return line;
    // The line is only the sentence, or its translation does not have the whole sentence: the line itself is shown.
    return bare(sentence) === bare(line.text) || !has(line.translation, sentence) ? { ...line, translation: line.text } : line;
  });
}

// The same for a list of lines with a list of translations (Make a sentence, a question about a word). `examples`: the
// sentences the model named; a line that has one of them is an example line.
export const translationsWithSentences = (lines: readonly string[], translations: readonly string[], examples: readonly string[], about: { words?: readonly string[]; asked?: boolean } = {}): string[] =>
  keepSentences(lines.map((text, i) => ({ text, translation: translations[i] ?? '', example: examples.find((e) => isLong(e) && has(text, e)) })), about).map((l) => l.translation);
